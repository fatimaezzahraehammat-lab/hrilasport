/**
 * kooralives.com.im fixture source (migrated from kooralive.la on
 * 2026-12-15; the old domain's /matches-today/ now serves an empty
 * no-data page, which broke the site until BASE was updated).
 *
 * Why this exists: the free API-Football plan only serves a three-day window
 * and does not cover the 2026 season for most leagues, which cannot power a
 * fixtures site. The source site publishes its schedule as server-rendered
 * HTML, so we parse the facts out of it: teams, kickoff, score, competition and
 * broadcaster name.
 *
 * Hard rules, because this is HTML and HTML changes:
 *
 *   1. A block that does not yield two team names AND a kickoff time is
 *      discarded. A half-parsed fixture is worse than a missing one — that is
 *      how a page ends up claiming Real Madrid are playing when they are not.
 *   2. If the page contains match markers but we parse zero fixtures, we throw.
 *      Silence would mean "no matches today", which is a lie. Failing lets the
 *      caller show its own error state.
 *   3. We never read the outbound stream links. Only fixture facts and images.
 *   4. Times are published in Riyadh time; conversion to UTC is explicit.
 */

import type { Competition, Match, MatchStatus, Team } from "../types";
import { competitionByArabicName } from "../competitions";
import { channelIdFromName } from "../channels";
import { resolveCrest } from "../logos";
import { dayKeyFor } from "../format";

const BASE = "https://kooralives.com.im";
const PATHS: Record<number, string> = {
  [-1]: "/matches-yesterday/",
  [0]: "/matches-today/",
  [1]: "/matches-tomorrow/",
};

/** The source publishes kickoff times in Asia/Riyadh (UTC+3, no DST). */
const SOURCE_TZ_OFFSET_MINUTES = 3 * 60;

const REQUEST_HEADERS: Record<string, string> = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml",
  "accept-language": "ar,en;q=0.9",
};

export interface KooraParseResult {
  matches: Match[];
  /** Blocks found in the HTML, before validation. */
  blocksSeen: number;
  /** Blocks dropped because a required field was missing. */
  dropped: { reason: string; home?: string; away?: string }[];
}

// ── Parsing helpers ─────────────────────────────────────────────────────────

