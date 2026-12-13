/**
 * Arabic formatting + timezone handling.
 *
 * The audience is MENA, so "today" is defined in a fixed reference zone
 * (Asia/Riyadh, matching the dominant competitor's presentation) rather than
 * the server's zone. Displayed times can be switched per-visitor.
 */

export interface TzOption {
  id: string;
  labelAr: string;
}

export const TIMEZONES: TzOption[] = [
  { id: "Asia/Riyadh", labelAr: "الرياض" },
  { id: "Africa/Cairo", labelAr: "القاهرة" },
  { id: "Africa/Casablanca", labelAr: "الدار البيضاء" },
  { id: "Africa/Algiers", labelAr: "الجزائر" },
  { id: "Africa/Tunis", labelAr: "تونس" },
  { id: "Asia/Qatar", labelAr: "الدوحة" },
  { id: "Asia/Dubai", labelAr: "دبي" },
  { id: "Asia/Baghdad", labelAr: "بغداد" },
  { id: "Asia/Amman", labelAr: "عمّان" },
  { id: "Asia/Beirut", labelAr: "بيروت" },
  { id: "Africa/Khartoum", labelAr: "الخرطوم" },
  { id: "Europe/London", labelAr: "لندن" },
  { id: "Europe/Paris", labelAr: "باريس" },
  { id: "Europe/Madrid", labelAr: "مدريد" },
];

export const DEFAULT_TZ = "Asia/Riyadh";

/** Arabic locale with Latin digits: scores and kickoff times align cleanly and
 *  match the convention used on Arabic football sites. */
const AR_NUM = "ar-EG-u-nu-latn";

export function isValidTz(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  return TIMEZONES.some((t) => t.id === tz);
}

/** Milliseconds that local wall-clock in `tz` is ahead of UTC at `date`. */
function offsetMs(date: Date, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = dtf.formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asUtc - date.getTime();
}

/** The calendar date (Y-M-D) that `date` falls on inside `tz`. */
export function localDateKey(date: Date, tz: string = DEFAULT_TZ): string {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return dtf.format(date); // en-CA gives YYYY-MM-DD
}

/** UTC instant for local midnight of `dateKey` in `tz`. */
export function zonedMidnightUtc(dateKey: string, tz: string = DEFAULT_TZ): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  let guess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  for (let i = 0; i < 3; i++) {
    const off = offsetMs(guess, tz);
    const next = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - off);
    if (Math.abs(next.getTime() - guess.getTime()) < 1000) return next;
    guess = next;
  }
  return guess;
}

export type DayOffset = -1 | 0 | 1;

export function dayKeyFor(offset: DayOffset, tz: string = DEFAULT_TZ, now = new Date()): string {
  const base = localDateKey(now, tz);
  const [y, m, d] = base.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + offset, 12, 0, 0));
  return localDateKey(shifted, "UTC");
}

/** UTC [from, to) bounds for a local day. */
export function dayWindow(offset: DayOffset, tz: string = DEFAULT_TZ, now = new Date()) {
  const key = dayKeyFor(offset, tz, now);
  const from = zonedMidnightUtc(key, tz);
  const [y, m, d] = key.split("-").map(Number);
  const nextKey = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0)).toISOString().slice(0, 10);
  const to = zonedMidnightUtc(nextKey, tz);
  return { key, from, to };
}

