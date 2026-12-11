import type { Match, DataOrigin } from "./types";
import { readConfig } from "./config";
import { cachedJson } from "./cache";
import { dayWindow, dayKeyFor, type DayOffset, DEFAULT_TZ } from "./format";
import { fetchFootballData } from "./providers/footballData";
import { fetchApiFootball } from "./providers/apiFootball";
import { fetchKooraDay, offsetForDate } from "./providers/koora";
import { seedMatchesForDate } from "./providers/seed";

export interface DayResult {
  matches: Match[];
  origin: DataOrigin;
  dayKey: string;
  /** Human-readable reason when we fell back to seed data. */
  note?: string;
}

type ProviderName = "koora" | "football-data" | "api-football" | "seed";

const SEED_NOTE = "لا يوجد مصدر بيانات مُهيأ — تُعرض بيانات تجريبية.";

/**
 * Provider selection.
 *
 * `koora` is the default: it publishes a full schedule with Arabic team names,
 * crests and broadcaster names, and it has no daily request quota. The API
 * providers stay available behind DATA_PROVIDER for anyone with a paid plan,
 * but they are no longer the default.
 */
function chooseProvider(): ProviderName {
  const cfg = readConfig();

  if (cfg.provider === "seed") return "seed";
  if (cfg.provider === "koora") return "koora";
  if (cfg.provider === "football-data") return cfg.footballDataKey ? "football-data" : "seed";
  if (cfg.provider === "api-football") return cfg.apiFootballKey ? "api-football" : "seed";

  // auto: prefer the scrape (no quota), then a keyed API, then demo data.
  return "koora";
}

export function activeProviderName(): ProviderName {
  return chooseProvider();
}

/**
 * Last line of defence against corrupt provider output, applied before a
 * result is cached or rendered. A provider (especially an HTML scraper whose
 * source just redesigned) can emit duplicates, impossible dates, a team
 * playing itself, or string scores. Every one of those would otherwise be
 * cached for hours and shown to visitors as fact.
 *
 * Anything that cannot be trusted is dropped; the caller decides whether a
 * partial result is acceptable (see the ratio check in getMatchesForDate).
 */
export function sanitizeMatches(matches: Match[]): Match[] {
  if (!Array.isArray(matches)) return [];
  const seenIds = new Set<string>();
  const seenFixtures = new Set<string>();
  const out: Match[] = [];

  for (const m of matches) {
    if (!m || typeof m !== "object") continue;
    const homeName = m.home?.nameAr?.trim() ?? "";
    const awayName = m.away?.nameAr?.trim() ?? "";
    if (!m.id || !homeName || !awayName) continue;
    if (homeName.toLowerCase() === awayName.toLowerCase()) continue;
    if (!m.competition?.slug) continue;
    const kickoff = Date.parse(m.utcDate ?? "");
    if (!Number.isFinite(kickoff)) continue;

    const fixtureKey = `${m.utcDate}|${homeName.toLowerCase()}|${awayName.toLowerCase()}`;
    if (seenIds.has(m.id) || seenFixtures.has(fixtureKey)) continue;
    seenIds.add(m.id);
    seenFixtures.add(fixtureKey);

    const goal = (v: unknown): number | null =>
      typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;

    out.push({
      ...m,
      home: { ...m.home, nameAr: homeName },
      away: { ...m.away, nameAr: awayName },
      score: { home: goal(m.score?.home), away: goal(m.score?.away) },
      minute:
        typeof m.minute === "number" && Number.isFinite(m.minute) && m.minute >= 0
          ? Math.floor(m.minute)
          : null,
    });
  }
  return out;
}

/**
 * Thrown when a day's page contains another day's fixtures.
 *
 * Kept as its own type so the caller can report "not published yet" instead of
 * a generic fetch failure.
 */
class DuplicatePageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicatePageError";
  }
}

