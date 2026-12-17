# SEO reality and plan — HrilaSport

Written 11 December 2026. This file replaces a set of earlier "intelligence"
documents that contained invented search volumes, invented SERP positions, and
plans (PBNs, mass programmatic pages) that would get the domain deindexed. None
of that is repeated here. Everything below is either measured or stated as an
assumption.

---

## 0. Status update — 17 December 2026

Main site now runs on the custom domain **`iptvn.site`** (Cloudflare zone
active since 13 Dec); the watch site stays on the free
**`hrilasport-watch.pages.dev`**. Both are still the same Astro SSR apps.

Measured on 17 Dec 2026 against production:

| Check | Result |
| --- | --- |
| Main sitemap | 187 URLs, all `https://iptvn.site` |
| Watch sitemap | 36 URLs, all playable channels + matches with an authorized source |
| Crawl of all 223 sitemap URLs | 223/223 HTTP 200; 1 `<h1>` each; self canonical; 0 accidental `noindex`; 0 duplicate titles/descriptions; 0 malformed JSON-LD; 0 pages under 120 words (avg 336) |
| Titles / descriptions | All within 70 / 158 characters |
| IndexNow | 187 main + 36 watch URLs submitted 17 Dec (api.indexnow.org + bing.com/indexnow → 200); key files serve 200 |
| Host consolidation | `http://` → 301 HTTPS, `www.iptvn.site` → 301 `https://iptvn.site/`, HSTS 180 days + `nosniff` enabled at the zone; TLS minimum 1.2 |
| Analytics | Cloudflare Web Analytics beacon active on both origins; RUM events received for `iptvn.site` |

Changes shipped 17 Dec (`22f12ad` + follow-up):

- Homepage has a **"شاهد الآن — بث مباشر"** block linking every fixture that
  resolves to an authorized watch player (same gate as the watch pages) —
  10 links on 17 Dec, including the Real Madrid match. Before this the
  homepage had zero links to watch pages.
- Homepage carries a visible FAQ + matching `FAQPage` JSON-LD built from the
  day's real counts, and links to `/results/` and `/how-to-watch/`.
- Competition pages link channels in their published fixtures that have a
  playable watch channel page; watch channel pages link back to the main
  channels hub and homepage.
- Removed untested "auto-updates without reloading" wording; pages state
  that live data refreshes from the source on reload.
- `www.iptvn.site` added to the Pages project + proxied CNAME, 301 to apex.

**Indexing reality (measured 17 Dec):** Bing's `site:iptvn.site` returned
zero results; edge logs 13–17 Dec show no Googlebot or Bingbot requests to
the zone (only ClaudeBot, GPTBot, facebookexternalhit and scanners); RUM has
zero human pageviews today. The domain is 4 days old with no backlinks and
`PUBLIC_GSC_VERIFICATION` / `PUBLIC_BING_VERIFICATION` are still unset.
Ranking cannot be forced from code alone: the next owner step is verifying
the domain in Google Search Console and Bing Webmaster Tools (owner's
accounts, ~5 min each) and submitting both sitemaps, plus real shares/links
(Facebook/X/Instagram sessions are still logged out).

---

## 1. Where the site actually stands

Measured on `hrilasport.pages.dev` / `hrilasport-watch.pages.dev`, 13 Dec 2026:

| Thing | State |
| --- | --- |
| Indexable pages (main) | 270 URLs in the sitemap: day hubs, 35 competitions, 113 teams, 56 match pages, 56 h2h pairs, `/results/`, `/how-to-watch/`, static pages (varies daily) |
| Indexable pages (watch) | 49 URLs: 12 playable channel pages, the hubs, and the matches with an authorized source |
| Rendering | SSR on Cloudflare Workers, so fixtures are live, not baked at build |
| Titles / descriptions | Unique per page (0 duplicate titles across both origins, 0 over 70 / 158 chars), Arabic, date and team specific |
| Thin pages | 0 on the main site below 120 words; weakest family average is 202 (h2h), team pages average 219, match 277 |
| Canonical | Every page, absolute `pages.dev` URL, self-referencing |
| Structured data | Organization, WebSite + SearchAction, CollectionPage/ItemList, SportsEvent, BroadcastService, BreadcrumbList, SportsTeam, FAQPage — all valid JSON |
| Orphan pages | 0; every sitemap URL is reachable from `/` in at most 3 clicks |
| Sitemaps | Both origins, bounded to the 3-day source window; main carries per-entry `lastmod`, watch omits it (see §3) |
| IndexNow | Pinged on every deploy (Bing, Yandex, Seznam, Naver); key file serves 200 |
| robots.txt | Allows crawl, disallows `/search/`, `/404/`, `/crest` |
| TTFB (edge, warm) | 84–131 ms measured from a remote client |
| Core Web Vitals | Earlier Lighthouse run: 1.0 on all audited pages; not re-run since the December changes |
| Analytics | **None configured** (beacon ready, waiting on a token) |
| Search Console | **Not verified** (meta tag ready, waiting on a token) |
| Custom domain | **None — both sites are on `pages.dev`** |