export function formatTime(utcIso: string, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat(AR_NUM, {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(utcIso));
}

export function formatDateLong(utcIso: string, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat(AR_NUM, {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(utcIso));
}

export function formatDateShort(utcIso: string, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat(AR_NUM, {
    timeZone: tz,
    day: "numeric",
    month: "long",
  }).format(new Date(utcIso));
}

/** "8 ديسمبر 2026" — for titles, where the weekday would make it too long. */
export function formatDateTitle(utcIso: string, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat(AR_NUM, {
    timeZone: tz,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(utcIso));
}

/** Arabic display name for a timezone id, falling back to the city segment. */
export function tzLabel(tz: string): string {
  const hit = TIMEZONES.find((t) => t.id === tz);
  if (hit) return hit.labelAr;
  return tz.split("/")[1]?.replace(/_/g, " ") ?? tz;
}

/** "اليوم" / "الأمس" / "الغد" for the day tabs. */
export function dayLabel(offset: DayOffset): string {
  return offset === -1 ? "مباريات الأمس" : offset === 0 ? "مباريات اليوم" : "مباريات الغد";
}

export function dayLabelShort(offset: DayOffset): string {
  return offset === -1 ? "الأمس" : offset === 0 ? "اليوم" : "الغد";
}

const STATUS_AR: Record<string, string> = {
  SCHEDULED: "لم تبدأ بعد",
  TIMED: "لم تبدأ بعد",
  LIVE: "جارية الآن",
  PAUSED: "استراحة",
  FINISHED: "انتهت",
  POSTPONED: "مؤجلة",
  SUSPENDED: "موقوفة",
  CANCELLED: "ملغاة",
};

export function statusLabel(status: string, minute: number | null): string {
  if (status === "LIVE" && minute != null) return `${minute}'`;
  if (status === "PAUSED" && minute != null) return `استراحة ${minute}'`;
  return STATUS_AR[status] ?? "غير معروف";
}

export function isLive(status: string): boolean {
  return status === "LIVE" || status === "PAUSED";
}

export function isPlayed(status: string): boolean {
  return status === "FINISHED";
}

/**
 * Arabic counting for match totals: Arabic changes the noun form with the
 * number (1 → مباراة واحدة, 2 → مباراتان, 3–10 → مباريات, 11+ → مباراة), and
 * "7 مباراة" reads as a mistake to a native speaker.
 */
export function matchCountAr(n: number): string {
  if (n === 1) return "مباراة واحدة";
  if (n === 2) return "مباراتان";
  if (n >= 3 && n <= 10) return `${n} مباريات`;
  return `${n} مباراة`;
}

/**
 * Cut a meta string on a word boundary, keeping at least 60% of the budget.
 * Used as the last resort by the two helpers below.
 */
function trimToWord(value: string, max: number): string {
  const slice = value.slice(0, max);
  const at = slice.lastIndexOf(" ");
  const kept = at > max * 0.6 ? slice.slice(0, at) : slice;
  return kept.replace(/[\s،,;:|\-—–]+$/u, "").trim();
}

/**
 * Title that fits a search result.
 *
 * Google shows about 600px of text, which is roughly 70 characters of Arabic.
 * A longer title is not penalised, but the tail is cut: the brand name goes
 * first, then the clause after the dash, then the last words.
 */
export function metaTitle(value: string, max: number = 70): string {
  const title = (value ?? "").replace(/\s+/g, " ").trim();
  if (title.length <= max) return title;

  const segments = title.split(" | ");
  if (segments.length > 1) {
    const withoutBrand = segments.slice(0, -1).join(" | ");
    if (withoutBrand.length <= max) return withoutBrand;
  }

  const head = title.split(" — ")[0];
  if (head.length <= max) return head;

  return trimToWord(head, max);
}

/**
 * First candidate that fits the search-result budget.
 *
 * Titles are written as a priority ladder — most valuable segment first — so a
 * length cut removes the brand or a modifier instead of the competition name.
 * Splitting a finished title on "—" and dropping the tail did exactly the wrong
 * thing: any fixture with long team names lost "الدوري الإنجليزي الممتاز" and
 * kept only "إبسويتش تاون ضد نيوكاسل يونايتد 0-3".
 */
export function pickTitle(candidates: (string | null | undefined)[], max: number = 70): string {
  const clean = candidates
    .map((c) => (c ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  for (const c of clean) if (c.length <= max) return c;
  return trimToWord(clean[0] ?? "", max);
}

/**
 * Description that fits a search result and a social card (about 160 chars).
 * Cuts at a sentence end when one is close enough, otherwise at a word, and
 * marks the cut with an ellipsis so it does not read as a broken sentence.
 */
export function metaDescription(value: string, max: number = 158): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;

  const slice = text.slice(0, max);
  const end = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("؟ "),
    slice.lastIndexOf("! "),
  );
  if (end >= max * 0.55) return slice.slice(0, end + 1).trim();

  return trimToWord(text, max) + "…";
}

/** ISO date (YYYY-MM-DD) used in URLs. */
export function isoDate(utcIso: string, tz: string = DEFAULT_TZ): string {
  return localDateKey(new Date(utcIso), tz);
}
