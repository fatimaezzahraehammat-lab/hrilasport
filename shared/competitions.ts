import type { Competition, Match } from "./types";

/**
 * Competition catalogue.
 *
 * `id` is namespaced by provider so the two providers can coexist:
 *   fdo:PL   -> football-data.org code PL
 *   apf:307  -> API-Football league id 307
 *
 * `slug` is the public URL segment and must stay stable — it is what the
 * sitemap and internal links emit.
 *
 * `tier` drives homepage ordering. Lower is more prominent. The order below is
 * the editorial priority used across the site: European elite first, then other
 * continental competitions, then Arabic leagues, then everything else.
 */
interface CompetitionDef extends Competition {
  provider: "fdo" | "apf";
  providerKey: string;
  /** 1 = most prominent. Drives list ordering everywhere. */
  tier: number;
}

export const COMPETITIONS: CompetitionDef[] = [
  // ── Tier 1-6: the European elite, in the order readers expect ────────────
  { id: "fdo:CL", provider: "fdo", providerKey: "CL", name: "UEFA Champions League", nameAr: "دوري أبطال أوروبا", slug: "champions-league", emblem: null, areaAr: "أوروبا", tier: 1 },
  { id: "fdo:PL", provider: "fdo", providerKey: "PL", name: "Premier League", nameAr: "الدوري الإنجليزي الممتاز", slug: "premier-league", emblem: null, areaAr: "إنجلترا", tier: 2 },
  { id: "fdo:PD", provider: "fdo", providerKey: "PD", name: "LaLiga", nameAr: "الدوري الإسباني", slug: "la-liga", emblem: null, areaAr: "إسبانيا", tier: 3 },
  { id: "fdo:BL1", provider: "fdo", providerKey: "BL1", name: "Bundesliga", nameAr: "الدوري الألماني", slug: "bundesliga", emblem: null, areaAr: "ألمانيا", tier: 4 },
  { id: "fdo:SA", provider: "fdo", providerKey: "SA", name: "Serie A", nameAr: "الدوري الإيطالي", slug: "serie-a", emblem: null, areaAr: "إيطاليا", tier: 5 },
  { id: "fdo:FL1", provider: "fdo", providerKey: "FL1", name: "Ligue 1", nameAr: "الدوري الفرنسي", slug: "ligue-1", emblem: null, areaAr: "فرنسا", tier: 6 },

  // ── Tier 7: other major continental / international competitions ─────────
  { id: "fdo:EL", provider: "fdo", providerKey: "EL", name: "UEFA Europa League", nameAr: "الدوري الأوروبي", slug: "europa-league", emblem: null, areaAr: "أوروبا", tier: 7 },
  { id: "apf:12", provider: "apf", providerKey: "12", name: "CAF Champions League", nameAr: "دوري أبطال أفريقيا", slug: "caf-champions-league", emblem: null, areaAr: "أفريقيا", tier: 7 },
  { id: "fdo:WC", provider: "fdo", providerKey: "WC", name: "FIFA World Cup", nameAr: "كأس العالم", slug: "world-cup", emblem: null, areaAr: "العالم", tier: 7 },
  { id: "fdo:EC", provider: "fdo", providerKey: "EC", name: "UEFA Euro", nameAr: "كأس أمم أوروبا", slug: "euro", emblem: null, areaAr: "أوروبا", tier: 7 },
  { id: "apf:13", provider: "apf", providerKey: "13", name: "CAF Confederation Cup", nameAr: "كأس الكونفدرالية الأفريقية", slug: "caf-confederation-cup", emblem: null, areaAr: "أفريقيا", tier: 7 },

  // ── Tier 8: Arabic leagues — the core audience ───────────────────────────
  { id: "apf:307", provider: "apf", providerKey: "307", name: "Saudi Pro League", nameAr: "الدوري السعودي للمحترفين", slug: "saudi-pro-league", emblem: null, areaAr: "السعودية", tier: 8 },
  { id: "apf:233", provider: "apf", providerKey: "233", name: "Egyptian Premier League", nameAr: "الدوري المصري الممتاز", slug: "egyptian-premier-league", emblem: null, areaAr: "مصر", tier: 8 },
  { id: "apf:200", provider: "apf", providerKey: "200", name: "Moroccan Botola", nameAr: "الدوري المغربي", slug: "botola", emblem: null, areaAr: "المغرب", tier: 8 },
  { id: "apf:201", provider: "apf", providerKey: "201", name: "Algerian Ligue 1", nameAr: "الدوري الجزائري", slug: "algerian-ligue-1", emblem: null, areaAr: "الجزائر", tier: 8 },
  { id: "apf:202", provider: "apf", providerKey: "202", name: "Tunisian Ligue 1", nameAr: "الدوري التونسي", slug: "tunisian-ligue-1", emblem: null, areaAr: "تونس", tier: 8 },
  { id: "apf:305", provider: "apf", providerKey: "305", name: "Qatar Stars League", nameAr: "دوري نجوم قطر", slug: "qatar-stars-league", emblem: null, areaAr: "قطر", tier: 8 },
  { id: "apf:301", provider: "apf", providerKey: "301", name: "UAE Pro League", nameAr: "دوري أدنوك الإماراتي", slug: "uae-pro-league", emblem: null, areaAr: "الإمارات", tier: 8 },

  // ── Tier 9: remaining leagues we still cover ─────────────────────────────
  { id: "fdo:DED", provider: "fdo", providerKey: "DED", name: "Eredivisie", nameAr: "الدوري الهولندي", slug: "eredivisie", emblem: null, areaAr: "هولندا", tier: 9 },
  { id: "fdo:PPL", provider: "fdo", providerKey: "PPL", name: "Primeira Liga", nameAr: "الدوري البرتغالي", slug: "primeira-liga", emblem: null, areaAr: "البرتغال", tier: 9 },
  { id: "fdo:ELC", provider: "fdo", providerKey: "ELC", name: "Championship", nameAr: "دوري البطولة الإنجليزية", slug: "championship", emblem: null, areaAr: "إنجلترا", tier: 9 },
  { id: "fdo:BSA", provider: "fdo", providerKey: "BSA", name: "Brasileirão", nameAr: "الدوري البرازيلي", slug: "brasileirao", emblem: null, areaAr: "البرازيل", tier: 9 },

  // ── Provider aliases (same public slug, different provider id) ───────────
  { id: "apf:2", provider: "apf", providerKey: "2", name: "UEFA Champions League", nameAr: "دوري أبطال أوروبا", slug: "champions-league", emblem: null, areaAr: "أوروبا", tier: 1 },
  { id: "apf:3", provider: "apf", providerKey: "3", name: "UEFA Europa League", nameAr: "الدوري الأوروبي", slug: "europa-league", emblem: null, areaAr: "أوروبا", tier: 7 },
  { id: "apf:1", provider: "apf", providerKey: "1", name: "FIFA World Cup", nameAr: "كأس العالم", slug: "world-cup", emblem: null, areaAr: "العالم", tier: 7 },
];