The honest summary: the technical foundation is solid and better than most
competitors, but the site is on a shared `pages.dev` subdomain, has no
measurement, and has little content depth beyond one week of fixtures. Those
three things decide whether it ranks, not the markup.

---

## 2. What is missing (ordered by impact)

1. **A real domain.** This is the single biggest blocker. `pages.dev` is a
   shared hostname: it inherits no topical authority, some SEO tooling and
   spam filters treat it with suspicion, and you cannot build a brand or earn
   links to it. Everything else in this document is second-order to this.
2. **Search Console + Bing Webmaster.** Without them there is no index status,
   no query data, no way to know whether any of this works. It takes ten
   minutes to set up and it is free.
3. **Content depth over time.** Team pages are now 219 words on average (they
   were 73) and h2h 202, but all of it is drawn from a three-day window.
   Competitors that hold the top spots have seasons of pages and articles. That
   is a calendar problem, not a sprint problem.
4. **Unique per-match social image as PNG.** A per-fixture SVG card ships; a
   raster card needs a bundled rasteriser and an Arabic font on the Worker.
5. **Editorial pages.** `/how-to-watch/` exists; league guides exist only for
   the Saudi league and stay `noindex` while the source publishes no Saudi
   fixtures. More guides are possible but each one must be data-backed.
6. **Internal linking depth.** Match → team → competition → day is there, and
   the crawl graph is clean (0 orphans, depth ≤ 3), but there is no multi-week
   archive because the source only publishes three days.
7. **Durable content.** Most value is time-decayed: a match URL is useful for a
   few hours. Team, competition and h2h URLs are the accumulating part.

---

## 3. What was just fixed (this commit)

- **Readable Arabic URLs.** Team pages were `/teams/t-16gom7r/`; they are now
  `/teams/ريال-مدريد/`. Match URLs now carry both team names instead of a hash.
  Old hashed URLs 301 to the new ones.
- **Sitemap completeness.** It advertised only today's 8 fixtures. It now lists
  every fixture in the published window plus every h2h pair (previously zero
  h2h URLs were submitted).
- **Thin watch pages are `noindex`.** A third of watch pages have no player;
  submitting those as results was diluting quality signals. They are no longer
  indexed or listed in the watch sitemap.
- **Arryadia is wired.** Its SNRT EasyBroadcast embed (owner-supplied,
  verified 200 with no framing restrictions) joined the 11 beIN sources, so
  12 channels are playable. ON Sport and Starzplay still have no verified
  endpoint; their pages keep the honest unavailable state.
- **Accumulating hubs.** `/results/` (yesterday + today, grouped by
  competition) and `/how-to-watch/` give crawlers and visitors pages that do
  not expire with a single fixture, and every competition/team/match page now
  links onward to day hubs, other competitions, and recent opponents.
- **Verification + analytics hooks.** `PUBLIC_GSC_VERIFICATION`,
  `PUBLIC_BING_VERIFICATION` and `PUBLIC_CF_ANALYTICS_TOKEN` render their tags
  only when set in the Pages environment — no placeholder can ship.
- **Crawl waste removed.** `/crest?src=…` is disallowed for crawlers.
- **Match pages answer questions.** Each match page now carries an FAQ built
  only from values it actually has (kickoff, venue, channel, result), with
  `FAQPage` markup that matches the visible text. No answer is invented: the
  channel question disappears when no broadcaster was published, and the
  result question only appears once a score exists.
- **`lastmod` is honest.** The sitemap used to stamp every URL with the current
  time on every request, which teaches Google to ignore the field. Each entry
  now carries the date its content actually changed (the fixture date for a
  match page, the newest fixture for a competition or team).
