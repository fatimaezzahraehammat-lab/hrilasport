import type { Competition, Match, MatchStatus, Team } from "../types";
import { COMPETITIONS, toPublicCompetition } from "../competitions";
import { arabicTeamName } from "../teams";
import { resolveCrest } from "../logos";
import { resolveChannelId } from "../broadcast";

const BASE = "https://api.football-data.org/v4";

/** football-data.org codes we actually subscribe to (free tier = TIER_ONE). */
const FDO_CODES = COMPETITIONS.filter((c) => c.provider === "fdo").map((c) => c.providerKey);

function mapStatus(s: string): MatchStatus {
  switch (s) {
    case "IN_PLAY":
      return "LIVE";
    case "TIMED":
      return "TIMED";
    case "PAUSED":
      return "PAUSED";
    case "FINISHED":
      return "FINISHED";
    case "POSTPONED":
      return "POSTPONED";
    case "SUSPENDED":
      return "SUSPENDED";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "SCHEDULED";
  }
}

function competitionFor(code: string | undefined, name: string): Competition {
  const def = COMPETITIONS.find(
    (c) => c.provider === "fdo" && (c.providerKey === code || c.name === name),
  );
  if (def) return toPublicCompetition(def);
  return {
    id: `fdo:${code ?? name}`,
    name,
    nameAr: name,
    slug: (code ?? name).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    emblem: null,
    areaAr: "",
  };
}

function teamFor(t: any): Team {
  const name: string = t?.name ?? "غير معروف";
  const { ar } = arabicTeamName(name);
  return {
    id: `fdo:${t?.id ?? name}`,
    name,
    nameAr: ar,
    // Validated + deduped through the central registry.
    crest: resolveCrest(name, t?.crest ?? null),
  };
}

export function mapFdoMatch(raw: any): Match {
  const competition = competitionFor(raw?.competition?.code, raw?.competition?.name ?? "");
  const score = {
    home: raw?.score?.fullTime?.home ?? null,
    away: raw?.score?.fullTime?.away ?? null,
  };
  const halfTime = raw?.score?.halfTime
    ? { home: raw.score.halfTime.home ?? null, away: raw.score.halfTime.away ?? null }
    : null;

  const match: Match = {
    id: `fdo:${raw.id}`,
    competition,
    utcDate: raw.utcDate,
    status: mapStatus(raw.status),
    minute: raw.minute ?? null,
    matchday: raw.matchday ?? null,
    venue: raw.venue ?? null,
    home: teamFor(raw.homeTeam),
    away: teamFor(raw.awayTeam),
    score,
    halfTime,
    channelId: null,
  };
  match.channelId = resolveChannelId(match);
  return match;
}

export interface FdoFetchResult {
  matches: Match[];
  requestsRemaining: number | null;
}

export async function fetchFootballData(
  fromIso: string,
  toIso: string,
  key: string,
): Promise<FdoFetchResult> {
  const url = new URL(`${BASE}/matches`);
  url.searchParams.set("dateFrom", fromIso);
  url.searchParams.set("dateTo", toIso);
  url.searchParams.set("competitions", FDO_CODES.join(","));

  const res = await fetch(url.toString(), {
    headers: { "X-Auth-Token": key, Accept: "application/json" },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`football-data ${res.status}: ${body.slice(0, 200)}`);
  }

  const json: any = await res.json();
  const matches = (json?.matches ?? []).map(mapFdoMatch);
  const remaining = res.headers.get("X-Requests-Available-Minute");
  return { matches, requestsRemaining: remaining ? Number(remaining) : null };
}
