/**
 * Arabic team-name dictionary.
 *
 * Providers only return Latin names, so Arabic labels come from here. This is
 * a curated dictionary, not machine translation — club names are proper nouns
 * and transliteration must be consistent or internal linking breaks.
 *
 * Keys are normalised (lowercase, punctuation and common affixes stripped) by
 * `normaliseTeamKey`. Add entries freely; unknown teams fall back to the
 * provider name and are flagged so the UI can render them without a broken
 * layout.
 */

const AR: Record<string, string> = {
  // England
  "arsenal": "أرسنال",
  "aston villa": "أستون فيلا",
  "bournemouth": "بورنموث",
  "brentford": "برينتفورد",
  "brighton": "برايتون",
  "chelsea": "تشيلسي",
  "crystal palace": "كريستال بالاس",
  "everton": "إيفرتون",
  "fulham": "فولهام",
  "ipswich": "إبسويتش تاون",
  "leicester": "ليستر سيتي",
  "liverpool": "ليفربول",
  "manchester city": "مانشستر سيتي",
  "manchester united": "مانشستر يونايتد",
  "newcastle": "نيوكاسل يونايتد",
  "nottingham forest": "نوتنغهام فورست",
  "southampton": "ساوثهامبتون",
  "tottenham": "توتنهام هوتسبير",
  "west ham": "وست هام يونايتد",
  "wolves": "وولفرهامبتون",
  "leeds": "ليدز يونايتد",
  "burnley": "بيرنلي",
  "sunderland": "سندرلاند",
  "sheffield united": "شيفيلد يونايتد",

  // Spain
  "real madrid": "ريال مدريد",
  "barcelona": "برشلونة",
  "atletico madrid": "أتلتيكو مدريد",
  "sevilla": "إشبيلية",
  "real betis": "ريال بيتيس",
  "valencia": "فالنسيا",
  "villarreal": "فياريال",
  "real sociedad": "ريال سوسيداد",
  "athletic bilbao": "أتلتيك بيلباو",
  "celta vigo": "سيلتا فيغو",
  "girona": "جيرونا",
  "osasuna": "أوساسونا",
  "mallorca": "مايوركا",
  "getafe": "خيتافي",
  "rayo vallecano": "رايو فاييكانو",
  "alaves": "ألافيس",
  "las palmas": "لاس بالماس",
  "espanyol": "إسبانيول",
  "elche": "إلتشي",
  "levante": "ليفانتي",

  // Italy
  "juventus": "يوفنتوس",
  "inter": "إنتر ميلان",
  "ac milan": "ميلان",
  "napoli": "نابولي",
  "roma": "روما",
  "lazio": "لاتسيو",
  "atalanta": "أتالانتا",
  "fiorentina": "فيورنتينا",
  "bologna": "بولونيا",
  "torino": "تورينو",
  "udinese": "أودينيزي",
  "genoa": "جنوى",
  "cagliari": "كالياري",
  "como": "كومو",
  "verona": "هيلاس فيرونا",
  "lecce": "ليتشي",
  "parma": "بارما",
  "empoli": "إمبولي",
  "sassuolo": "ساسولو",
  "pisa": "بيزا",
  "cremonese": "كريمونيزي",

  // Germany
  "bayern munich": "بايرن ميونخ",
  "borussia dortmund": "بوروسيا دورتموند",
  "rb leipzig": "لايبزيغ",
  "bayer leverkusen": "باير ليفركوزن",
  "eintracht frankfurt": "آينتراخت فرانكفورت",
  "vfb stuttgart": "شتوتغارت",
  "borussia monchengladbach": "بوروسيا مونشنغلادباخ",
  "wolfsburg": "فولفسبورغ",
  "freiburg": "فرايبورغ",
  "union berlin": "يونيون برلين",
  "mainz": "ماينز",
  "werder bremen": "فيردر بريمن",
  "hoffenheim": "هوفنهايم",
  "augsburg": "أوغسبورغ",

  // France
  "paris saint-germain": "باريس سان جيرمان",
  "psg": "باريس سان جيرمان",
  "marseille": "مارسيليا",
  "monaco": "موناكو",
  "lyon": "ليون",
  "lille": "ليل",
  "nice": "نيس",
  "lens": "لانس",
  "rennes": "رين",
  "strasbourg": "ستراسبورغ",
  "nantes": "نانت",
  "toulouse": "تولوز",
  "reims": "ريمس",
  "montpellier": "مونبلييه",
  "bordeaux": "بوردو",

  // Portugal / Netherlands
  "benfica": "بنفيكا",
  "porto": "بورتو",
  "sporting cp": "سبورتنغ لشبونة",
  "braga": "براغا",
  "ajax": "أياكس",
  "psv": "آيندهوفن",
  "feyenoord": "فينورد",
  "az alkmaar": "ألكمار",
  "twente": "تفينتي",

  // Saudi Arabia
  "al hilal": "الهلال",
  "al nassr": "النصر",
  "al ittihad": "الاتحاد",
  "al ahli": "الأهلي",
  "al shabab": "الشباب",
  "al ettifaq": "الاتفاق",
  "al taawoun": "التعاون",
  "al fateh": "الفتح",
  "al khaleej": "الخليج",
  "al riyadh": "الرياض",
  "al fayha": "الفيحاء",
  "damac": "ضمك",
  "al okhdood": "الأخدود",
  "al qadsiah": "القادسية",
  "al kholood": "الخلود",
  "neom": "نيوم",

  // Egypt
  "al ahly": "الأهلي",
  "zamalek": "الزمالك",
  "pyramids": "بيراميدز",
  "ismaily": "الإسماعيلي",
  "masry": "المصري",
  "ceramica cleopatra": "سيراميكا كليوباترا",
  "future": "فيوتشر",
  "enzo": "إنبي",
  "smouha": "سموحة",
  "talaea el gaish": "طلائع الجيش",
  "wadi degla": "وادي دجلة",
  "el gouna": "الجونة",
  "national bank of egypt": "البنك الأهلي المصري",
  "bank al ahly": "البنك الأهلي المصري",
  "modern sport": "مودرن سبورت",
  "petrojet": "بتروجت",
  "ittihad alexandria": "الاتحاد السكندري",
  "al masry": "المصري",
  "pharco": "فاركو",
  "zed": "زد",

  // Morocco / Algeria / Tunisia / Qatar / UAE
  "raja casablanca": "الرجاء البيضاوي",
  "wydad casablanca": "الوداد البيضاوي",
  "as far": "الجيش الملكي",
  "moghreb tetouan": "المغرب التطواني",
  "cr belouizdad": "شباب بلوزداد",
  "js kabylie": "شبيبة القبائل",
  "mc alger": "مولودية الجزائر",
  "esperance": "الترجي",
  "club africain": "النادي الأفريقي",
  "cs sfaxien": "النادي الصفاقسي",
  "al sadd": "السد",
  "al duhail": "الدحيل",
  "al rayyan": "الريان",
  "al ain": "العين",
  "al wasl": "الوصل",
  "shabab al ahli": "شباب الأهلي",
  "al jazira": "الجزيرة",
  "sharjah": "الشارقة",

  // Europe / other
  "celtic": "سلتيك",
  "rangers": "رينجرز",
  "galatasaray": "غلطة سراي",
  "fenerbahce": "فنربخشة",
  "besiktas": "بشكتاش",
  "trabzonspor": "طرابزون سبور",
  "olympiacos": "أولمبياكوس",
  "panathinaikos": "باناثينايكوس",

  "shakhtar donetsk": "شاختار دونيتسك",
  "dynamo kyiv": "دينامو كييف",
  "red star belgrade": "النجم الأحمر",
  "salzburg": "سالزبورغ",
  "young boys": "يونغ بويز",
  "copenhagen": "كوبنهاغن",
  "club brugge": "كلوب بروج",
  "anderlecht": "أندرلخت",
  "slavia prague": "سلافيا براغ",
  "viktoria plzen": "فيكتوريا بلزن",
  "ferencvaros": "فرينتسفاروش",
  "sparta prague": "سبارتا براغ",
  "sturm graz": "شتورم غراتس",
  "bodo/glimt": "بودو غليمت",
  "malmo": "مالمو",
  "midtjylland": "ميتيولاند",

  "psv eindhoven": "آيندهوفن",
  "sporting lisbon": "سبورتنغ لشبونة",
  "benfica lisbon": "بنفيكا",

  // Brazil / Argentina / MLS
  "flamengo": "فلامينغو",
  "palmeiras": "بالميراس",
  "corinthians": "كورينثيانز",
  "sao paulo": "ساو باولو",
  "fluminense": "فلومينينسي",
  "gremio": "غريميو",
  "internacional": "إنترناسيونال",
  "botafogo": "بوتافوغو",
  "river plate": "ريفر بليت",
  "boca juniors": "بوكا جونيورز",
  "inter miami": "إنتر ميامي",
  "la galaxy": "لوس أنجلوس غالاكسي",
  "lafc": "لوس أنجلوس",
  "seattle sounders": "سياتل ساوندرز",
  "atlanta united": "أتلانتا يونايتد",
};

