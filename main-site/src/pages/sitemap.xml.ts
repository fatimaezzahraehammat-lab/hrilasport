import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";
import { getMatchesForDate, encodeMatchSlug, collectTeams, teamSlugOf, h2hPairOf, activeProviderName } from "@shared/fixtures";
import { indexableCompetitions } from "@shared/competitions";
import { dayKeyFor } from "@shared/format";

/**
 * Dynamic sitemap.
 *
 * Scope is deliberately bounded: the window the source actually publishes plus
 * stable hubs. An unbounded daily archive would produce thousands of thin pages
 * and waste crawl budget — the exact failure mode that gets programmatic sites
 * deindexed.
 *
 * `lastmod` is per entry and reflects when that URL's content last changed:
 * a fixture page carries the fixture's date, not the moment this sitemap was
 * generated. Stamping every URL with "now" on every request is a common
 * shortcut, and it teaches Google to ignore the field entirely.
 */
export const GET: APIRoute = async () => {
  const cfg = readConfig();
  const site = cfg.siteUrl.replace(/\/$/, "");
  const today = dayKeyFor(0);

  type Entry = {
    loc: string;
    changefreq: string;
    priority: string;
    /** Omitted for pages whose real change date is unknown. */
    lastmod?: string;
  };
  const entries: Entry[] = [];

  /** ISO instant for midnight UTC of a `YYYY-MM-DD` day key. */
  const dayStamp = (key: string) => `${key}T00:00:00.000Z`;

  entries.push({ loc: `${site}/`, changefreq: "hourly", priority: "1.0", lastmod: dayStamp(today) });

  // Match days. The scraped source only publishes yesterday/today/tomorrow, so
  // The scraped source only publishes yesterday/today/tomorrow, so advertising
  // a 14-day window would submit pages that can never have data. An API
  // provider does cover the wider window, so it gets it.
  const windowOffsets: number[] =
    activeProviderName() === "koora"
      ? [-1, 0, 1]
      : Array.from({ length: 14 }, (_, i) => i - 10);

  entries.push({ loc: `${site}/competitions/`, changefreq: "weekly", priority: "0.8" });
  const competitionStamp = new Map<string, string>();
  for (const c of indexableCompetitions()) {
    competitionStamp.set(c.slug, "");
  }

  entries.push({ loc: `${site}/teams/`, changefreq: "daily", priority: "0.6" });

  // Every match the source actually publishes (yesterday, today, tomorrow),
  // not just today's: those pages exist, are unique and are linked from the
  // day hubs. Advertising only 8 of 27 fixtures left most of the site's real
  // content undiscoverable.
  const teamStamp = new Map<string, string>();
  const pairStamp = new Map<string, string>();
  const matchEntries: Entry[] = [];
  let hasSaudiLeague = false;

  try {
    for (const offset of windowOffsets) {
      const key = dayKeyFor(offset as any);
      const stamp = dayStamp(key);
      const data = await getMatchesForDate(key);

      // A day the source cannot serve, or whose fetch failed, is `noindex` on
      // the page itself (see matches/[date].astro). Listing it here would
      // contradict that and spend crawl budget on an empty page.
      if (data.origin !== "unavailable" && data.origin !== "error") {
        entries.push({
          loc: `${site}/matches/${key}/`,
          changefreq: offset === 0 ? "hourly" : offset < 0 ? "never" : "daily",
          priority: offset === 0 ? "0.9" : "0.7",
          lastmod: stamp,
        });
      }

      for (const t of collectTeams(data.matches)) {
        if (!teamStamp.has(t.slug)) teamStamp.set(t.slug, stamp);
      }

      for (const m of data.matches) {
        matchEntries.push({
          loc: `${site}/match/${encodeURIComponent(encodeMatchSlug(m))}/`,
          changefreq: offset === 0 ? "hourly" : "daily",
          priority: offset === 0 ? "0.9" : "0.7",
          lastmod: stamp,
        });

        // A competition page changes whenever any of its fixtures does, so the
        // newest fixture in the window is its change date.
        if ((competitionStamp.get(m.competition.slug) ?? "") < stamp) {
          competitionStamp.set(m.competition.slug, stamp);
        }
        if (m.competition.slug === "saudi-pro-league") hasSaudiLeague = true;

        const pair = h2hPairOf(m);
        if (!pair) continue;
        if (!pairStamp.has(pair)) pairStamp.set(pair, stamp);
      }
    }
  } catch {
    // A data outage must not break the sitemap.
  }

  for (const [slug, stamp] of competitionStamp) {
    entries.push({
      loc: `${site}/competitions/${slug}/`,
      changefreq: "daily",
      priority: "0.7",
      lastmod: stamp || undefined,
    });
  }

  for (const [slug, stamp] of teamStamp) {
    entries.push({
      loc: `${site}/teams/${encodeURIComponent(slug)}/`,
      changefreq: "daily",
      priority: "0.6",
      lastmod: stamp,
    });
  }

  entries.push(...matchEntries);

  for (const [pair, stamp] of pairStamp) {
    entries.push({
      loc: `${site}/h2h/${encodeURIComponent(pair)}/`,
      changefreq: "daily",
      priority: "0.7",
      lastmod: stamp,
    });
  }

  // Static pages carry no `lastmod`: their real edit date is not known at
  // request time, and a wrong value is worse than an absent one.
  // Results hub changes daily (it shows yesterday+today), so it carries
  // today's stamp like the other day-scoped entries above.
  entries.push({ loc: `${site}/results/`, changefreq: "daily", priority: "0.7", lastmod: dayStamp(today) });
  // Broadcasters hub: derived from today's fixtures, so it changes daily.
  entries.push({ loc: `${site}/channels/`, changefreq: "daily", priority: "0.7", lastmod: dayStamp(today) });
  // The Saudi channels guide is data-driven: only submitted while the
  // source actually publishes Saudi fixtures (the page is noindex otherwise).
  if (hasSaudiLeague) {
    entries.push({
      loc: `${site}/guides/saudi-pro-league/`,
      changefreq: "daily",
      priority: "0.6",
      lastmod: dayStamp(today),
    });
  }
  entries.push({ loc: `${site}/how-to-watch/`, changefreq: "monthly", priority: "0.6" });
  entries.push({ loc: `${site}/about/`, changefreq: "monthly", priority: "0.4" });
  entries.push({ loc: `${site}/how-we-source-data/`, changefreq: "monthly", priority: "0.4" });
  entries.push({ loc: `${site}/privacy/`, changefreq: "yearly", priority: "0.2" });
  entries.push({ loc: `${site}/contact/`, changefreq: "yearly", priority: "0.2" });

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (e) => `  <url>
    <loc>${e.loc}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod}</lastmod>` : ""}
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>`;

  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=1800, stale-while-revalidate=3600",
    },
  });
};
