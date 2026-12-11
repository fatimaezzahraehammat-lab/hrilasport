/**
 * Data integrity gate.
 *
 * Run with:  npm run verify
 *
 * This is deliberately a failing build step, not a report. Every check below
 * maps to a bug class that has either happened or is one edit away:
 *
 *   - a fixture displayed with the wrong team name
 *   - the same match rendered twice
 *   - a match that kicked off hours ago shown as "not started"
 *   - two teams sharing one crest
 *   - a competition slug that changes between deploys (breaks every URL)
 *
 * It runs against the seed provider, which is the dataset the site actually
 * serves until a real API key is configured. Once a key exists, the same checks
 * apply to provider output because everything normalises into `Match`.
 */

import { COMPETITIONS, indexableCompetitions } from "../../shared/competitions";
import { seedMatchesForDate } from "../../shared/providers/seed";
import { parseKooraPage } from "../../shared/providers/koora";
import { encodeMatchSlug, sanitizeMatches, teamSlugOf } from "../../shared/fixtures";
import { arabicTeamName } from "../../shared/teams";
import {
  channelIdFromName,
  CHANNELS,
  DEFAULT_SANDBOX,
  FORBIDDEN_SANDBOX_TOKENS,
  channelsWithPlayableSource,
  getChannelById,
  selectRenderableSources,
} from "../../shared/channels";
import {
  isSafeImageUrl,
  isProxiableImage,
  crestSrc,
  registerCrest,
  resetLogoRegistry,
  logoRegistrySnapshot,
} from "../../shared/logos";
import { dayKeyFor } from "../../shared/format";
import { cachedJson } from "../../shared/cache";
import type { Match } from "../../shared/types";

type Level = "error" | "warn";
interface Finding {
  level: Level;
  check: string;
  message: string;
}

const findings: Finding[] = [];
const error = (check: string, message: string) => findings.push({ level: "error", check, message });
const warn = (check: string, message: string) => findings.push({ level: "warn", check, message });

// ── 1. Competition catalogue ────────────────────────────────────────────────

function checkCompetitions() {
  const slugOwner = new Map<string, string>();
  const providerKey = new Set<string>();

  for (const c of COMPETITIONS) {
    const pk = `${c.provider}:${c.providerKey}`;
    if (providerKey.has(pk)) error("competition", `duplicate provider key ${pk}`);
    providerKey.add(pk);

    if (!c.slug || !/^[a-z0-9-]+$/.test(c.slug)) {
      error("competition", `invalid slug "${c.slug}" for ${c.name}`);
    }
    if (!c.nameAr || /[A-Za-z]/.test(c.nameAr)) {
      error("competition", `missing Arabic name for ${c.name}`);
    }
    if (!Number.isInteger(c.tier) || c.tier < 1 || c.tier > 9) {
      error("competition", `tier out of range for ${c.slug}: ${c.tier}`);
    }

    // Aliases share a slug but must agree on tier, or ordering flips depending
    // on which provider answered.
    const prev = slugOwner.get(c.slug);
    if (prev !== undefined && prev !== String(c.tier)) {
      error("competition", `slug "${c.slug}" has conflicting tiers (${prev} vs ${c.tier})`);
    }
    slugOwner.set(c.slug, String(c.tier));
  }

  // Priority order must match the documented editorial order.
  const ordered = indexableCompetitions().map((c) => c.slug);
  const expectedHead = [
    "champions-league",
    "premier-league",
    "la-liga",
    "bundesliga",
    "serie-a",
    "ligue-1",
  ];
  if (ordered.slice(0, expectedHead.length).join(",") !== expectedHead.join(",")) {
    error(
      "competition",
      `priority order is wrong: expected ${expectedHead.join(" > ")}, got ${ordered.slice(0, 6).join(" > ")}`,
    );
  }
}

// ── 2. Fixture integrity, per day ───────────────────────────────────────────

/**
 * Pure diagnosis for a single fixture. Returning the problems instead of
 * pushing them directly lets the self-test at the bottom prove the rules fire.
 */
