# Deploying HrilaSport

Two independent Astro applications, one repository, two Cloudflare Pages
projects. Every push to `main` publishes both.

| App | Directory | Live URL | Pages project |
| --- | --- | --- | --- |
| Main site (fixtures, scores, competitions, teams) | `main-site/` | https://hrilasport.pages.dev | `hrilasport` |
| Watch site (stream player) | `watch-site/` | https://hrilasport-watch.pages.dev | `hrilasport-watch` |

Both build with the Cloudflare adapter in `output: "server"` mode, so Pages
runs the SSR entry point (`dist/_worker.js`) and renders match pages on demand.

---

## 1. How a publish works today

`.github/workflows/deploy.yml` runs on every push to `main`:

1. `npm ci` in `main-site`
2. `npm run build:only` (Astro build only — the data-integrity gate is
   deliberately excluded, because it scrapes the live source and a source
   outage must not block a publish)
3. `npm ci` + `npm run build` in `watch-site`
4. `wrangler pages deploy dist` for each project

It needs two repository secrets:

| Secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → *Edit Cloudflare Workers* template, plus **Cloudflare Pages: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID |

`npm ci` is the only install mode in CI. If a `package-lock.json` drifts from
its `package.json`, the job fails on purpose instead of silently installing a
different dependency tree — that drift is what blocked every deploy before
commit `37f497b`.

The token **must belong to the Cloudflare account that owns the `hrilasport`
and `hrilasport-watch` Pages projects.** A token from any other account
authenticates fine and then fails with `Project not found (8000007)`.

### If the deploy fails, read the step name

| Failing step | Meaning | Fix |
| --- | --- | --- |
| `Verify Cloudflare credentials` → *Missing Cloudflare secrets* | One or both secrets are empty | Add them under Settings → Secrets and variables → Actions |
| `Verify Cloudflare credentials` → *Invalid Cloudflare token* | The token was rejected | Re-issue a token with **Cloudflare Pages: Edit** |
| `Deploy main site` → `8000007 Project not found` | Token is valid but from the wrong account | Use a token from the owning account |
| `Smoke test the watch site` | Deployed, but no player iframe | Check `shared/data/embeds.json` and `iframes.txt` |

The smoke test at the end is deliberate: a green deploy that serves no player
is still a broken release. It scans several watch pages and passes on the
first one serving a sandboxed iframe, because individual matches legitimately
have no player yet (checking only the first link failed a healthy deploy in
run `48586116585`).

### Why not `npm install` in CI

`npm install` rewrites the lock file and can resolve a different `esbuild`
than the one the local build was tested against. `npm ci` reproduces exactly
what is committed.

---

## 2. Why there is no "native Git integration" on these projects

Both Pages projects were created as **Direct Upload** projects. Cloudflare
refuses to attach a Git source to an existing Direct Upload project:

```
PATCH /accounts/<id>/pages/projects/hrilasport
400  [8000069] You cannot update the `source` object in a Direct Uploads project.
```

Creating a *new* Git-linked project also fails, because the Cloudflare Pages
GitHub App is not installed on the `fatimaezzahraehammat-lab` account:

```
POST /accounts/<id>/pages/projects
401  [8000011] There is an internal issue with your Cloudflare Pages Git
     installation.
```

So the supported linkage is the GitHub Action in section 1: **push to `main` →
build → deploy**. That gives the "edits publish automatically" behaviour
without deleting the two live projects.

If native Git builds are wanted later, the only clean route is:

1. Install the *Cloudflare Pages* GitHub App on `fatimaezzahraehammat-lab`
   (GitHub → Settings → Applications, or from the Pages "Connect to Git" flow).
2. Delete both Direct Upload projects. This frees `hrilasport.pages.dev` and
   `hrilasport-watch.pages.dev`.
3. Recreate both as Git-linked projects with the same names, so the
   `pages.dev` subdomains and every canonical URL stay identical.
4. Remove `.github/workflows/deploy.yml` — two publishers would race.

Do not skip step 2 and expect the same URLs; a Pages project name cannot be
renamed, and the subdomain follows the name.

