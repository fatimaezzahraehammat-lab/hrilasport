/**
 * Two-tier cache that works on Cloudflare Workers and in plain Node.
 *
 * Tier 1: the edge Cache API (caches.default) when present â€” shared across
 *         isolates, survives warm restarts, free.
 * Tier 2: an in-isolate Map with TTL â€” avoids hammering tier 1 and keeps
 *         local dev fast.
 *
 * Keys are namespaced so a provider swap never serves another provider's data.
 */

const memory = new Map<string, { expires: number; value: string }>();

function hasEdgeCache(): boolean {
  return typeof caches !== "undefined" && !!(caches as any).default;
}

export interface CacheOptions {
  /** Seconds the value stays fresh. */
  ttl: number;
  /** Extra seconds an expired value may still be served while revalidating. */
  staleWhileRevalidate?: number;
}

export async function cachedJson<T>(
  key: string,
  opts: CacheOptions,
  produce: () => Promise<T>,
): Promise<{ value: T; hit: boolean }> {
  const now = Date.now();

  const mem = memory.get(key);
  if (mem && mem.expires > now) {
    return { value: JSON.parse(mem.value) as T, hit: true };
  }

  if (hasEdgeCache()) {
    try {
      const cache = (caches as any).default as Cache;
      const req = new Request(`https://cache.internal/${encodeURIComponent(key)}`);
      const res = await cache.match(req);
      if (res) {
        const text = await res.text();
        memory.set(key, { expires: now + opts.ttl * 1000, value: text });
        return { value: JSON.parse(text) as T, hit: true };
      }
    } catch {
      // Cache API unavailable or threw; fall through to produce().
    }
  }

  const value = await produce();
  const text = JSON.stringify(value);
  memory.set(key, { expires: now + opts.ttl * 1000, value: text });

  if (hasEdgeCache()) {
    try {
      const cache = (caches as any).default as Cache;
      const req = new Request(`https://cache.internal/${encodeURIComponent(key)}`);
      const headers = new Headers({ "content-type": "application/json" });
      headers.set("cache-control", `max-age=${opts.ttl + (opts.staleWhileRevalidate ?? 0)}`);
      await cache.put(req, new Response(text, { headers }));
    } catch {
      // Non-fatal.
    }
  }

  return { value, hit: false };
}

export function clearMemoryCache(): void {
  memory.clear();
}
