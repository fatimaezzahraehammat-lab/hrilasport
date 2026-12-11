import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";
import { getMatchesForDate, encodeMatchSlug, collectTeams, teamSlugOf, activeProviderName } from "@shared/fixtures";
import { indexableCompetitions } from "@shared/competitions";
import { dayKeyFor } from "@shared/format";

/**
 * Dynamic sitemap.
 *
 * Scope is deliberately bounded: a 14-day window of match days plus stable
 * hubs. An unbounded daily archive would produce thousands of thin pages and
 * waste crawl budget — the exact failure mode that gets programmatic sites
 * deindexed.
 */
export const GET: APIRoute = async () => {
  const cfg = readConfig();
  const site = cfg.siteUrl.replace(/\/$/, "");
  const today = dayKeyFor(0);
  const lastmod = new Date().toISOString();

  type Entry = { loc: string; changefreq: string; priority: string; lastmod?: string };
  const entries: Entry[] = [];

  entries.push({ loc: `${site}/`, changefreq: "hourly", priority: "1.0" });

  // Match days. The scraped source only publishes yesterday/today/tomorrow, so
  // advertising a 14-day window would submit pages that can never have data.
  const back = activeProviderName() === "koora" ? 1 : 10;
  const forward = activeProviderName() === "koora" ? 1 : 3;
  for (let d = -back; d <= forward; d++) {
    const key = dayKeyFor(d as any);
    const isToday = key === today;
    entries.push({
      loc: `${site}/matches/${key}/`,
      changefreq: isToday ? "hourly" : d < 0 ? "never" : "daily",
      priority: isToday ? "0.9" : "0.7",
    });
  }

  entries.push({ loc: `${site}/competitions/`, changefreq: "weekly", priority: "0.8" });
  for (const c of indexableCompetitions()) {
    entries.push({ loc: `${site}/competitions/${c.slug}/`, changefreq: "daily", priority: "0.7" });
  }

  entries.push({ loc: `${site}/teams/`, changefreq: "daily", priority: "0.6" });

  // Every match the source actually publishes (yesterday, today, tomorrow),
  // not just today's: those pages exist, are unique and are linked from the
  // day hubs. Advertising only 8 of 27 fixtures left most of the site's real
  // content undiscoverable.
  const windowOffsets = activeProviderName() === "koora" ? [-1, 0, 1] : [0, 1, 2, 3];
  const teamSeen = new Set<string>();
  const pairSeen = new Set<string>();
  try {
    for (const offset of windowOffsets) {
      const data = await getMatchesForDate(dayKeyFor(offset as any));
      for (const t of collectTeams(data.matches)) {
        if (teamSeen.has(t.slug)) continue;
        teamSeen.add(t.slug);
        entries.push({
          loc: `${site}/teams/${encodeURIComponent(t.slug)}/`,
          changefreq: "daily",
          priority: "0.6",
        });
      }
      for (const m of data.matches) {
        entries.push({
          loc: `${site}/match/${encodeURIComponent(encodeMatchSlug(m))}/`,
          changefreq: offset === 0 ? "hourly" : "daily",
          priority: offset === 0 ? "0.9" : "0.7",
        });
        const pair = `${teamSlugOf(m.home.name)}-vs-${teamSlugOf(m.away.name)}`;
        if (pairSeen.has(pair)) continue;
        pairSeen.add(pair);
        entries.push({
          loc: `${site}/h2h/${encodeURIComponent(pair)}/`,
          changefreq: "daily",
          priority: "0.7",
        });
      }
    }
  } catch {
    // A data outage must not break the sitemap.
  }

  entries.push({ loc: `${site}/about/`, changefreq: "monthly", priority: "0.4" });
  entries.push({ loc: `${site}/how-we-source-data/`, changefreq: "monthly", priority: "0.4" });
  entries.push({ loc: `${site}/privacy/`, changefreq: "yearly", priority: "0.2" });
  entries.push({ loc: `${site}/contact/`, changefreq: "yearly", priority: "0.2" });

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (e) => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${e.lastmod ?? lastmod}</lastmod>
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
