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

  const cacheKey = `date:${provider}:${dateKey}`;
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
    // Deliberately NOT falling back to demo data here. Showing invented
    // fixtures because a scrape broke is the exact failure this project was
    // asked to stop doing. An empty page with an honest error is correct.
    return {
      matches: [],
      origin: "error",
      dayKey: dateKey,
      note: `تعذّر جلب جدول المباريات من المصدر (${(err as Error).message.slice(0, 160)}). لم تُعرض أي بيانات بديلة.`,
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
 * Public URL segment for a match.
 *
 * The source supplies Arabic team names, which produce an empty Latin slug.
 * Rather than emit "-vs--" for every Arabic fixture, fall back to the match id,
 * which is already stable and unique. Readable when we have Latin names,
 * correct when we do not.
 */
export function encodeMatchSlug(m: Match): string {
  const home = latinSlug(m.home.name);
  const away = latinSlug(m.away.name);
  const short = sanitizeId(m.id);
  if (home && away) return `${home}-vs-${away}-${short}`;
  return short;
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
  for (const offset of [0, -1, 1, -2, -3, 2, 3] as DayOffset[]) {
    const { matches } = await getDayMatches(offset, tz, now);
    const hit = matches.find((m) => m.id === idOrSlug || encodeMatchSlug(m) === idOrSlug);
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
  const latin = latinSlug(name);
  if (latin) return latin;
  // Arabic names have no Latin form; hash gives a stable, collision-resistant
  // segment that survives restarts and redeploys.
  return `t-${stableHash(name.trim())}`;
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