const DEFAULT_TIER = 9;

/** Tier for a public slug. Unknown competitions sort last, never first. */
export function competitionTier(slug: string): number {
  const hit = COMPETITIONS.find((c) => c.slug === slug);
  if (hit) return hit.tier;
  const ar = AR_COMPETITIONS.find((c) => c.slug === slug);
  return ar?.tier ?? DEFAULT_TIER;
}

/**
 * Clubs with an outsized following in the Arabic-speaking market.
 *
 * This is an editorial list, not a measured popularity score. It only breaks
 * ties *within* a competition, so it can never push a small league above the
 * Champions League.
 */
const HYPE_CLUBS = new Set([
  "real madrid",
  "barcelona",
  "manchester united",
  "liverpool",
  "manchester city",
  "arsenal",
  "al hilal",
  "al nassr",
  "al ittihad",
  "al ahli",
  "al ahly",
  "zamalek",
  "raja casablanca",
  "wydad casablanca",
  "esperance",
]);

/** 1 when a fixture features a high-interest club, otherwise 0. */
export function matchHype(m: Match): number {
  const home = m.home.name.toLowerCase();
  const away = m.away.name.toLowerCase();
  return HYPE_CLUBS.has(home) || HYPE_CLUBS.has(away) ? 1 : 0;
}

/**
 * Canonical ordering for any match list:
 *   1. competition tier (Champions League before Championship)
 *   2. live before not-live, so the homepage opens on what is happening now
 *   3. high-interest clubs before the rest
 *   4. kickoff time
 */
export function compareMatches(a: Match, b: Match): number {
  const ta = competitionTier(a.competition.slug);
  const tb = competitionTier(b.competition.slug);
  if (ta !== tb) return ta - tb;

  const liveA = a.status === "LIVE" || a.status === "PAUSED" ? 0 : 1;
  const liveB = b.status === "LIVE" || b.status === "PAUSED" ? 0 : 1;
  if (liveA !== liveB) return liveA - liveB;

  const ha = matchHype(a);
  const hb = matchHype(b);
  if (ha !== hb) return hb - ha;

  return a.utcDate.localeCompare(b.utcDate);
}

