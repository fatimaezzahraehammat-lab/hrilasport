/**
 * Two-tier cache that works on Cloudflare Workers and in plain Node.
 *
 * Tier 1: the edge Cache API (caches.default) when present — shared across
 *         isolates, survives warm restarts, free.
 * Tier 2: an in-isolate Map with TTL — avoids hammering tier 1 and keeps
 *         local dev fast.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LAST-KNOWN-GOOD
 * ─────────────────────────────────────────────────────────────────────────
 * Every successful non-empty value is also written to a second slot with a
 * 7-day lifetime. If the producer throws while a fresh value is missing —
 * the source is down, slow, or changed its markup — that slot is served
 * instead of an empty page, flagged `stale: true` so the UI can say the data
 * is older.
 *
 * This exists because "the scrape failed" must not become "the site has no
 * matches today". A visitor should still see the last correct table.
 *
 * Related corruption guards:
 *   - An empty array is NEVER stored as last-known-good (one bad scrape would
 *     otherwise pin "no matches" for a week), and its fresh TTL is capped at
 *     60s so a transient empty page self-heals within a minute.
 *   - Corrupt cache entries (unparseable JSON) are treated as misses, never
 *     thrown to the visitor.
 *   - Concurrent misses for the same key share ONE producer call, so a burst
 *     of visitors cannot stampede the source.
 *   - After a failure, requests back off for 15s: they get the stale value
 *     immediately (or a fast error when there is none) instead of each
 *     waiting out a 12-second source timeout.
 */

const memory = new Map<string, { expires: number; value: string }>();
const lastGoodMemory = new Map<string, string>();
/** key -> timestamp until which we skip calling the producer after a failure. */
const retryAfter = new Map<string, number>();
/** key -> the single in-flight producer promise every waiter shares. */
const inflight = new Map<string, Promise<CacheResult<unknown>>>();

/** Long enough that a multi-day source outage still has something to serve. */
const LAST_GOOD_MAX_AGE = 7 * 86400;
/** How long an empty result may be served before we ask the source again. */
const EMPTY_FRESH_CAP = 60;
/** Back-off window after a failed producer call. */
const FAILURE_BACKOFF_MS = 15_000;

function hasEdgeCache(): boolean {
  return typeof caches !== "undefined" && !!(caches as any).default;
}

function edgeRequest(key: string, slot: "fresh" | "lastgood"): Request {
  return new Request(`https://cache.internal/${slot}/${encodeURIComponent(key)}`);
}

async function edgeRead(key: string, slot: "fresh" | "lastgood"): Promise<string | null> {
  if (!hasEdgeCache()) return null;
  try {
    const cache = (caches as any).default as Cache;
    const res = await cache.match(edgeRequest(key, slot));
    return res ? await res.text() : null;
  } catch {
    return null;
  }
}

async function edgeWrite(
  key: string,
  slot: "fresh" | "lastgood",
  text: string,
  maxAge: number,
): Promise<void> {
  if (!hasEdgeCache()) return;
  try {
    const cache = (caches as any).default as Cache;
    const headers = new Headers({ "content-type": "application/json" });
    headers.set("cache-control", `max-age=${Math.max(0, Math.floor(maxAge))}`);
    await cache.put(edgeRequest(key, slot), new Response(text, { headers }));
  } catch {
    // Non-fatal: the memory tier still works.
  }
}

function parseSafe<T>(text: string): { ok: true; value: T } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as T };
  } catch {
    return { ok: false };
  }
}

function isEmptyArray(value: unknown): boolean {
  return Array.isArray(value) && value.length === 0;
}

export interface CacheOptions {
  /** Seconds the value stays fresh. `0` means every read re-produces. */
  ttl: number;
  /** Extra seconds an expired value may still be served while revalidating. */
  staleWhileRevalidate?: number;
}

export interface CacheResult<T> {
  value: T;
  /** True when the value came from a cache slot instead of `produce()`. */
  hit: boolean;
  /** True when the producer failed and this is the last-known-good value. */
  stale: boolean;
}

export async function cachedJson<T>(
  key: string,
  opts: CacheOptions,
  produce: () => Promise<T>,
): Promise<CacheResult<T>> {
  const now = Date.now();

  const mem = memory.get(key);
  if (mem && mem.expires > now) {
    const parsed = parseSafe<T>(mem.value);
    if (parsed.ok) return { value: parsed.value, hit: true, stale: false };
    memory.delete(key); // corrupt entry: drop it and fall through to a miss
  }

  const freshEdge = await edgeRead(key, "fresh");
  if (freshEdge !== null) {
    const parsed = parseSafe<T>(freshEdge);
    if (parsed.ok) {
      memory.set(key, { expires: now + opts.ttl * 1000, value: freshEdge });
      // An empty edge entry must not become the fallback either.
      if (!isEmptyArray(parsed.value)) lastGoodMemory.set(key, freshEdge);
      return { value: parsed.value, hit: true, stale: false };
    }
    // Corrupt edge entry: ignore it and re-produce below.
  }

  // A recent failure: serve the last good value without retrying the source,
  // so an outage cannot turn every page view into a 12-second stall.
  if ((retryAfter.get(key) ?? 0) > now) {
    const lastGood =
      lastGoodMemory.get(key) ?? (await edgeRead(key, "lastgood"));
    if (lastGood !== null) {
      const parsed = parseSafe<T>(lastGood);
      if (parsed.ok) return { value: parsed.value, hit: true, stale: true };
    }
    throw new Error("source temporarily unavailable (retry backing off)");
  }

  // Stampede guard: concurrent misses share one producer call.
  const pending = inflight.get(key) as Promise<CacheResult<T>> | undefined;
  if (pending) return pending;

  const run = (async (): Promise<CacheResult<T>> => {
    try {
      const value = await produce();
      const text = JSON.stringify(value);
      if (text === undefined) {
        // e.g. produce() returned undefined: caching it would corrupt reads.
        throw new Error("producer returned a non-serialisable value");
      }
      const empty = isEmptyArray(value);

      // Never cache an empty result as last-known-good.
      if (!empty) {
        lastGoodMemory.set(key, text);
        await edgeWrite(key, "lastgood", text, LAST_GOOD_MAX_AGE);
      }

      // ttl 0 is the test/dev sentinel for "always miss"; only cap real TTLs.
      const freshTtl =
        opts.ttl === 0 ? 0 : empty ? Math.min(opts.ttl, EMPTY_FRESH_CAP) : opts.ttl;
      memory.set(key, { expires: Date.now() + freshTtl * 1000, value: text });
      await edgeWrite(
        key,
        "fresh",
        text,
        freshTtl + (empty ? 0 : (opts.staleWhileRevalidate ?? 0)),
      );

      return { value, hit: false, stale: false };
    } catch (err) {
      // Back off the source briefly; serve the last good value if we have one.
      retryAfter.set(key, Date.now() + FAILURE_BACKOFF_MS);

      const fallback =
        lastGoodMemory.get(key) ?? (await edgeRead(key, "lastgood"));
      if (fallback !== null && fallback !== undefined) {
        const parsed = parseSafe<T>(fallback);
        if (parsed.ok) return { value: parsed.value, hit: true, stale: true };
      }
      throw err;
    }
  })();

  inflight.set(key, run as Promise<CacheResult<unknown>>);
  try {
    return await run;
  } finally {
    if (inflight.get(key) === (run as Promise<CacheResult<unknown>>)) {
      inflight.delete(key);
    }
  }
}

export function clearMemoryCache(): void {
  memory.clear();
  lastGoodMemory.clear();
  retryAfter.clear();
  inflight.clear();
}
