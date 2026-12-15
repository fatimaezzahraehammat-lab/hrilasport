/**
 * Centralised crest + emblem registry.
 *
 * Why this exists
 * ---------------
 * Logos were previously passed straight through from whichever provider
 * answered, so a team could end up with two different images depending on
 * which competition page rendered it, and a bad provider payload could put the
 * wrong badge next to a name with nothing to catch it.
 *
 * This module is the single place where an image URL becomes "the logo for team
 * X". It guarantees four properties:
 *
 *   1. One identity key per team. Identity is the normalised Latin name, the
 *      same key the Arabic dictionary uses, so a name that resolves to
 *      "ريال مدريد" also resolves to exactly one crest.
 *   2. URL validation. Only https images are accepted; data:, blob: and
 *      javascript: URLs are rejected outright. A provider that starts
 *      returning something else cannot inject markup into the page.
 *   3. Deterministic conflict resolution. If two sources disagree about a
 *      team's crest, the first registered winner is kept and the conflict is
 *      recorded for the verification script instead of silently flipping
 *      between renders.
 *   4. No guessing. An unknown team returns `null`, and the UI falls back to
 *      initials. We never substitute a "close enough" badge.
 *
 * Serving note
 * ------------
 * Crests are club trademarks. The URL that arrives here is only a *source*;
 * pages never put it directly in the HTML. `crestSrc()` rewrites it to our own
 * `/crest?src=` endpoint, which fetches the image server-side and caches it at
 * the edge. That keeps a third-party host out of the page source, stops the
 * browser leaking visitors to it, and means a hotlink-protection change on the
 * source does not break every badge at once.
 */

import { normaliseTeamKey } from "./teams";

export type LogoSource = "curated" | "provider";

export interface LogoEntry {
  key: string;
  url: string;
  source: LogoSource;
  /** Provider id when known, e.g. "fdo:86" — useful for debugging. */
  providerId?: string;
}

export interface LogoConflict {
  key: string;
  kept: string;
  rejected: string;
}

/**
 * Identity key for a team.
 *
 * Provider id wins when available. Name alone is not safe: "Al Ittihad" is a
 * different club in Egypt and in Saudi Arabia, and name-keying would give one
 * of them the other's badge. Names are only used when no id is supplied (the
 * seed provider, and the verification script).
 */
function teamKey(rawName: string, providerId?: string): string {
  if (providerId && providerId.trim()) return `id:${providerId.trim()}`;
  return normaliseTeamKey(rawName);
}

/** Curated overrides win over provider payloads. Empty until licensed assets
 *  are added; the registry works without them. */
const CURATED_TEAM_CRESTS: Record<string, string> = {};

/** Competition emblems, keyed by public slug. */
const CURATED_COMP_EMBLEMS: Record<string, string> = {};

const registry = new Map<string, LogoEntry>();
const conflicts: LogoConflict[] = [];
const seenUrls = new Set<string>();