- **Wrong-day tables are rejected.** The source intermittently answers
  `/matches-tomorrow/` with the today page, which made the site publish today's
  fixtures as tomorrow's under URLs that died a day later (23 of 164 sitemap
  URLs answered 404 at one point). A day that repeats today's fixtures is now
  refused and reported as "not published yet", and the cache keys were
  versioned so the wrong tables already stored could never be served again.
- **No internal strings on screen.** A failed day used to print the raw library
  error ("retry backing off") in an Arabic banner. The reason now goes to the
  Worker log and the page shows a calm Arabic message.

### 13 December — content depth pass (measured before and after)

An audit of every sitemap URL found the weakness was not markup but depth, and
it was concentrated in two families. Both were fixed by publishing facts the
source already had, never by generating filler:

| Family | Before | After | What was added |
| --- | --- | --- | --- |
| Team pages (113) | 73 words avg, 112 thin | 219 avg, 0 thin | facts card, full fixture table with channel/venue/score, FAQ with markup |
| h2h pages (56) | 138 avg, 4 thin | 202 avg, 0 thin | form comparison table, head-to-head record, FAQ with markup |
| Watch channel pages (12) | 78–112 words | 246–415 words | 3-day fixture list, intro, sibling channels, FAQ with markup |

Other fixes in the same pass:

- **Titles stopped losing the competition.** A 70-char cut removed everything
  after the dash, so long team pairings published "إبسويتش تاون ضد نيوكاسل
  يونايتد 0-3" — no competition, no brand. Titles are now a priority ladder
  (`pickTitle`): brand goes first, competition survives.
- **18 duplicate title pairs removed.** Match and matchup pages converged on the
  same fallback title; the matchup page now owns the record angle.
- **Dead watch pages stopped being offered.** Four channel pages had no source
  but sat in the sitemap and were indexable; they are now `noindex, follow` and
  excluded, the channels hub shows them as unavailable instead of linking them,
  and the watch homepage renders unplayable fixtures as information rows.
- **Both origins link to each other in both directions**, so the traffic that
  arrives from stream queries has a path to the pages that can rank for fixture
  queries.
- **Watch sitemap no longer stamps `now` on every URL**; `lastmod` is omitted
  there rather than faked.
- **Static pages and day pages got breadcrumbs**, so every family now carries a
  trail.


---

## 4. The honest answer about "rank in one week"

What is realistic in 7 days:

- the site is crawled and indexed (1–4 days for a new pages.dev origin, often
  faster with IndexNow and a submitted sitemap);
- long-tail fixture queries — "الأهلي ضد الزمالك اليوم", "موعد مباراة X" —
  start producing impressions, because competition there is thin and the page
  is the freshest result;
- you learn, from real query data, which pages deserve investment.

What is not realistic in 7 days:

- ranking top-3 for `مباريات اليوم`, `بث مباشر`, `كورة لايف`, or any
  broadcaster query. Those SERPs are held by domains with years of links and
  millions of visits. A new `pages.dev` subdomain does not displace them in
  seven days, and any plan that claims it would is selling you something.

A defensible goal for week one: **indexed + first impressions**, not
"dominating".

---

## 5. Seven-day sprint

### Day 1 — measurement and indexing (owner action, ~30 min)

1. Buy the domain for the main site and attach it to the `hrilasport` Pages
   project (Custom domains → add → follow the DNS step). Keep
   `hrilasport-watch.pages.dev` free, as agreed.
2. Set `PUBLIC_SITE_URL` (the new domain) and `PUBLIC_WATCH_URL` on **both**
   Pages projects, then redeploy.
3. Google Search Console → add the new property → verify with the HTML tag →
   paste the token into `PUBLIC_GSC_VERIFICATION` → redeploy → submit
   `sitemap.xml`.
4. Bing Webmaster Tools → import from Search Console (one click) → confirm the
   `IndexNow` submissions are arriving.
5. Cloudflare dashboard → Web Analytics → enable → copy the token into
   `PUBLIC_CF_ANALYTICS_TOKEN` → redeploy.

Do not skip step 1. Without it the rest of the sprint is wasted.

### Day 2 — crawl sanity

- Confirm in Search Console that both `sitemap.xml` files are "Success" and
  that the URL count matches the sitemap.
- Check "Page indexing" after 24 h. Fix anything reported as *Crawled –
  currently not indexed* that has content worth indexing.
- Re-run Lighthouse on `/`, a match page, a team page and a competition page.
  Anything below 0.9 on mobile is a bug to fix that day, not later.

### Day 3 — depth on the pages that already exist