export function competitionBySlug(slug: string): Competition | undefined {
  const matches = COMPETITIONS.filter((c) => c.slug === slug);
  if (matches.length > 0) {
    const preferred = matches.find((c) => c.provider === preferredProvider());
    return preferred ?? matches[0];
  }
  // Competitions that only ever arrive from the Arabic-named source are not in
  // the provider catalogue, but they still need a page.
  const ar = AR_COMPETITIONS.find((c) => c.slug === slug);
  if (ar) return arToCompetition(ar);
  return undefined;
}

export function competitionById(id: string): CompetitionDef | undefined {
  return COMPETITIONS.find((c) => c.id === id);
}

/** Public shape for an Arabic-source competition. */
function arToCompetition(c: ArabicCompetitionDef): Competition {
  return {
    id: `ar:${c.slug}`,
    name: c.name ?? c.nameAr,
    nameAr: c.nameAr,
    slug: c.slug,
    emblem: null,
    areaAr: c.areaAr,
  };
}

/**
 * Slugs that should appear as browsable competition pages, in tier order.
 *
 * The provider catalogue and the Arabic source catalogue are merged. Without
 * this the site would show an AFC Champions League fixture on the homepage and
 * then 404 when a reader clicked its competition name.
 */
export function indexableCompetitions(): Competition[] {
  const merged: { competition: Competition; tier: number }[] = [
    ...COMPETITIONS.map((c) => ({ competition: c as Competition, tier: c.tier })),
    ...AR_COMPETITIONS.map((c) => ({ competition: arToCompetition(c), tier: c.tier })),
  ].sort((a, b) => a.tier - b.tier);

  const seen = new Set<string>();
  const out: Competition[] = [];
  for (const { competition } of merged) {
    if (seen.has(competition.slug)) continue;
    seen.add(competition.slug);
    out.push(competition);
  }
  return out;
}

function preferredProvider(): "fdo" | "apf" {
  const v = (globalThis as any).__PREFERRED_PROVIDER__;
  return v === "apf" ? "apf" : "fdo";
}

/**
 * Arabic competition names as they appear on the source site.
 *
 * The source publishes competitions in Arabic already, so no translation is
 * needed — only a stable slug, a region and a tier. Matching is done on the
 * Arabic name because that is the only identifier the HTML gives us.
 */
interface ArabicCompetitionDef {
  nameAr: string;
  /** Latin name shown as a subtitle. Falls back to the Arabic name. */
  name?: string;
  slug: string;
  areaAr: string;
  tier: number;
  /** Alternate spellings the source has used. */
  aliases?: string[];
}