function diagnoseMatch(m: Match, now: Date): string[] {
  const problems: string[] = [];
  const label = `${m.home.nameAr} × ${m.away.nameAr}`;

  if (m.home.name.toLowerCase() === m.away.name.toLowerCase()) {
    problems.push(`${label}: same team on both sides`);
  }

  const kickoff = Date.parse(m.utcDate);
  if (Number.isNaN(kickoff)) {
    problems.push(`${label}: unparseable kickoff "${m.utcDate}"`);
    return problems;
  }
  const minutesSince = (now.getTime() - kickoff) / 60000;

  // A match that started long ago cannot be "not started". This is the exact
  // bug that displayed a 14:00 fixture as upcoming at 20:30.
  if ((m.status === "SCHEDULED" || m.status === "TIMED") && minutesSince > 5) {
    problems.push(
      `${label}: kicked off ${Math.round(minutesSince)} min ago but is ${m.status}`,
    );
  }

  if (m.status === "FINISHED" && minutesSince < 0) {
    problems.push(`${label}: FINISHED but kicks off in the future`);
  }

  if (m.status === "LIVE" && (m.minute == null || m.minute < 1 || m.minute > 90)) {
    problems.push(`${label}: LIVE with an invalid minute (${m.minute})`);
  }

  const hasScore = m.score.home != null || m.score.away != null;
  if (m.status === "FINISHED") {
    if (m.score.home == null || m.score.away == null) {
      problems.push(`${label}: FINISHED without a full scoreline`);
    }
    if (m.halfTime && (m.halfTime.home ?? 0) > (m.score.home ?? 0)) {
      problems.push(`${label}: half-time score exceeds the final score`);
    }
  } else if (hasScore) {
    problems.push(`${label}: is ${m.status} but already carries a score`);
  }

  return problems;
}

function checkDay(dateKey: string, now: Date) {
  const matches = seedMatchesForDate(dateKey, now);

  if (matches.length === 0) {
    error("fixtures", `${dateKey}: produced zero matches`);
    return;
  }

  const slugs = new Map<string, string>();

  for (const m of matches) {
    const label = `${m.home.nameAr} × ${m.away.nameAr}`;

    for (const problem of diagnoseMatch(m, now)) {
      error("fixtures", `${dateKey}: ${problem}`);
    }

    // Untranslated names mean the dictionary is missing an entry. Shown to the
    // user as Latin text inside an Arabic layout.
    for (const t of [m.home, m.away]) {
      if (!t.nameAr || t.nameAr === t.name) {
        warn("translations", `no Arabic name for "${t.name}" (${dateKey})`);
      }
    }

    // Slug must be unique per day, or two matches collapse onto one URL and
    // the second becomes unreachable.
    const slug = encodeMatchSlug(m);
    const prev = slugs.get(slug);
    if (prev) {
      error("slugs", `${dateKey}: slug collision "${slug}" (${prev} vs ${label})`);
    }
    slugs.set(slug, label);
  }
}

// ── 3. Logo registry behaviour ──────────────────────────────────────────────

function checkLogos() {
  resetLogoRegistry();

  // Validation
  const bad = [
    "http://example.com/logo.png",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "/relative/logo.png",
    "https://example.com/logo.txt",
  ];
  for (const u of bad) {
    if (isSafeImageUrl(u)) error("logos", `unsafe URL accepted: ${u}`);
  }

  const good = "https://crests.football-data.org/86.png";
  if (!isSafeImageUrl(good)) error("logos", `valid URL rejected: ${good}`);

  // A rejected URL must not erase an accepted one.
  registerCrest("Real Madrid", good, { source: "provider" });
  const afterBad = registerCrest("Real Madrid", "http://insecure/x.png", { source: "provider" });
  if (afterBad !== good) error("logos", "an invalid URL overwrote a valid crest");

  // Same image must not attach to a second team.
  const second = registerCrest("Barcelona", good, { source: "provider" });
  if (second !== null) error("logos", "the same crest URL was assigned to two different teams");

  // Two providers disagreeing must not flip between renders.
  const kept = registerCrest("Liverpool", "https://crests.football-data.org/64.png", {
    source: "provider",
  });
  const again = registerCrest("Liverpool", "https://media.api-sports.io/teams/40.png", {
    source: "provider",
  });
  if (kept !== again) error("logos", "crest changed on a second provider response");

  const snap = logoRegistrySnapshot();
  if (snap.conflicts.length === 0) {
    error("logos", "conflict was not recorded");
  }

  // Identity must be shared with the Arabic dictionary: the same team key
  // that produces an Arabic name must produce the same crest.
  const a = registerCrest("FC Barcelona", "https://crests.football-data.org/81.png", {
    source: "provider",
  });
  const b = registerCrest("Barcelona", "https://crests.football-data.org/81.png", {
    source: "provider",
  });
  if (a !== b) error("logos", '"FC Barcelona" and "Barcelona" resolved to different crests');

  resetLogoRegistry();
}

