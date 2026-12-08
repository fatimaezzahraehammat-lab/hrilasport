import { isValidTz, DEFAULT_TZ } from "@shared/format";
import { competitionTier, compareMatches, matchHype } from "@shared/competitions";
import type { Match } from "@shared/types";

export function resolveTz(url: URL): string {
  const t = url.searchParams.get("tz");
  return isValidTz(t) ? t : DEFAULT_TZ;
}

/** Query suffix preserving the timezone choice across links. */
export function tzQuery(tz: string): string {
  return tz === DEFAULT_TZ ? "" : `?tz=${encodeURIComponent(tz)}`;
}

export interface CompGroup {
  slug: string;
  nameAr: string;
  emblem: string | null;
  areaAr: string;
  tier: number;
  matches: Match[];
  liveCount: number;
}

/**
 * Group matches by competition, ordered by editorial prominence.
 *
 * Ordering: competition tier (Champions League first), then competitions that
 * currently have a live match, then competitions whose fixtures involve a
 * high-interest club, then earliest kickoff. Within a group the same logic
 * applies via `compareMatches`.
 */
export function groupByCompetition(
  matches: Match[],
  opts: { excludeLive?: boolean } = {},
): CompGroup[] {
  const map = new Map<string, CompGroup>();

  for (const m of matches) {
    const isLive = m.status === "LIVE" || m.status === "PAUSED";
    if (opts.excludeLive && isLive) continue;

    const key = m.competition.slug;
    let g = map.get(key);
    if (!g) {
      g = {
        slug: key,
        nameAr: m.competition.nameAr,
        emblem: m.competition.emblem,
        areaAr: m.competition.areaAr,
        tier: competitionTier(key),
        matches: [],
        liveCount: 0,
      };
      map.set(key, g);
    }
    g.matches.push(m);
    if (isLive) g.liveCount++;
  }

  const groups = [...map.values()];
  for (const g of groups) g.matches.sort(compareMatches);

  groups.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.liveCount !== b.liveCount) return b.liveCount - a.liveCount;

    const hypeA = a.matches.reduce((n, m) => n + matchHype(m), 0);
    const hypeB = b.matches.reduce((n, m) => n + matchHype(m), 0);
    if (hypeA !== hypeB) return hypeB - hypeA;

    return a.matches[0].utcDate.localeCompare(b.matches[0].utcDate);
  });

  return groups;
}

export function liveMatches(matches: Match[]): Match[] {
  return matches
    .filter((m) => m.status === "LIVE" || m.status === "PAUSED")
    .sort(compareMatches);
}

export function countByStatus(matches: Match[]) {
  return {
    total: matches.length,
    live: matches.filter((m) => m.status === "LIVE" || m.status === "PAUSED").length,
    finished: matches.filter((m) => m.status === "FINISHED").length,
    upcoming: matches.filter((m) => m.status === "SCHEDULED" || m.status === "TIMED").length,
  };
}