/**
 * Matches for one calendar day (in the reference timezone).
 *
 * Caching is deliberately aggressive: the day is immutable once every match
 * has finished, so finished days get a long TTL while a day with a live match
 * gets a very short one. This is what keeps us inside free API quotas.
 */
export async function getMatchesForDate(
  dateKey: string,
  tz: string = DEFAULT_TZ,
  now: Date = new Date(),
): Promise<DayResult> {
  const provider = chooseProvider();
  const cfg = readConfig();

  if (provider === "seed") {
    return { matches: seedMatchesForDate(dateKey, now), origin: "seed", dayKey: dateKey, note: SEED_NOTE };
  }

  // The source publishes exactly three pages: yesterday, today, tomorrow. A
  // date outside that window is not a failure and must not be reported as one
  // ("could not fetch" would be false). It is simply not available.
  if (provider === "koora" && offsetForDate(dateKey) === null) {
    return {
      matches: [],
      origin: "unavailable",
      dayKey: dateKey,
      note: "المصدر ينشر مباريات الأمس واليوم والغد فقط، لذلك لا تتوفر بيانات لهذا التاريخ.",
    };
  }

  const todayKey = dayKeyFor(0, tz, now);
  const isPast = dateKey < todayKey;

  // Version prefix: bumped when the shape or validity rules of a cached value
  // change. The duplicate-page bug above had already written wrong day tables
  // into the edge cache (7-day last-known-good), so old entries must never be
  // read again.
  const cacheKey = `date:v2:${provider}:${dateKey}`;
  const ttl = isPast ? cfg.finishedTtl : dateKey === todayKey ? cfg.liveTtl : cfg.upcomingTtl;

  try {
    const { value, hit, stale } = await cachedJson<Match[]>(
      cacheKey,
      { ttl, staleWhileRevalidate: isPast ? 86400 : 120 },
      async () => {
        let raw: Match[];
        if (provider === "koora") {
          const { matches, blocksSeen } = await fetchKooraDay(dateKey);
          // Half the blocks vanished: the markup almost certainly changed
          // shape. Serving a half-empty table as "today's matches" would be
          // worse than serving the last complete one, so fail loudly and
          // let the cache fall back to last-known-good.
          if (blocksSeen >= 4 && matches.length < blocksSeen * 0.5) {
            throw new Error(
              `koora: only ${matches.length} of ${blocksSeen} blocks parsed; refusing a partial table`,
            );
          }
          raw = matches;
        } else if (provider === "football-data") {
          const { matches } = await fetchFootballData(dateKey, dateKey, cfg.footballDataKey!);
          raw = matches;
        } else {
          const { matches } = await fetchApiFootball(dateKey, cfg.apiFootballKey!);
          raw = matches;
        }
        const clean = sanitizeMatches(raw);
        if (raw.length > 0 && clean.length === 0) {
          throw new Error("provider returned fixtures, but none were valid");
        }

        // ── duplicate-page guard ──────────────────────────────────────
        // The source intermittently answers /matches-tomorrow/ (and
        // /matches-yesterday/) with the *today* page. Every kickoff is then
        // stamped with the requested date, so the site publishes today's
        // fixtures as tomorrow's — with URLs that stop working the next day.
        //
        // A real schedule never repeats most of another day's fixtures, so a
        // large overlap means the page itself is wrong. Throwing keeps the
        // bad table out of the cache and lets last-known-good serve instead.
        if (provider === "koora" && dateKey !== todayKey && clean.length > 0) {
          const today = await getMatchesForDate(todayKey, tz, now);
          const idOf = (m: Match) => `${teamSlugOf(m.home.name)}|${teamSlugOf(m.away.name)}`;
          const todayIds = new Set(today.matches.map(idOf));
          const dupes = clean.filter((m) => todayIds.has(idOf(m))).length;
          if (dupes >= 3 && dupes >= clean.length * 0.5) {
            throw new DuplicatePageError(
              `koora: ${dateKey} repeats today's fixtures (${dupes}/${clean.length}); refusing this page`,
            );
          }
        }

        return clean;
      },
    );

    if (stale) {
      // The last attempt to refresh failed. The table below is real, complete
      // and previously correct — only older than usual. Say so plainly rather
      // than presenting it as current.
      return {
        matches: value,
        origin: "stale",
        dayKey: dateKey,
        note: "تعذّر تحديث البيانات الآن، لذلك تُعرض آخر نسخة صحيحة تم جلبها. النتائج قد تكون متأخرة قليلاً.",
      };
    }

    return { matches: value, origin: hit ? "cache" : "live", dayKey: dateKey };
  } catch (err) {
    // A duplicated page is not an outage: the source simply has not published
    // this day yet (its path still returns another day's list). Say that,
    // rather than showing an error the visitor can do nothing about.
    if (err instanceof DuplicatePageError) {
      return {
        matches: [],
        origin: "unavailable",
        dayKey: dateKey,
        note: "لم ينشر المصدر جدول مباريات هذا اليوم بعد. يُحدَّث الجدول تلقائياً عند توفره.",
      };
    }

    // The raw reason belongs in the Worker log, not in the Arabic page: an
    // English internal string ("retry backing off") on a visitor's screen is
    // noise they cannot act on.
    console.error("[fixtures]", dateKey, err);

    // A day the source has not reached yet is not a failure the visitor caused
    // or can fix; "not published yet" is both calmer and more accurate than a
    // red error box.
    const isFuture = dateKey > dayKeyFor(0, tz, now);
    return {
      matches: [],
      origin: isFuture ? "unavailable" : "error",
      dayKey: dateKey,
      note: isFuture
        ? "لم يتوفر جدول مباريات هذا اليوم بعد. يُحدَّث تلقائياً عند نشره."
        : "تعذّر تحديث جدول المباريات الآن. لم تُعرض بيانات بديلة، وسيُعاد المحاولة تلقائياً بعد قليل.",
    };
  }
}