// ── 3b. Source parser (kooralive.la markup) ─────────────────────────────────

/**
 * The live site is HTML, so the parser is the highest-risk component: a markup
 * change can silently produce wrong fixtures. This runs it against a
 * representative sample with every block variant the source uses, and against
 * a malformed block, without touching the network.
 */
function checkKooraParser() {
  const block = (o: {
    cls: string;
    home: string;
    away: string;
    time: string | null;
    goals: [string, string];
    channel: string;
    comp: string;
    homeLogo: string;
    awayLogo: string;
    stat: string;
  }) => `
    <div class="AY_Match ${o.cls}">
      <div class="MT_Team TM1">
        <div class="TM_Logo"><img data-src="${o.homeLogo}" /></div>
        <div class="TM_Name">${o.home}</div>
      </div>
      <div class="MT_Data">
        ${o.time ? `<span class='MT_Time'>${o.time}</span>` : ""}
        <span class="MT_Result"><span class="RS-goals">${o.goals[0]}</span><span>-</span><span class="RS-goals">${o.goals[1]}</span></span>
        <div class='MT_Stat'>${o.stat}</div>
      </div>
      <div class="MT_Team TM2">
        <div class="TM_Logo"><img data-src="${o.awayLogo}" /></div>
        <div class="TM_Name">${o.away}</div>
      </div>
      <div class="MT_Info"><ul><span>${o.channel}</span><span>غير معروف</span><span>${o.comp}</span></ul></div>
    </div>`;

  const html = [
    block({
      cls: "live",
      home: "الغرافة",
      away: "النصر",
      time: "07:00 PM",
      goals: ["1", "0"],
      channel: "beIN SPORTS HD 4",
      comp: "دوري أبطال آسيا للنخبة",
      homeLogo: "https://kooralive.la/wp-content/uploads/2026/09/algharafa.png",
      awayLogo: "https://kooralive.la/wp-content/uploads/2026/07/alnassr.png",
      stat: "جارية الان",
    }),
    block({
      cls: "not-started",
      home: "برشلونة",
      away: "مانشستر سيتي",
      time: "11:00 PM",
      goals: ["0", "0"],
      channel: "beIN SPORTS HD 1",
      comp: "دوري أبطال أوروبا",
      homeLogo: "https://kooralive.la/wp-content/uploads/2026/07/barcelona.png",
      awayLogo: "https://kooralive.la/wp-content/uploads/2026/07/mancity.png",
      stat: "لم تبدأ بعد",
    }),
    block({
      cls: "finished",
      home: "البنك الاهلي",
      away: "الجونة",
      time: "03:00 PM",
      goals: ["2", "1"],
      channel: "أون سبورت",
      comp: "الدوري المصري",
      homeLogo: "https://kooralive.la/wp-content/uploads/2026/07/nbe.png",
      awayLogo: "https://kooralive.la/wp-content/uploads/2026/07/gouna.png",
      stat: "انتهت",
    }),
    // Malformed: two team names but no kickoff time. Must be dropped, not guessed.
    block({
      cls: "not-started",
      home: "روما",
      away: "نابولي",
      time: null,
      goals: ["0", "0"],
      channel: "beIN SPORTS HD 2",
      comp: "الدوري الإيطالي",
      homeLogo: "https://kooralive.la/wp-content/uploads/2026/07/roma.png",
      awayLogo: "https://kooralive.la/wp-content/uploads/2026/07/napoli.png",
      stat: "لم تبدأ بعد",
    }),
  ].join("\n");

  const dateKey = "2026-12-08";
  const result = parseKooraPage(html, dateKey);

  if (result.blocksSeen !== 4) error("koora", `expected 4 blocks, saw ${result.blocksSeen}`);
  if (result.matches.length !== 3) {
    error("koora", `expected 3 valid fixtures, parsed ${result.matches.length}`);
  }
  if (result.dropped.length !== 1) {
    error("koora", `a malformed block was not dropped (dropped ${result.dropped.length})`);
  }

  const [live, upcoming, finished] = result.matches;

  if (live?.status !== "LIVE") error("koora", `live block mapped to ${live?.status}`);
  if (upcoming?.status !== "SCHEDULED") error("koora", `upcoming block mapped to ${upcoming?.status}`);
  if (finished?.status !== "FINISHED") error("koora", `finished block mapped to ${finished?.status}`);

  // A score before kickoff is the classic "invented result" bug.
  if (upcoming && (upcoming.score.home != null || upcoming.score.away != null)) {
    error("koora", "an upcoming fixture carried a score");
  }
  if (live && (live.score.home !== 1 || live.score.away !== 0)) {
    error("koora", `live score is ${live.score.home}-${live.score.away}, expected 1-0`);
  }
  if (finished && (finished.score.home !== 2 || finished.score.away !== 1)) {
    error("koora", `finished score is ${finished.score.home}-${finished.score.away}, expected 2-1`);
  }

  // 19:00 Riyadh == 16:00 UTC.
  if (live && live.utcDate !== "2026-12-08T16:00:00.000Z") {
    error("koora", `kickoff conversion is wrong: ${live.utcDate} (expected 2026-12-08T16:00:00.000Z)`);
  }

  // Competition names must map to the shared slugs, not a fallback hash.
  const slugs = result.matches.map((m) => m.competition.slug);
  for (const [want, got] of [
    ["afc-champions-league-elite", slugs[0]],
    ["champions-league", slugs[1]],
    ["egyptian-premier-league", slugs[2]],
  ] as const) {
    if (got !== want) error("koora", `competition slug is "${got}", expected "${want}"`);
  }

  // Broadcaster names resolve to real channel ids.
  for (const [want, got] of [
    ["bein-hd-4", live?.channelId],
    ["bein-hd-1", upcoming?.channelId],
    ["on-sport", finished?.channelId],
  ] as const) {
    if (got !== want) error("koora", `channel id is "${got}", expected "${want}"`);
  }

  // Every crest must be a real, proxyable image — never a guessed path.
  for (const m of result.matches) {
    for (const t of [m.home, m.away]) {
      if (!t.crest) error("koora", `no crest registered for ${t.nameAr}`);
      else if (!isProxiableImage(t.crest)) {
        error("koora", `crest for ${t.nameAr} is not a proxyable image: ${t.crest}`);
      }
    }
  }

  // Rendering must never emit the third-party host directly.
  const proxied = crestSrc(live?.home.crest ?? null);
  if (!proxied || !proxied.startsWith("/crest/?src=")) {
    error("koora", `crestSrc did not rewrite to the local proxy: ${proxied}`);
  }

  // Unknown / unlisted broadcasters must not be guessed onto a real channel.
  if (channelIdFromName("غير معروف") !== null) error("koora", '"غير معروف" mapped to a channel');
  if (channelIdFromName("beIN SPORTS MAX 1") !== null) {
    error("koora", "beIN MAX was mapped onto an HD channel");
  }
  if (channelIdFromName("Bein Sports HD2") !== "bein-hd-2") {
    error("koora", "a variant beIN spelling did not resolve to bein-hd-2");
  }

  // Markers present but nothing parseable must throw, not return "no matches".
  let threw = false;
  try {
    parseKooraPage('<div class="AY_Match live"><div class="TM_Name">x</div></div>', dateKey);
  } catch {
    threw = true;
  }
  if (!threw) error("koora", "a page with markers but no valid blocks did not throw");

  resetLogoRegistry();
}