Add, server-rendered, to every match page (no new data source needed):

- a short "كيف تشاهد" paragraph naming the channel and the kickoff in the
  user's timezone;
- the two teams' last results within the window (already fetched for h2h);
- an FAQ block (`FAQPage` schema) answering "متى المباراة؟", "على أي قناة؟",
  "ما النتيجة؟".

This turns a table row into a page that can answer a query.

Status: FAQ shipped. The teams' recent results are now listed too, but
inside a 2-day published window they can only appear when a team plays
twice in two days (daily-rhythm youth tournaments); measured 2026-12-13,
0 of 56 match pages had such a fixture, so the block is dormant rather
than empty-by-error.

### Day 4 — per-match social image

Generate an OG card per fixture (team names + kickoff + score) at
`/og/[match].png`, cache it at the edge, reference it in the page head. This is
the highest-leverage CTR change for a niche that spreads through chat apps.

Status: shipped as SVG. `/og/[slug]` renders a 1200×630 card per fixture
(competition, teams, score when played, kickoff) and match pages emit it
as a *second* og:image after the static raster default. WhatsApp and
Facebook rasterise only JPG/PNG, so they keep the branded default;
platforms that rasterise SVG (Discord, Telegram, browsers) get the
fixture's own card. A numbered PNG per fixture would need a bundled
rasteriser plus an Arabic font on the Worker.

### Day 5 — internal linking and hubs

- Add "أمس / اليوم / غداً" blocks plus competition and team links on every
  page.
- Create a `/results/` hub listing the last three days of finished matches
  (they exist already; they are just not linked as a set).

### Day 6 — one genuinely useful article

Write one long, honest page — e.g. "القنوات الناقلة للدوري السعودي 2026: الدليل
الكامل". It targets the query people search *before* a fixture and it is the
kind of page that can rank without freshness. One per week, not twenty at once.

Status: shipped as a data-driven guide at `/guides/saudi-pro-league/`. It
lists only channels the source actually published for Saudi fixtures in
the current window (grouped by channel, every fixture linked), asserts
no rights beyond the schedule, and is `noindex` + absent from the sitemap
while the window holds no Saudi fixtures (checked 2026-12-13: none in
Dec 12–14). It activates itself when the source publishes a round.

### Day 7 — review the data, not the vibes

Read Search Console: impressions, queries, average position, and which pages
were crawled but not indexed. Cut or merge anything thin. Decide the next
week's content from that report.

---

## 6. After week one (the part that actually compounds)

- **Custom domain + brand**: logotype, consistent NAP, a real About page, a
  contact that answers.
- **Team pages with history**: a season table per competition, top scorers,
  form strings. This requires a second data source; it is the next real
  engineering task.
- **Links that are earned, not bought**: local football communities, Reddit
  (r/arabsoccer), Telegram channels that link to schedules. No PBNs, no link
  farms — those are exactly what gets a domain like this deindexed.
- **Archive**: a bounded results archive (last 30 days) so pages accumulate
  rather than expire, with canonical handling so it never becomes thin content.

---

## 7. Risks that cap this plan (stated plainly)

1. **Hosting on a shared subdomain.** Until a real domain exists, ceiling is
   low regardless of content quality.
2. **The watch site's nature.** Google actively demotes and deindexes sites
   that rebroadcast pay-TV feeds without rights. The sandbox protects visitors
   from ad pop-ups; it does not protect the domain from a manual action. If
   ranking durability matters, the player pages need licensed or
   rights-holder-embeddable sources. This is a business decision, not a
   technical one.
3. **Third-party data dependency.** The fixture source can change markup or
   block the scraper at any time. `shared/cache.ts` now degrades gracefully,
   but it cannot invent data that was never fetched.
4. **Arabic SEO is not a trick.** There is no keyword-stuffing shortcut:
   volume in the earlier documents was fabricated and has been deleted.

---

## 8. How to verify claims in this file

```bash
# page inventory
curl -s https://hrilasport.pages.dev/sitemap.xml | grep -c "<loc>"

# indexability of one page
curl -s https://hrilasport.pages.dev/match/<slug>/ | grep -o '<meta name="robots"[^>]*>'

# structured data presence
curl -s https://hrilasport.pages.dev/ | grep -o 'application/ld+json' | wc -l

# regression gate (data, slugs, sandbox policy, cache resilience)
cd main-site && npm run verify
```

If a number in this document and a number from those commands disagree, the
command is right.