function stripTags(s: string): string {
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => {
      const cp = parseInt(h, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : " ";
    })
    .replace(/&#(\d+);/g, (_m, d: string) => {
      const cp = Number(d);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : " ";
    })
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** "07:00 PM" -> minutes since midnight, or null. */
function parseClock(raw: string | null): number | null {
  if (!raw) return null;
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(raw.trim());
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (/PM/i.test(m[3])) h += 12;
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Riyadh wall-clock -> UTC instant.
 * `dateKey` is the Riyadh calendar date the page represents.
 */
function riyadhToUtc(dateKey: string, minutesOfDay: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcMs = Date.UTC(y, m - 1, d, 0, minutesOfDay, 0) - SOURCE_TZ_OFFSET_MINUTES * 60000;
  return new Date(utcMs).toISOString();
}

function mapStatus(blockClass: string, statText: string): MatchStatus {
  const cls = blockClass.toLowerCase();
  if (cls.includes("live")) return "LIVE";
  if (cls.includes("finished")) return "FINISHED";
  if (cls.includes("comming-soon")) return "TIMED";
  if (cls.includes("not-started")) return "SCHEDULED";
  if (cls.includes("postponed")) return "POSTPONED";
  if (cls.includes("cancel")) return "CANCELLED";

  // Class was unexpected: fall back to the visible status text, then give up.
  if (statText.includes("انتهت")) return "FINISHED";
  if (statText.includes("جارية")) return "LIVE";
  if (statText.includes("بعد قليل")) return "TIMED";
  return "SCHEDULED";
}

/** Extract one match block into a validated record, or a reason it failed. */
function parseBlock(
  html: string,
  dateKey: string,
): { ok: true; match: Match } | { ok: false; reason: string; home?: string; away?: string } {
  const blockClass = /class="AY_Match ([^"]*)"/.exec(html)?.[1] ?? "";

  const teamNames = [...html.matchAll(/<div class="TM_Name">([\s\S]*?)<\/div>/g)].map((m) =>
    stripTags(m[1]),
  );
  if (teamNames.length !== 2 || !teamNames[0] || !teamNames[1]) {
    return { ok: false, reason: "expected two team names", home: teamNames[0], away: teamNames[1] };
  }
  const [homeName, awayName] = teamNames;
  if (homeName === awayName) {
    return { ok: false, reason: "both sides are the same team", home: homeName, away: awayName };
  }

  const rawTime = /class='MT_Time'>([^<]*)</.exec(html)?.[1] ?? null;
  const minutes = parseClock(rawTime);
  if (minutes === null) {
    return { ok: false, reason: `unparseable kickoff time "${rawTime ?? ""}"`, home: homeName, away: awayName };
  }

  // Competition is the last entry of the info list; channel is the first.
  const infoHtml = /<div class="MT_Info"><ul>([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? "";
  const info = [...infoHtml.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => stripTags(m[1]));
  const competitionNameAr = info[info.length - 1] ?? "";
  const channelName = info[0] ?? "";

  const logoUrls = [...html.matchAll(/data-src="([^"]+)"/g)].map((m) => m[1]);
  const homeLogo = logoUrls[0] ?? null;
  const awayLogo = logoUrls[1] ?? null;

  const statText = stripTags(/class='MT_Stat'>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "");
  const status = mapStatus(blockClass, statText);

  // Goals are present in the markup even before kickoff, so only trust them
  // for matches that have actually started or finished.
  const goalValues = [...html.matchAll(/class="RS-goals">([^<]*)</g)].map((m) => Number(m[1].trim()));
  const showScore = status === "LIVE" || status === "PAUSED" || status === "FINISHED";
  const score =
    showScore && goalValues.length === 2 && goalValues.every((n) => Number.isFinite(n))
      ? { home: goalValues[0], away: goalValues[1] }
      : { home: null, away: null };

  const utcDate = riyadhToUtc(dateKey, minutes);

  // Competition resolution never merges two different names into one slug.
  const { competition } = competitionNameAr
    ? competitionByArabicName(competitionNameAr)
    : competitionByArabicName("غير محدد");

  const comp: Competition = {
    ...competition,
    emblem: null,
  };

  const teamId = (name: string) => `koora:${name}`;
  const home: Team = {
    id: teamId(homeName),
    name: homeName,
    nameAr: homeName,
    crest: resolveCrest(homeName, homeLogo, { teamId: teamId(homeName) }),
  };
  const away: Team = {
    id: teamId(awayName),
    name: awayName,
    nameAr: awayName,
    crest: resolveCrest(awayName, awayLogo, { teamId: teamId(awayName) }),
  };

  // Stable id: same fixture on the same day always produces the same id, so
  // the URL and the cache key do not churn between requests.
  let h = 2166136261;
  const seed = `${dateKey}|${comp.slug}|${homeName}|${awayName}`;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const id = `koora:${dateKey}:${(h >>> 0).toString(36)}`;

  const match: Match = {
    id,
    competition: comp,
    utcDate,
    status,
    minute: null,
    matchday: null,
    venue: null,
    home,
    away,
    score,
    halfTime: null,
    channelId: channelIdFromName(channelName),
    channelLabel: channelName || null,
  };

  return { ok: true, match };
}

/** Parse a full page. Exported for the offline parser test. */
export function parseKooraPage(html: string, dateKey: string): KooraParseResult {
  const starts = [...html.matchAll(/<div class="AY_Match[^"]*">/g)].map((m) => m.index as number);
  const blocksSeen = starts.length;

  if (blocksSeen === 0) {
    return { matches: [], blocksSeen: 0, dropped: [] };
  }

  const dropped: KooraParseResult["dropped"] = [];
  const matches: Match[] = [];

  starts.forEach((start, i) => {
    const chunk = html.slice(start, starts[i + 1] ?? html.length);
    const res = parseBlock(chunk, dateKey);
    if (res.ok) matches.push(res.match);
    else dropped.push({ reason: res.reason, home: res.home, away: res.away });
  });

  // Markers but nothing parsed means the markup changed. Throwing is the whole
  // point: it surfaces as a data error instead of an empty "no matches" page.
  // Exception: the source's own empty-day state is a single AY_Match block
  // holding <p class="no-data__msg">لا يوجد مباريات هذا اليوم</p>. That is a
  // legitimate "no fixtures published", not a markup break — return empty
  // instead of throwing (seen 2026-12-15 when the old domain served it).
  if (matches.length === 0 && blocksSeen > 0) {
    const firstChunk = html.slice(starts[0] as number, starts[1] ?? html.length);
    if (blocksSeen === 1 && /<p class="no-data__msg">/.test(firstChunk)) {
      return { matches: [], blocksSeen, dropped: [] };
    }
    throw new Error(
      `koora: found ${blocksSeen} match blocks but parsed none (first reason: ${dropped[0]?.reason ?? "unknown"})`,
    );
  }

  return { matches, blocksSeen, dropped };
}

// ── Network ─────────────────────────────────────────────────────────────────

/**
 * Which of the three available pages a date corresponds to.
 * Returns null when the date is outside the window the source publishes.
 */
export function offsetForDate(dateKey: string): -1 | 0 | 1 | null {
  for (const offset of [-1, 0, 1] as const) {
    if (dayKeyFor(offset, "Asia/Riyadh") === dateKey) return offset;
  }
  return null;
}

export async function fetchKooraDay(dateKey: string): Promise<KooraParseResult> {
  const offset = offsetForDate(dateKey);
  if (offset === null) {
    throw new Error(`koora: ${dateKey} is outside the published window (yesterday/today/tomorrow)`);
  }

  const url = BASE + PATHS[offset];

  // One retry on a transient failure (network error, timeout, or 5xx). A
  // single dropped connection from the source host should not be what a
  // visitor sees; the cache's back-off then protects the source if it is
  // genuinely down. 4xx is not retried — retrying cannot fix it.
  let lastResponse: Response | null = null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, { headers: REQUEST_HEADERS, signal: controller.signal });
      if (res.ok || res.status < 500) {
        lastResponse = res;
        lastError = null;
        break;
      }
      lastResponse = res;
    } catch (err) {
      lastError = err;
      lastResponse = null;
    } finally {
      clearTimeout(timer);
    }
    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  if (lastResponse === null) {
    throw lastError instanceof Error ? lastError : new Error(`koora: failed to fetch ${url}`);
  }
  if (!lastResponse.ok) {
    throw new Error(`koora: ${url} returned ${lastResponse.status}`);
  }

  const html = await lastResponse.text();
  return parseKooraPage(html, dateKey);
}