// ── 4. Arabic dictionary coverage ───────────────────────────────────────────

function checkDictionary() {
  const probe = [
    "Real Madrid", "Barcelona", "Manchester United", "Manchester City", "Liverpool",
    "Arsenal", "Chelsea", "Tottenham", "Bayern Munich", "Borussia Dortmund",
    "Juventus", "Inter", "AC Milan", "Napoli", "Paris Saint-Germain", "Marseille",
    "Al Hilal", "Al Nassr", "Al Ittihad", "Al Ahli", "Al Ahly", "Zamalek",
    "Raja Casablanca", "Wydad Casablanca", "Esperance", "Al Sadd", "Al Ain",
  ];
  for (const name of probe) {
    const { translated } = arabicTeamName(name);
    if (!translated) error("translations", `core team has no Arabic name: "${name}"`);
  }
}

// ── 4. Self-test: prove the rules actually fire ─────────────────────────────

function stubMatch(opts: {
  home: string;
  away: string;
  /** Positive = kicked off this many minutes ago. */
  minutesAgo: number;
  status: Match["status"];
  score?: { home: number | null; away: number | null };
}): Match {
  return {
    id: "stub:1",
    competition: {
      id: "fdo:PL",
      name: "Premier League",
      nameAr: "الدوري الإنجليزي الممتاز",
      slug: "premier-league",
      emblem: null,
      areaAr: "إنجلترا",
    },
    utcDate: new Date(Date.now() - opts.minutesAgo * 60000).toISOString(),
    status: opts.status,
    minute: opts.status === "LIVE" ? 30 : null,
    matchday: null,
    venue: null,
    home: { id: "1", name: opts.home, nameAr: opts.home, crest: null },
    away: { id: "2", name: opts.away, nameAr: opts.away, crest: null },
    score: opts.score ?? { home: null, away: null },
    halfTime: null,
    channelId: null,
  };
}

