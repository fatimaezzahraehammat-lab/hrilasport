import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";
import { getMatchesForDate, encodeMatchSlug, collectTeams, activeProviderName } from "@shared/fixtures";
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

  // Only teams that actually appear today get a URL — no empty shells.
  try {
    const todayData = await getMatchesForDate(today);
    const teams = collectTeams(todayData.matches);
    for (const t of teams) {
      entries.push({ loc: `${site}/teams/${t.slug}/`, changefreq: "daily", priority: "0.6" });
    }
    for (const m of todayData.matches) {
      entries.push({
        loc: `${site}/match/${encodeMatchSlug(m)}/`,
        changefreq: "hourly",
        priority: "0.8",
      });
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