const IMAGE_EXT = /\.(png|jpe?g|svg|webp|avif)(\?|#|$)/i;

/**
 * Accept only absolute https image URLs.
 *
 * We deliberately do not allow http:// — it would trigger mixed-content
 * blocking on our https pages and leak the visitor's page to a third party in
 * plaintext. Relative paths are rejected too, because a crest must be
 * self-describing: a bare filename cannot be attributed to a team.
 */
export function isSafeImageUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const s = raw.trim();
  if (s.length === 0 || s.length > 512) return false;
  if (!/^https:\/\//i.test(s)) return false;
  if (/[\s"'<>]/.test(s)) return false;

  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (!url.hostname.includes(".")) return false;
  // Data URIs and inline blobs never match, but be explicit.
  if (/^(data|blob|javascript):/i.test(s)) return false;

  // Provider CDNs sometimes omit an extension (e.g. /teams/86). Allow those
  // only on hosts we expect, so a random extension-less URL is not trusted.
  if (!IMAGE_EXT.test(url.pathname)) {
    const trusted = /(^|\.)(football-data\.org|api-sports\.io|media\.api-sports\.io)$/i;
    if (!trusted.test(url.hostname)) return false;
  }
  return true;
}

/**
 * Register a candidate logo. Returns the URL that is now canonical for the
 * team, which may be a previously registered one.
 */
export function registerCrest(
  rawName: string,
  rawUrl: unknown,
  meta: { source?: LogoSource; providerId?: string; teamId?: string } = {},
): string | null {
  const key = teamKey(rawName, meta.teamId ?? meta.providerId);
  if (!key) return null;

  const source: LogoSource = meta.source ?? "provider";
  const existing = registry.get(key);

  // Curated always wins and is never overwritten.
  if (existing && existing.source === "curated") return existing.url;

  if (!isSafeImageUrl(rawUrl)) {
    // A bad URL must not erase a good one.
    return existing?.url ?? null;
  }
  const url = rawUrl.trim();

  if (existing) {
    if (existing.url === url) return existing.url;
    if (source === "curated") {
      conflicts.push({ key, kept: url, rejected: existing.url });
      registry.set(key, { key, url, source, providerId: meta.providerId });
      return url;
    }
    // Provider vs provider disagreement: keep the first, record the clash.
    conflicts.push({ key, kept: existing.url, rejected: url });
    return existing.url;
  }

  // Same image must not be attached to two different teams. A shared URL is
  // almost always a provider placeholder ("no crest") or a mapping bug.
  if (seenUrls.has(url)) {
    conflicts.push({ key, kept: "(already used by another team)", rejected: url });
    return null;
  }

  seenUrls.add(url);
  registry.set(key, { key, url, source, providerId: meta.providerId });
  return url;
}

/** Curated crest for a team, if one exists. */
export function curatedCrest(rawName: string): string | null {
  const key = normaliseTeamKey(rawName);
  const hit = CURATED_TEAM_CRESTS[key];
  return hit && isSafeImageUrl(hit) ? hit : null;
}

/**
 * The one function pages and providers should call.
 * Returns a validated URL or null. Never throws, never guesses.
 */
export function resolveCrest(
  rawName: string,
  providerUrl?: unknown,
  opts: { teamId?: string } = {},
): string | null {
  const key = teamKey(rawName, opts.teamId);

  const curated = curatedCrest(rawName);
  if (curated) {
    registerCrest(rawName, curated, { source: "curated", teamId: opts.teamId });
    return curated;
  }

  if (providerUrl === undefined) {
    // Read-only lookup: do not mutate the registry from a render path.
    return registry.get(key)?.url ?? null;
  }

  return registerCrest(rawName, providerUrl, { source: "provider", teamId: opts.teamId });
}

/** Competition emblem by public slug. */
export function resolveEmblem(slug: string, providerUrl?: unknown): string | null {
  const curated = CURATED_COMP_EMBLEMS[slug];
  if (curated && isSafeImageUrl(curated)) return curated;
  return isSafeImageUrl(providerUrl) ? providerUrl.trim() : null;
}

/**
 * Hosts the image proxy is allowed to fetch from.
 *
 * An explicit allowlist, not "any https URL": the endpoint runs on our domain
 * and a permissive fetcher would be an SSRF hole (it could be pointed at
 * internal hosts). Only the hosts we actually receive crests from are listed.
 */
const PROXY_HOSTS: RegExp[] = [
  /(^|\.)kooralive\.la$/i,
  /(^|\.)kooralives\.com\.im$/i,
  /(^|\.)football-data\.org$/i,
  /(^|\.)api-sports\.io$/i,
];

/** True when `raw` is a safe image URL on a host we are willing to proxy. */
export function isProxiableImage(raw: unknown): raw is string {
  if (!isSafeImageUrl(raw)) return false;
  try {
    const host = new URL(raw).hostname;
    return PROXY_HOSTS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

/**
 * The value to put in an `<img src>`.
 *
 * Remote crests are routed through `/crest` so the page never hotlinks a
 * third-party host. A URL on a host we do not proxy is returned unchanged
 * rather than proxied into a guaranteed 400.
 */
export function crestSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  // Trailing slash is required: the site is built with trailingSlash: "always"
  // and an endpoint without it 404s.
  return isProxiableImage(url) ? `/crest/?src=${encodeURIComponent(url)}` : url;
}

/** Introspection for the verification script. */
export function logoRegistrySnapshot() {
  return {
    teams: [...registry.values()].sort((a, b) => a.key.localeCompare(b.key)),
    conflicts: [...conflicts],
    curatedTeams: Object.keys(CURATED_TEAM_CRESTS).length,
    curatedCompetitions: Object.keys(CURATED_COMP_EMBLEMS).length,
  };
}

export function resetLogoRegistry(): void {
  registry.clear();
  conflicts.length = 0;
  seenUrls.clear();
}