function selfTest() {
  const now = new Date();

  // Must fail: same team twice.
  const same = diagnoseMatch(
    stubMatch({ home: "Barcelona", away: "Barcelona", minutesAgo: -60, status: "SCHEDULED" }),
    now,
  );
  if (same.length === 0) error("selftest", "a fixture with the same team twice was not flagged");

  // Must fail: this is the regression test for the bug that showed a 14:00
  // fixture as "لم تبدأ بعد" at 20:30.
  const stale = diagnoseMatch(
    stubMatch({ home: "Chelsea", away: "Tottenham", minutesAgo: 200, status: "SCHEDULED" }),
    now,
  );
  if (stale.length === 0) {
    error("selftest", "a match that kicked off 200 minutes ago was not flagged as SCHEDULED");
  }

  // Must fail: finished match with no score.
  const noScore = diagnoseMatch(
    stubMatch({ home: "Inter", away: "Milan", minutesAgo: 200, status: "FINISHED" }),
    now,
  );
  if (noScore.length === 0) error("selftest", "a FINISHED match without a score was not flagged");

  // Must pass: a healthy upcoming fixture.
  const healthy = diagnoseMatch(
    stubMatch({ home: "Liverpool", away: "Arsenal", minutesAgo: -90, status: "SCHEDULED" }),
    now,
  );
  if (healthy.length > 0) {
    error("selftest", `a valid upcoming fixture was flagged: ${healthy.join("; ")}`);
  }
}

// ── Cache resilience ────────────────────────────────────────────────────────

/**
 * The promise this guards: "the source failed" must never become "the site has
 * no matches". A successful result is kept in a last-known-good slot that does
 * not expire, and a later failure serves it, flagged stale.
 *
 * `ttl: 0` makes every read a miss without needing to fake the clock.
 */
async function checkCacheResilience() {
  const key = "selftest:resilience";

  const first = await cachedJson<number[]>(key, { ttl: 0 }, async () => [1, 2, 3]);
  if (first.stale) error("cache", "the first successful read was already marked stale");

  const afterFailure = await cachedJson<number[]>(key, { ttl: 0 }, async () => {
    throw new Error("simulated source outage");
  });
  if (!afterFailure.stale) {
    error("cache", "a failed refresh did not fall back to the last-known-good value");
  }
  if (JSON.stringify(afterFailure.value) !== "[1,2,3]") {
    error("cache", `the fallback value was corrupted: ${JSON.stringify(afterFailure.value)}`);
  }

  // An empty result must never become the fallback: one bad scrape would then
  // pin "no matches" for a week, which is its own kind of data corruption.
  const emptyKey = "selftest:empty";
  await cachedJson<number[]>(emptyKey, { ttl: 0 }, async () => []);
  let threw = false;
  try {
    await cachedJson<number[]>(emptyKey, { ttl: 0 }, async () => {
      throw new Error("simulated outage after an empty result");
    });
  } catch {
    threw = true;
  }
  if (!threw) {
    error("cache", "an empty result was cached as last-known-good and served during an outage");
  }
}

// ── Player policy ───────────────────────────────────────────────────────────

/**
 * The iframe sandbox is a hard product requirement (it is what stops
 * third-party ad pop-ups). Guard it here so a careless edit to embeds.json or
 * the registry cannot silently widen it: every renderable source, on every
 * channel, must carry exactly the three policy tokens and an https URL.
 */