/** Normalise a provider team name into a dictionary key. */
export function normaliseTeamKey(raw: string): string {
  let s = raw.toLowerCase().trim();
  // Strip common club affixes that vary between providers.
  s = s.replace(/\b(fc|cf|sc|ac|afc|cd|ud|sv|vfb|as|ssc|ss|rc|rcd|ca|club|de|futbol|football)\b\.?/g, " ");
  s = s.replace(/[.,'’\-]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

export interface ResolvedTeamName {
  ar: string;
  /** True when we had a curated translation. */
  translated: boolean;
}

export function arabicTeamName(raw: string): ResolvedTeamName {
  const key = normaliseTeamKey(raw);
  if (AR[key]) return { ar: AR[key], translated: true };
  // Try the raw lowercase form too (handles "Al-Hilal" -> "al hilal").
  const rawKey = raw.toLowerCase().trim();
  if (AR[rawKey]) return { ar: AR[rawKey], translated: true };
  // Prefix match: "Manchester City FC" already normalised, but catch
  // "Paris Saint-Germain FC" style leftovers.
  for (const [k, v] of Object.entries(AR)) {
    if (key.startsWith(k + " ") || key === k) return { ar: v, translated: true };
  }
  return { ar: raw, translated: false };
}

/** URL-safe slug for a team page, derived from the Latin name. */
export function teamSlug(raw: string): string {
  return normaliseTeamKey(raw).replace(/\s+/g, "-");
}

export const TEAM_DICTIONARY_SIZE = Object.keys(AR).length;