const AR_COMPETITIONS: ArabicCompetitionDef[] = [
  { nameAr: "دوري أبطال أوروبا", slug: "champions-league", areaAr: "أوروبا", tier: 1, aliases: ["دوري أبطال اوروبا"] },
  { nameAr: "الدوري الإنجليزي الممتاز", slug: "premier-league", areaAr: "إنجلترا", tier: 2, aliases: ["الدوري الإنجليزي", "البريميرليج"] },
  { nameAr: "الدوري الإسباني", slug: "la-liga", areaAr: "إسبانيا", tier: 3, aliases: ["الليجا", "الدوري الاسباني"] },
  { nameAr: "الدوري الألماني", slug: "bundesliga", areaAr: "ألمانيا", tier: 4, aliases: ["البوندسليجا"] },
  { nameAr: "الدوري الإيطالي", slug: "serie-a", areaAr: "إيطاليا", tier: 5, aliases: ["الكالتشيو", "الدوري الايطالي"] },
  { nameAr: "الدوري الفرنسي", slug: "ligue-1", areaAr: "فرنسا", tier: 6, aliases: ["الليج 1"] },

  { nameAr: "الدوري الأوروبي", slug: "europa-league", areaAr: "أوروبا", tier: 7 },
  { nameAr: "دوري المؤتمر الأوروبي", slug: "conference-league", name: "UEFA Conference League", areaAr: "أوروبا", tier: 7 },
  { nameAr: "دوري أبطال آسيا للنخبة", slug: "afc-champions-league-elite", name: "AFC Champions League Elite", areaAr: "آسيا", tier: 7, aliases: ["دوري أبطال آسيا"] },
  { nameAr: "دوري أبطال أفريقيا", slug: "caf-champions-league", areaAr: "أفريقيا", tier: 7 },
  { nameAr: "كأس الكونفدرالية الأفريقية", slug: "caf-confederation-cup", areaAr: "أفريقيا", tier: 7, aliases: ["كأس الكونفدرالية"] },
  { nameAr: "كأس العالم", slug: "world-cup", areaAr: "العالم", tier: 7 },
  { nameAr: "كأس أمم أوروبا", slug: "euro", areaAr: "أوروبا", tier: 7, aliases: ["يورو"] },

  { nameAr: "الدوري السعودي للمحترفين", slug: "saudi-pro-league", areaAr: "السعودية", tier: 8, aliases: ["دوري روشن السعودي", "الدوري السعودي"] },
  { nameAr: "الدوري المصري", slug: "egyptian-premier-league", areaAr: "مصر", tier: 8, aliases: ["الدوري المصري الممتاز"] },
  { nameAr: "الدوري المغربي", slug: "botola", areaAr: "المغرب", tier: 8, aliases: ["البطولة المغربية"] },
  { nameAr: "الدوري الجزائري", slug: "algerian-ligue-1", areaAr: "الجزائر", tier: 8 },
  { nameAr: "الدوري التونسي", slug: "tunisian-ligue-1", areaAr: "تونس", tier: 8 },
  { nameAr: "دوري نجوم قطر", slug: "qatar-stars-league", areaAr: "قطر", tier: 8, aliases: ["الدوري القطري"] },
  { nameAr: "دوري أدنوك الإماراتي", slug: "uae-pro-league", areaAr: "الإمارات", tier: 8, aliases: ["الدوري الإماراتي"] },
  { nameAr: "دوري أبطال الخليج", slug: "gulf-champions-league", name: "GCC Champions League", areaAr: "الخليج", tier: 8 },
  { nameAr: "دوري أبطال آسيا 2", slug: "afc-champions-league-two", name: "AFC Champions League Two", areaAr: "آسيا", tier: 8 },
  { nameAr: "دوري يلو السعودي", slug: "saudi-first-division", name: "Saudi First Division", areaAr: "السعودية", tier: 8 },

  { nameAr: "الدوري التركي", slug: "turkish-super-lig", name: "Süper Lig", areaAr: "تركيا", tier: 9 },
  { nameAr: "الدوري الهولندي", slug: "eredivisie", areaAr: "هولندا", tier: 9 },
  { nameAr: "الدوري البرتغالي", slug: "primeira-liga", areaAr: "البرتغال", tier: 9 },
  { nameAr: "الدوري الأمريكي", slug: "mls", name: "Major League Soccer", areaAr: "الولايات المتحدة", tier: 9 },
  { nameAr: "الدوري الألماني الدرجة الثانية", slug: "bundesliga-2", name: "2. Bundesliga", areaAr: "ألمانيا", tier: 9 },
  { nameAr: "دوري البطولة الإنجليزية", slug: "championship", areaAr: "إنجلترا", tier: 9 },
  { nameAr: "كأس العالم تحت 17", name: "FIFA U-17 World Cup", slug: "world-cup-u17", areaAr: "العالم", tier: 7 },
];

/** Normalise an Arabic competition name for comparison. */
function normAr(s: string): string {
  return s
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

const AR_INDEX = new Map<string, ArabicCompetitionDef>();
for (const c of AR_COMPETITIONS) {
  AR_INDEX.set(normAr(c.nameAr), c);
  for (const a of c.aliases ?? []) AR_INDEX.set(normAr(a), c);
}

/**
 * Resolve a competition by its Arabic name.
 *
 * Unknown names are NOT guessed into a known slug. They get their own
 * deterministic slug derived from the name, so two different competitions can
 * never be merged into one — the failure mode that produces a wrong league
 * label under a correct fixture.
 */
export function competitionByArabicName(nameAr: string): {
  competition: Competition;
  tier: number;
} {
  const key = normAr(nameAr);
  const hit = AR_INDEX.get(key);
  if (hit) {
    return {
      competition: {
        id: `ar:${hit.slug}`,
        name: hit.slug,
        nameAr: hit.nameAr,
        slug: hit.slug,
        emblem: null,
        areaAr: hit.areaAr,
      },
      tier: hit.tier,
    };
  }
  // Deterministic fallback slug from the Arabic name.
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const slug = `comp-${(h >>> 0).toString(36)}`;
  return {
    competition: {
      id: `ar:${slug}`,
      name: nameAr,
      nameAr,
      slug,
      emblem: null,
      areaAr: "أخرى",
    },
    tier: 9,
  };
}

/** Tier for an Arabic-named competition slug, if we know it. */
export function tierForArabicSlug(slug: string): number | undefined {
  const hit = AR_COMPETITIONS.find((c) => c.slug === slug);
  return hit?.tier;
}

export function toPublicCompetition(c: CompetitionDef): Competition {
  return {
    id: c.id,
    name: c.name,
    nameAr: c.nameAr,
    slug: c.slug,
    emblem: c.emblem,
    areaAr: c.areaAr,
  };
}