### Build environment variables

None are required. The defaults in `shared/config.ts` point at the two
`pages.dev` origins. Override them in the Pages project when a real domain is
attached:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PUBLIC_SITE_URL` | `https://hrilasport.pages.dev` | Canonical origin for the main site |
| `PUBLIC_WATCH_URL` | `https://hrilasport-watch.pages.dev` | Where match pages send viewers |
| `PUBLIC_GSC_VERIFICATION` | unset | Google Search Console meta token; the tag renders only when set |
| `PUBLIC_BING_VERIFICATION` | unset | Bing Webmaster meta token (`msvalidate.01`) |
| `PUBLIC_CF_ANALYTICS_TOKEN` | unset | Cloudflare Web Analytics beacon; the script renders only when set |
| `PUBLIC_BRAND_AR` | `هريلا سبورت` | Arabic brand name in titles |
| `PUBLIC_BRAND` | `HrilaSport` | Latin brand name |
| `DATA_PROVIDER` | `auto` (resolves to `koora`) | Fixture provider |
| `TTL_FINISHED` / `TTL_LIVE` / `TTL_UPCOMING` | `86400` / `30` / `300` | Edge cache seconds |

Changing any of these requires a new deployment (they are read at build/SSR
time, not per request in the browser).

**The main site does not need `PUBLIC_SITE_URL`.** The middleware replaces it
with the origin of the request (unless the host is localhost or a
`.workers.dev` preview), so the canonical tag, `og:url`, the sitemap, the RSS
feed and `robots.txt` always name the host that actually serves the page. That
is also why a custom domain needs no variable change: the moment it serves the
site, it becomes the canonical. A stale value in the dashboard — one pointed
the whole site at a dead domain for a while — can no longer win.

---

## 3. Editing SEO and content

All page copy, titles, descriptions and structured data live in the
repository, so normal Git workflow applies: edit, commit, push, wait for the
build.

Frequently edited locations:

| What | File |
| --- | --- |
| Competition names, tiers, homepage priority | `shared/competitions.ts` |
| Brand name, canonical origin | `shared/config.ts` (+ env vars) |
| Team name normalisation | `shared/teams.ts` |
| Match page copy and headings | `main-site/src/pages/match/[...slug].astro` |
| Homepage sections | `main-site/src/pages/index.astro` |
| Sitemap contents | `main-site/src/pages/sitemap.xml.ts` |
| Robots rules | `main-site/src/pages/robots.txt.ts` |
| Channel registry | `shared/channels.ts` |

---

## 4. Adding or changing a stream

Stream sources never live in code. They live in `iframes.txt` at the repo
root and are compiled into `shared/data/embeds.json`:

```
# channel-id  embed-url  quality  label
bein-hd-1 https://27.shootinggames1.com/albaplayer/bein-sports-hd-1/ 1080p بث مباشر
```

Then:

```bash
cd watch-site
npm run sync:embeds              # writes embeds.json, authorized: false
npm run sync:embeds -- --authorize   # after reviewing the source
```

Commit the resulting `shared/data/embeds.json` and push.

Rules enforced in code (`shared/channels.ts`), not by convention:

- a source renders only when `authorized: true`
- non-`https` URLs are dropped
- the sandbox is always exactly `allow-scripts allow-same-origin allow-presentation`;
  `allow-popups`, `allow-popups-to-escape-sandbox` and both
  `allow-top-navigation` variants are stripped wherever they appear

The embed URL must be the **player endpoint** (`.../albaplayer/<channel>/`),
never a WordPress or aggregator wrapper page — a wrapper page drags its own
chrome, ads and scripts into our frame.

---

## 5. Verifying a deploy

```bash
# data integrity against the live source (network required)
cd main-site && npm run verify

# both builds
cd main-site && npm run build
cd watch-site && npm run build
```

After a publish, confirm the player is actually being served:

```bash
curl -s https://hrilasport-watch.pages.dev/ | grep -o 'href="/watch/[^"]*"' | head -1
curl -s https://hrilasport-watch.pages.dev/watch/<slug>/ | grep -o '<iframe[^>]*>'
```

