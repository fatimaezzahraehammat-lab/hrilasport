/**
 * API-Football league catalogue with Arabic names.
 *
 * The provider returns Latin league names. Rendering "Liga Nusantara" inside an
 * Arabic page is not acceptable, so a league is only shown when we can name it
 * in Arabic. Anything not in this list is dropped rather than displayed in
 * English — a missing match is a smaller problem than a page that looks
 * half-translated.
 *
 * `tier` matches the editorial priority used site-wide:
 *   1-6  European elite
 *   7    other major continental / international
 *   8    Arabic leagues
 *   9    everything else we still cover
 *
 * `id` is the API-Football league id and is the stable key — league *names*
 * change between seasons ("UEFA Champions League" vs "Champions League"), ids
 * do not.
 */

export interface LeagueDef {
  id: number;
  /** Provider name, kept for debugging and for the slug source of truth. */
  name: string;
  nameAr: string;
  slug: string;
  areaAr: string;
  tier: number;
}

export const APF_LEAGUES: LeagueDef[] = [
  // ── European elite ───────────────────────────────────────────────────────
  { id: 2, name: "UEFA Champions League", nameAr: "دوري أبطال أوروبا", slug: "champions-league", areaAr: "أوروبا", tier: 1 },
  { id: 39, name: "Premier League", nameAr: "الدوري الإنجليزي الممتاز", slug: "premier-league", areaAr: "إنجلترا", tier: 2 },
  { id: 140, name: "La Liga", nameAr: "الدوري الإسباني", slug: "la-liga", areaAr: "إسبانيا", tier: 3 },
  { id: 78, name: "Bundesliga", nameAr: "الدوري الألماني", slug: "bundesliga", areaAr: "ألمانيا", tier: 4 },
  { id: 135, name: "Serie A", nameAr: "الدوري الإيطالي", slug: "serie-a", areaAr: "إيطاليا", tier: 5 },
  { id: 61, name: "Ligue 1", nameAr: "الدوري الفرنسي", slug: "ligue-1", areaAr: "فرنسا", tier: 6 },

  // ── Other major continental / international ──────────────────────────────
  { id: 3, name: "UEFA Europa League", nameAr: "الدوري الأوروبي", slug: "europa-league", areaAr: "أوروبا", tier: 7 },
  { id: 848, name: "UEFA Conference League", nameAr: "دوري المؤتمر الأوروبي", slug: "conference-league", areaAr: "أوروبا", tier: 7 },
  { id: 12, name: "CAF Champions League", nameAr: "دوري أبطال أفريقيا", slug: "caf-champions-league", areaAr: "أفريقيا", tier: 7 },
  { id: 13, name: "CAF Confederation Cup", nameAr: "كأس الكونفدرالية الأفريقية", slug: "caf-confederation-cup", areaAr: "أفريقيا", tier: 7 },
  { id: 17, name: "AFC Champions League Elite", nameAr: "دوري أبطال آسيا للنخبة", slug: "afc-champions-league-elite", areaAr: "آسيا", tier: 7 },
  { id: 1, name: "World Cup", nameAr: "كأس العالم", slug: "world-cup", areaAr: "العالم", tier: 7 },
  { id: 4, name: "Euro Championship", nameAr: "كأس أمم أوروبا", slug: "euro", areaAr: "أوروبا", tier: 7 },

  // ── Arabic leagues ───────────────────────────────────────────────────────
  { id: 307, name: "Saudi Pro League", nameAr: "الدوري السعودي للمحترفين", slug: "saudi-pro-league", areaAr: "السعودية", tier: 8 },
  { id: 233, name: "Egyptian Premier League", nameAr: "الدوري المصري الممتاز", slug: "egyptian-premier-league", areaAr: "مصر", tier: 8 },
  { id: 200, name: "Botola Pro", nameAr: "الدوري المغربي", slug: "botola", areaAr: "المغرب", tier: 8 },
  { id: 201, name: "Ligue 1 Algeria", nameAr: "الدوري الجزائري", slug: "algerian-ligue-1", areaAr: "الجزائر", tier: 8 },
  { id: 202, name: "Ligue 1 Tunisia", nameAr: "الدوري التونسي", slug: "tunisian-ligue-1", areaAr: "تونس", tier: 8 },
  { id: 305, name: "Qatar Stars League", nameAr: "دوري نجوم قطر", slug: "qatar-stars-league", areaAr: "قطر", tier: 8 },
  { id: 301, name: "UAE Pro League", nameAr: "دوري أدنوك الإماراتي", slug: "uae-pro-league", areaAr: "الإمارات", tier: 8 },
  { id: 308, name: "Saudi Division 1", nameAr: "دوري يلو السعودي", slug: "saudi-first-division", areaAr: "السعودية", tier: 8 },
  { id: 390, name: "Lebanese Premier League", nameAr: "الدوري اللبناني", slug: "lebanese-premier-league", areaAr: "لبنان", tier: 8 },
  { id: 425, name: "Syrian Premier League", nameAr: "الدوري السوري", slug: "syrian-premier-league", areaAr: "سوريا", tier: 8 },
  { id: 1162, name: "AGCFF Gulf Champions League", nameAr: "دوري أبطال الخليج", slug: "gulf-champions-league", areaAr: "الخليج", tier: 8 },
  { id: 18, name: "AFC Champions League Two", nameAr: "دوري أبطال آسيا 2", slug: "afc-champions-league-two", areaAr: "آسيا", tier: 8 },
  { id: 828, name: "Ligue 2 Tunisia", nameAr: "الرابطة التونسية المحترفة الثانية", slug: "tunisian-ligue-2", areaAr: "تونس", tier: 8 },

  // ── Remaining coverage ───────────────────────────────────────────────────
  { id: 88, name: "Eredivisie", nameAr: "الدوري الهولندي", slug: "eredivisie", areaAr: "هولندا", tier: 9 },
  { id: 94, name: "Primeira Liga", nameAr: "الدوري البرتغالي", slug: "primeira-liga", areaAr: "البرتغال", tier: 9 },
  { id: 40, name: "Championship", nameAr: "دوري البطولة الإنجليزية", slug: "championship", areaAr: "إنجلترا", tier: 9 },
  { id: 71, name: "Brasileirao", nameAr: "الدوري البرازيلي", slug: "brasileirao", areaAr: "البرازيل", tier: 9 },
  { id: 136, name: "Serie B", nameAr: "دوري الدرجة الثانية الإيطالي", slug: "serie-b-italy", areaAr: "إيطاليا", tier: 9 },
  { id: 89, name: "Eerste Divisie", nameAr: "الدوري الهولندي الدرجة الثانية", slug: "eerste-divisie", areaAr: "هولندا", tier: 9 },
  { id: 95, name: "Segunda Liga", nameAr: "الدوري البرتغالي الدرجة الثانية", slug: "liga-portugal-2", areaAr: "البرتغال", tier: 9 },
  { id: 219, name: "2. Liga", nameAr: "الدوري النمساوي الدرجة الثانية", slug: "austrian-bundesliga-2", areaAr: "النمسا", tier: 9 },
  { id: 284, name: "Liga II", nameAr: "الدوري الروماني الدرجة الثانية", slug: "liga-2-romania", areaAr: "رومانيا", tier: 9 },
  { id: 318, name: "1. Division", nameAr: "الدوري القبرصي", slug: "cyprus-first-division", areaAr: "قبرص", tier: 9 },
  { id: 43, name: "National League", nameAr: "الدوري الوطني الإنجليزي", slug: "english-national-league", areaAr: "إنجلترا", tier: 9 },
  { id: 46, name: "EFL Trophy", nameAr: "كأس دوري كرة القدم الإنجليزية", slug: "efl-trophy", areaAr: "إنجلترا", tier: 9 },
  { id: 408, name: "Premiership", nameAr: "الدوري الأيرلندي الشمالي", slug: "northern-ireland-premiership", areaAr: "أيرلندا الشمالية", tier: 9 },
  { id: 288, name: "Premier Soccer League", nameAr: "الدوري الجنوب أفريقي", slug: "south-africa-psl", areaAr: "جنوب أفريقيا", tier: 9 },
  { id: 399, name: "NPFL", nameAr: "الدوري النيجيري", slug: "nigeria-npfl", areaAr: "نيجيريا", tier: 9 },
  { id: 397, name: "Girabola", nameAr: "الدوري الأنغولي", slug: "angola-girabola", areaAr: "أنغولا", tier: 9 },
  { id: 424, name: "Ligue 1", nameAr: "الدوري الكونغولي", slug: "dr-congo-ligue-1", areaAr: "الكونغو", tier: 9 },
  { id: 291, name: "Azadegan League", nameAr: "دوري آزادغان الإيراني", slug: "azadegan-league", areaAr: "إيران", tier: 9 },
  { id: 324, name: "I-League", nameAr: "الدوري الهندي", slug: "india-i-league", areaAr: "الهند", tier: 9 },
  { id: 343, name: "First League", nameAr: "الدوري الأرمني الدرجة الأولى", slug: "armenian-first-league", areaAr: "أرمينيا", tier: 9 },
  { id: 327, name: "Erovnuli Liga", nameAr: "الدوري الجورجي", slug: "erovnuli-liga", areaAr: "جورجيا", tier: 9 },
  { id: 326, name: "Erovnuli Liga 2", nameAr: "الدوري الجورجي الدرجة الثانية", slug: "erovnuli-liga-2", areaAr: "جورجيا", tier: 9 },
  { id: 336, name: "Druha Liga", nameAr: "الدوري الأوكراني الدرجة الثانية", slug: "ukraine-second-league", areaAr: "أوكرانيا", tier: 9 },
  { id: 418, name: "Birinci Dasta", nameAr: "الدوري الأذربيجاني الدرجة الثانية", slug: "azerbaijan-first-division", areaAr: "أذربيجان", tier: 9 },
  { id: 355, name: "First League", nameAr: "الدوري المونتينيغري", slug: "montenegro-first-league", areaAr: "الجبل الأسود", tier: 9 },
  { id: 898, name: "League Cup", nameAr: "كأس الدوري التايلاندي", slug: "thai-league-cup", areaAr: "تايلاند", tier: 9 },
  { id: 891, name: "Coppa Italia Serie C", nameAr: "كأس إيطاليا الدرجة الثالثة", slug: "coppa-italia-serie-c", areaAr: "إيطاليا", tier: 9 },
];

const BY_ID = new Map(APF_LEAGUES.map((l) => [l.id, l]));

export function leagueById(id: number | string | null | undefined): LeagueDef | undefined {
  const n = Number(id);
  if (!Number.isFinite(n)) return undefined;
  return BY_ID.get(n);
}

/** True when we can present this league properly in Arabic. */
export function isKnownLeague(id: number | string | null | undefined): boolean {
  return leagueById(id) !== undefined;
}