function checkPlayerPolicy() {
  if (channelsWithPlayableSource().length === 0) {
    error("player", "no channel has an authorized player source; every watch page would be a dead end");
  }
  for (const c of CHANNELS) {
    const channel = getChannelById(c.id);
    if (!channel) {
      error("player", `channel ${c.id} vanished from the registry lookup`);
      continue;
    }
    for (const s of selectRenderableSources(channel)) {
      if (!s.embedUrl.startsWith("https://")) {
        error("player", `${c.id}: non-https embed URL "${s.embedUrl}"`);
      }
      if (s.sandbox !== DEFAULT_SANDBOX) {
        error("player", `${c.id}: sandbox is "${s.sandbox}", expected exactly "${DEFAULT_SANDBOX}"`);
      }
      for (const tok of FORBIDDEN_SANDBOX_TOKENS) {
        if ((s.sandbox ?? "").split(/\s+/).includes(tok)) {
          error("player", `${c.id}: forbidden sandbox token "${tok}" present`);
        }
      }
    }
  }
}

// ── Fixture sanitisation ────────────────────────────────────────────────────

/**
 * Corrupt provider output must be dropped before it is cached or rendered:
 * duplicates, a team playing itself, impossible dates, negative scores.
 */
function checkSanitize() {
  const good = stubMatch({ home: "Alpha", away: "Beta", minutesAgo: -60, status: "SCHEDULED" });
  good.id = "stub:good";
  const dup = { ...good };
  const sameTeam = stubMatch({ home: "Gamma", away: "Gamma", minutesAgo: -60, status: "SCHEDULED" });
  sameTeam.id = "stub:same-team";
  const badDate = stubMatch({ home: "Delta", away: "Epsilon", minutesAgo: -60, status: "SCHEDULED" });
  badDate.id = "stub:bad-date";
  badDate.utcDate = "not-a-date";
  const badScore = stubMatch({
    home: "Zeta",
    away: "Eta",
    minutesAgo: 120,
    status: "FINISHED",
    score: { home: -3, away: 2 },
  });
  badScore.id = "stub:bad-score";

  const out = sanitizeMatches([good, dup, sameTeam, badDate, badScore]);
  if (out.length !== 2) {
    error("sanitize", `expected 2 valid fixtures, got ${out.length}: ${out.map((m) => m.id).join(", ")}`);
  }
  const cleaned = out.find((m) => m.id === "stub:bad-score");
  if (cleaned && cleaned.score.home !== null) {
    error("sanitize", `negative score was not normalised to null (got ${cleaned.score.home})`);
  }
  if (sanitizeMatches(null as unknown as Match[]).length !== 0) {
    error("sanitize", "non-array input did not sanitise to an empty list");
  }
}

// ── Run ─────────────────────────────────────────────────────────────────────

/**
 * URL identity rules.
 *
 * These are the failures that produce a 200 sitemap entry pointing at a 404, or
 * two different teams sharing one page. They come from the names themselves,
 * not from the fixtures, so they are checked directly.
 */
function checkSlugRules() {
  const names = [
    "إسبانيا تحت 17",
    "السنغال تحت 17",
    "ريال مدريد",
    "Real Madrid",
    "17",
  ];
  const slugOf = new Map<string, string>();
  for (const n of names) {
    const s = teamSlugOf(n);
    if (!s) {
      error("slugs", `team name "${n}" produced an empty slug`);
      continue;
    }
    if (/^\d+$/.test(s) && !/^\d+$/.test(n.trim())) {
      error("slugs", `team name "${n}" collapsed to the bare number "${s}"`);
    }
    const clash = slugOf.get(s);
    if (clash && clash !== n) {
      error("slugs", `"${n}" and "${clash}" share the slug "${s}"`);
    }
    slugOf.set(s, n);
  }
}

const now = new Date();
checkCompetitions();
for (const offset of [-1, 0, 1]) {
  checkDay(dayKeyFor(offset as -1 | 0 | 1), now);
}
checkSlugRules();
checkLogos();
checkKooraParser();
checkDictionary();
selfTest();
checkPlayerPolicy();
checkSanitize();
// Awaited: findings from the async cache checks must land before the summary
// below decides the exit code. Unawaited, a real cache failure could be
// reported as success.
await checkCacheResilience();

const errors = findings.filter((f) => f.level === "error");
const warnings = findings.filter((f) => f.level === "warn");

for (const f of findings) {
  const tag = f.level === "error" ? "FAIL" : "warn";
  console.log(`  ${tag}  [${f.check}] ${f.message}`);
}

console.log(
  `\n${errors.length} error(s), ${warnings.length} warning(s) across ${COMPETITIONS.length} competitions.`,
);

if (errors.length > 0) {
  process.exitCode = 1;
}