The iframe must carry `sandbox="allow-scripts allow-same-origin allow-presentation"`.

---

## 6. How the site survives a bad day upstream

These behaviours are enforced in code and covered by `npm run verify`
(`main-site/scripts/verify-data.ts`), not by vigilance:

- **Last-known-good fixtures.** Every successful day table is kept for up to
  7 days (`shared/cache.ts`). If the source is down or its markup changes, the
  site serves that table with a «آخر نسخة صحيحة» banner instead of an empty
  page. Requests then back off for 15s instead of each waiting on a source
  timeout, and concurrent cache misses share one source fetch.
- **Empty is never "good".** An empty result is never stored as the fallback
  and is only cached fresh for 60s, so one bad scrape cannot pin "no matches"
  for a week. A scrape that loses half its blocks fails loudly and keeps the
  previous complete table.
- **Corrupt data is dropped, not displayed.** Duplicates, impossible dates,
  a team playing itself, and negative/string scores are removed by
  `sanitizeMatches` before anything is cached or rendered. Corrupt cache
  entries are treated as misses.
- **A day's page must contain that day's fixtures.** The source sometimes
  answers `/matches-tomorrow/` with the *today* page. Every kickoff is then
  stamped with tomorrow's date, so the site would publish today's fixtures as
  tomorrow's, under URLs that stop working the next day. A day whose fixtures
  repeat today's (3+ matches and at least half the table) is rejected; the
  page then says the day has not been published yet, and the last correct
  table for that day is kept. Date cache keys are versioned (`date:v2:…`) so a
  wrong table written by an older build is never read again.
- **Broken images degrade quietly.** If a crest host is down, the crest proxy
  serves a neutral placeholder (HTTP 200) on both sites — never a broken-image
  icon — and caches the failure briefly.
- **Viewer-facing errors are honest pages.** Missing matches return a real
  404; unexpected server errors render the Arabic `/500/` page with ways
  forward, never a bare stack trace.
- **The player can recover without a reload.** If the stream source is dead,
  viewers get an «إعادة تحميل المشغل» button, a source switcher when a channel
  has several authorized sources, and — when a channel has none — links to
  playable channels instead of a dead end.

**Honest limit:** none of this can make a third-party player play. If the
player host itself is down, or fills its own frame with overlay ads, the
sandbox and the recovery buttons are the most a wrapper page can offer. The
real fix there is a second authorized source per channel (add rows to
`iframes.txt`), which the switcher will pick up automatically.

---

## 7. Known limitations (as of this commit)

- **Upstream player health is not ours.** The player at
  `27.shootinggames1.com` injects its own ad script (`llvpn.com/tag.min.js`) and
  can log its own errors. The sandbox blocks pop-ups and top navigation, but it
  cannot stop same-frame overlay ads inside the third-party player. Only a
  different upstream fixes that.
- **Two channel families are wired.** beIN HD 1–9 and Xtra 1–2 point at the
  `albaplayer` endpoint on `27.shootinggames1.com`; Arryadia points at the
  SNRT EasyBroadcast embed player (`snrt.player.easybroadcast.io`), supplied
  by the owner and verified to answer 200 with no framing restrictions.
  ON Sport (incl. Plus/Max) and Starzplay are in the registry without a
  verified player URL, so their pages show the honest
  "المشغّل غير متاح الآن" state. Probing `on-sport`, `on-sport-max` and
  `starzplay` on `27.shootinggames1.com` returns 404 — that host carries
  beIN only, so those channels need a real endpoint of their own.
- **Some matches legitimately have no player.** Roughly a third of a day's
  fixtures come from the source with the channel published as "غير معروف"
  (unknown). Those pages render the fallback by design rather than guessing a
  channel.
- **Fixture window is three days.** The `koora` source publishes yesterday,
  today and tomorrow only. Dates outside that window render as
  `unavailable` + `noindex` rather than as empty tables.
- **No custom domain is attached.** Both sites run on `pages.dev`, which is why
  every canonical URL is a `pages.dev` URL.