export async function getDayMatches(
  offset: DayOffset,
  tz: string = DEFAULT_TZ,
  now: Date = new Date(),
): Promise<DayResult> {
  const { key } = dayWindow(offset, tz, now);
  return getMatchesForDate(key, tz, now);
}

/** Latin-only slug. Returns "" for Arabic names. */
function latinSlug(s: string): string {
  return s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stableHash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/**
 * Readable, path-safe fragment of a team name.
 *
 * Most names arrive in Arabic. The old behaviour fell back to a hash
 * (`t-16gom7r`), which is unreadable in the address bar, unhelpful in a SERP
 * snippet, and identical for nobody. Arabic URL segments are valid and render
 * right-to-left in search results, so the Arabic name is used directly when
 * there is no Latin form.
 *
 * Diacritics, tatweel and bidi control characters are removed because they
 * would make two spellings of the same team produce different URLs.
 */
function readableSlug(name: string): string {
  const cleaned = name
    .normalize("NFKC")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");

  const latin = latinSlug(cleaned);
  // Digits alone are not a name. "إسبانيا تحت 17" and "السنغال تحت 17" both
  // reduce to "17", which gave two different teams the same URL and two
  // different fixtures the same matchup page. Require a real letter.
  if (latin && /[a-z]/.test(latin)) return latin;

  return cleaned
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Public URL segment for a match: `home-vs-away-id`.
 *
 * The id suffix keeps the URL stable and unique even if two fixtures in
 * different competitions share team names on the same day.
 */
export function encodeMatchSlug(m: Match): string {
  const home = readableSlug(m.home.name);
  const away = readableSlug(m.away.name);
  const short = sanitizeId(m.id);
  if (home && away) return `${home}-vs-${away}-${short}`;
  return short;
}

/**
 * Normalise a URL path segment taken from `Astro.params`.
 *
 * Arabic URLs are percent-encoded in transit, and Astro does not always hand
 * the route param back decoded — the same page would then be found through a
 * raw href but 404 through an encoded one (or vice versa). Unicode
 * composition also varies between clients, so everything is NFC-normalised
 * before comparison.
 */
export function normalizeSlugParam(raw: string): string {
  let value = raw ?? "";
  try {
    if (/%[0-9a-f]{2}/i.test(value)) value = decodeURIComponent(value);
  } catch {
    // Malformed escape: keep the original so it simply fails to match.
  }
  return value.normalize("NFC");
}

/**
 * Look up one match by id or slug.
 *
 * Searches a 7-day window because match pages are linked from historical
 * result lists, not only from today. Anything older is a 404 by design —
 * unbounded lookup would mean unbounded API cost.
 */
export async function getMatchById(
  idOrSlug: string,
  tz: string = DEFAULT_TZ,
  now: Date = new Date(),
): Promise<Match | null> {
  const key = normalizeSlugParam(idOrSlug);
  for (const offset of [0, -1, 1, -2, -3, 2, 3] as DayOffset[]) {
    const { matches } = await getDayMatches(offset, tz, now);
    const hit = matches.find(
      (m) => m.id === key || encodeMatchSlug(m) === key || encodeMatchSlug(m).normalize("NFC") === key,
    );
    if (hit) return hit;
  }
  return null;
}

export async function getCompetitionDay(
  slug: string,
  dateKey: string,
  tz: string = DEFAULT_TZ,
  now: Date = new Date(),
): Promise<DayResult & { competition: Match["competition"] | null }> {
  const day = await getMatchesForDate(dateKey, tz, now);
  const filtered = day.matches.filter((m) => m.competition.slug === slug);
  return {
    ...day,
    matches: filtered,
    competition:
      filtered[0]?.competition ??
      day.matches.find((m) => m.competition.slug === slug)?.competition ??
      null,
  };
}

export async function getTeamMatches(
  teamSlug: string,
  tz: string = DEFAULT_TZ,
  now: Date = new Date(),
): Promise<{ matches: Match[]; origin: DataOrigin; dayKey: string }> {
  const days = await Promise.all(
    ([-1, 0, 1] as DayOffset[]).map((o) => getDayMatches(o, tz, now)),
  );
  const all = days.flatMap((d) => d.matches);
  const matches = all.filter(
    (m) => teamSlugOf(m.home.name) === teamSlug || teamSlugOf(m.away.name) === teamSlug,
  );
  return { matches, origin: days[0].origin, dayKey: dayKeyFor(0, tz, now) };
}

export function teamSlugOf(name: string): string {
  const readable = readableSlug(name);
  if (readable) return readable;
  // Only reached for names with no letters or digits at all; a hash is then
  // the only stable option.
  return `t-${stableHash(name.trim())}`;
}

/** Legacy hashed URL (`/teams/t-xxxx/`) for a team name, used for redirects. */
export function legacyTeamSlug(name: string): string {
  return `t-${stableHash(name.trim())}`;
}

/**
 * Matchup page segment for a fixture, or `null` when it would be meaningless.
 *
 * A pair URL is `<home>-vs-<away>`. When both names reduce to the same segment
 * the URL cannot identify two teams, and the matchup page 404s by design — so
 * callers must not link it or submit it in a sitemap.
 */
export function h2hPairOf(m: Match): string | null {
  const home = teamSlugOf(m.home.name);
  const away = teamSlugOf(m.away.name);
  if (!home || !away || home === away) return null;
  return `${home}-vs-${away}`;
}

/** Distinct teams appearing in a set of matches, for the team index + links. */
export function collectTeams(matches: Match[]) {
  const map = new Map<
    string,
    { slug: string; nameAr: string; name: string; crest: string | null; competitionSlug: string }
  >();
  for (const m of matches) {
    for (const t of [m.home, m.away]) {
      const slug = teamSlugOf(t.name);
      if (!map.has(slug)) {
        map.set(slug, {
          slug,
          nameAr: t.nameAr,
          name: t.name,
          crest: t.crest,
          competitionSlug: m.competition.slug,
        });
      }
    }
  }
  return [...map.values()].sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"));
}
