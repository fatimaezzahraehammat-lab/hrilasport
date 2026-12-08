import type { Match, MatchStatus } from "../types";
import { COMPETITIONS, toPublicCompetition } from "../competitions";
import { arabicTeamName } from "../teams";
import { resolveChannelId } from "../broadcast";
import { dayWindow, dayKeyFor, type DayOffset } from "../format";

/**
 * Deterministic demo dataset.
 *
 * Used ONLY when no provider key is configured. It exists so the site is
 * deployable, testable and visually complete before a data key is added.
 * Every page that renders it shows a "بيانات تجريبية" badge — demo data is
 * never presented as live results.
 */

interface Template {
  comp: string;
  home: string;
  away: string;
  /** UTC hour */
  hour: number;
  minute: number;
}

const TEMPLATES: Template[] = [
  // Europe
  { comp: "champions-league", home: "Real Madrid", away: "Manchester City", hour: 19, minute: 0 },
  { comp: "champions-league", home: "Barcelona", away: "Bayern Munich", hour: 19, minute: 0 },
  { comp: "premier-league", home: "Liverpool", away: "Arsenal", hour: 16, minute: 30 },
  { comp: "premier-league", home: "Chelsea", away: "Tottenham", hour: 14, minute: 0 },
  { comp: "premier-league", home: "Manchester United", away: "Newcastle", hour: 20, minute: 0 },
  { comp: "la-liga", home: "Atletico Madrid", away: "Sevilla", hour: 18, minute: 30 },
  { comp: "la-liga", home: "Real Betis", away: "Villarreal", hour: 20, minute: 0 },
  { comp: "serie-a", home: "Juventus", away: "Napoli", hour: 17, minute: 0 },
  { comp: "serie-a", home: "Inter", away: "AC Milan", hour: 19, minute: 45 },
  { comp: "bundesliga", home: "Bayern Munich", away: "Borussia Dortmund", hour: 17, minute: 30 },
  { comp: "ligue-1", home: "Paris Saint-Germain", away: "Marseille", hour: 20, minute: 45 },
  { comp: "eredivisie", home: "Ajax", away: "PSV", hour: 15, minute: 30 },

  // MENA
  { comp: "saudi-pro-league", home: "Al Hilal", away: "Al Nassr", hour: 17, minute: 0 },
  { comp: "saudi-pro-league", home: "Al Ittihad", away: "Al Ahli", hour: 19, minute: 0 },
  { comp: "egyptian-premier-league", home: "Al Ahly", away: "Zamalek", hour: 18, minute: 0 },
  { comp: "egyptian-premier-league", home: "Pyramids", away: "Ismaily", hour: 20, minute: 0 },
  { comp: "botola", home: "Raja Casablanca", away: "Wydad Casablanca", hour: 19, minute: 30 },
  { comp: "algerian-ligue-1", home: "CR Belouizdad", away: "JS Kabylie", hour: 16, minute: 0 },
  { comp: "tunisian-ligue-1", home: "Esperance", away: "Club Africain", hour: 17, minute: 0 },
  { comp: "qatar-stars-league", home: "Al Sadd", away: "Al Duhail", hour: 16, minute: 30 },
  { comp: "uae-pro-league", home: "Al Ain", away: "Al Wasl", hour: 16, minute: 0 },

  // Africa
  { comp: "caf-champions-league", home: "Al Ahly", away: "Esperance", hour: 18, minute: 0 },
];

/** Small deterministic hash so scores are stable across requests. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function scoreFor(id: string): { home: number; away: number } {
  const h = hash(id);
  return { home: h % 4, away: (h >> 4) % 4 };
}

/**
 * Derive a match state from the clock alone.
 *
 * Order matters. The previous version fell through to SCHEDULED after 130
 * minutes, which displayed a match that kicked off three hours ago as
 * "لم تبدأ بعد" — a visible, wrong statement about a fixture. Anything past
 * the 130-minute mark is finished, full stop.
 */
function statusFor(
  kickoff: Date,
  now: Date,
): { status: MatchStatus; minute: number | null } {
  const diffMin = (now.getTime() - kickoff.getTime()) / 60000;

  // Before kickoff.
  if (diffMin < 0) return { status: "SCHEDULED", minute: null };

  // First half: 0-45.
  if (diffMin <= 45) return { status: "LIVE", minute: Math.max(1, Math.floor(diffMin)) };

  // Half-time: 45-60.
  if (diffMin <= 60) return { status: "PAUSED", minute: 45 };

  // Second half: 60-110 (the clock keeps counting to 90+).
  if (diffMin <= 110) return { status: "LIVE", minute: Math.min(90, Math.floor(diffMin)) };

  // Anything beyond that, including days ago, is over.
  return { status: "FINISHED", minute: null };
}

export function seedMatchesForDate(dateKey: string, now = new Date()): Match[] {
  const [y, m, d] = dateKey.split("-").map(Number);

  return TEMPLATES.map((t, i) => {
    const def = COMPETITIONS.find((c) => c.slug === t.comp)!;
    const kickoff = new Date(Date.UTC(y, m - 1, d, t.hour, t.minute, 0));
    const id = `seed:${dateKey}:${i}`;
    const { status, minute } = statusFor(kickoff, now);
    const finished = status === "FINISHED";
    const sc = finished ? scoreFor(id) : { home: null, away: null };

    const homeAr = arabicTeamName(t.home);
    const awayAr = arabicTeamName(t.away);

    const match: Match = {
      id,
      competition: toPublicCompetition(def),
      utcDate: kickoff.toISOString(),
      status,
      minute,
      matchday: null,
      venue: null,
      home: { id: `seed:${t.home}`, name: t.home, nameAr: homeAr.ar, crest: null },
      away: { id: `seed:${t.away}`, name: t.away, nameAr: awayAr.ar, crest: null },
      score: { home: sc.home, away: sc.away },
      halfTime: finished
        ? { home: Math.floor((sc.home ?? 0) / 2), away: Math.floor((sc.away ?? 0) / 2) }
        : null,
      channelId: null,
    };
    match.channelId = resolveChannelId(match);
    return match;
  });
}

export function seedMatches(offset: DayOffset, tz = "Asia/Riyadh", now = new Date()): Match[] {
  const { key } = dayWindow(offset, tz, now);
  return seedMatchesForDate(key, now);
}

export function seedDayKey(offset: DayOffset, tz = "Asia/Riyadh", now = new Date()): string {
  return dayKeyFor(offset, tz, now);
}
