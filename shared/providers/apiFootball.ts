import type { Competition, Match, MatchStatus, Team } from "../types";
import { COMPETITIONS, toPublicCompetition } from "../competitions";
import { arabicTeamName } from "../teams";
import { resolveCrest, resolveEmblem } from "../logos";
import { resolveChannelId } from "../broadcast";

const BASE = "https://v3.football.api-sports.io";

/** League ids we care about. Keeps quota use predictable. */
export const APF_LEAGUE_IDS = COMPETITIONS.filter((c) => c.provider === "apf").map(
  (c) => Number(c.providerKey),
);

function mapStatus(short: string): MatchStatus {
  switch (short) {
    case "1H":
    case "2H":
    case "ET":
    case "BT":
    case "P":
    case "LIVE":
      return "LIVE";
    case "HT":
      return "PAUSED";
    case "FT":
    case "AET":
    case "PEN":
      return "FINISHED";
    case "PST":
      return "POSTPONED";
    case "SUSP":
    case "INT":
      return "SUSPENDED";
    case "CANC":
    case "ABD":
      return "CANCELLED";
    default:
      return "SCHEDULED";
  }
}

function competitionFor(league: any): Competition {
  const id = String(league?.id ?? "");
  const def = COMPETITIONS.find((c) => c.provider === "apf" && c.providerKey === id);
  if (def) {
    const pub = toPublicCompetition(def);
    return { ...pub, emblem: resolveEmblem(pub.slug, league?.logo) };
  }
  const name: string = league?.name ?? "مسابقة";
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    id: `apf:${id}`,
    name,
    nameAr: name,
    slug,
    emblem: resolveEmblem(slug, league?.logo),
    areaAr: league?.country ?? "",
  };
}

function teamFor(t: any): Team {
  const name: string = t?.name ?? "غير معروف";
  const { ar } = arabicTeamName(name);
  return {
    id: `apf:${t?.id ?? name}`,
    name,
    nameAr: ar,
    crest: resolveCrest(name, t?.logo ?? null),
  };
}

export function mapApfFixture(raw: any): Match {
  const fixture = raw?.fixture ?? {};
  const competition = competitionFor(raw?.league);
  const half = raw?.score?.halftime ?? {};

  const match: Match = {
    id: `apf:${fixture.id}`,
    competition,
    utcDate: fixture.date,
    status: mapStatus(fixture?.status?.short ?? "NS"),
    minute: fixture?.status?.elapsed ?? null,
    matchday: raw?.league?.round ? null : null,
    venue: fixture?.venue?.name ?? null,
    home: teamFor(raw?.teams?.home),
    away: teamFor(raw?.teams?.away),
    score: {
      home: raw?.goals?.home ?? null,
      away: raw?.goals?.away ?? null,
    },
    halfTime:
      half?.home != null || half?.away != null
        ? { home: half.home ?? null, away: half.away ?? null }
        : null,
    channelId: null,
  };
  match.channelId = resolveChannelId(match);
  return match;
}

export interface ApfFetchResult {
  matches: Match[];
  requestsRemaining: number | null;
}

/**
 * API-Football's free tier is 100 requests/day, so callers must pass a single
 * date and rely on the cache layer. We never loop over leagues here — one
 * request per day is the whole point.
 */
export async function fetchApiFootball(dateKey: string, key: string): Promise<ApfFetchResult> {
  const url = new URL(`${BASE}/fixtures`);
  url.searchParams.set("date", dateKey);
  url.searchParams.set("timezone", "UTC");

  const res = await fetch(url.toString(), {
    headers: { "x-apisports-key": key, Accept: "application/json" },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`api-football ${res.status}: ${body.slice(0, 200)}`);
  }

  const json: any = await res.json();
  const errors = json?.errors;
  if (errors && typeof errors === "object" && Object.keys(errors).length > 0) {
    throw new Error(`api-football error: ${JSON.stringify(errors).slice(0, 200)}`);
  }

  const wanted = new Set(APF_LEAGUE_IDS);
  const rows: any[] = (json?.response ?? []).filter((r: any) =>
    wanted.has(Number(r?.league?.id)),
  );

  const remaining = json?.results != null ? null : null;
  return { matches: rows.map(mapApfFixture), requestsRemaining: remaining };
}
