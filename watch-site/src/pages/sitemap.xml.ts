import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";
import { getDayMatches, encodeMatchSlug } from "@shared/fixtures";
import { CHANNELS, getChannelById, selectRenderableSources, selectMatchSources } from "@shared/channels";
import { dayKeyFor, DEFAULT_TZ, type DayOffset } from "@shared/format";

/**
 * Dynamic sitemap for the watch platform.
 *
 * Scope is bounded on purpose: the channel hubs plus the three days the source
 * publishes. Older match URLs 404 by design, so listing them would only send
 * Googlebot to dead pages.
 */
export const GET: APIRoute = async ({ site }) => {
  const cfg = readConfig();
  const origin = (site?.href ?? cfg.watchUrl).replace(/\/$/, "");

  type Entry = { loc: string; changefreq: string; priority: string };
  const entries: Entry[] = [];

  entries.push({ loc: `${origin}/`, changefreq: "hourly", priority: "1.0" });
  entries.push({ loc: `${origin}/channels/`, changefreq: "weekly", priority: "0.6" });

  for (const c of CHANNELS) {
    // Only channels that actually resolve to a player. A channel page with no
    // source is `noindex` (see channels/[slug].astro); listing it here would
    // contradict the page and spend crawl budget on a page with nothing to watch.
    if (selectRenderableSources(c).length === 0) continue;
    entries.push({ loc: `${origin}/channels/${c.slug}/`, changefreq: "daily", priority: "0.7" });
  }

  for (const offset of [-1, 0, 1] as DayOffset[]) {
    try {
      const { matches } = await getDayMatches(offset, DEFAULT_TZ);
      for (const m of matches) {
        // Submit only pages that actually have a player. The rest are
        // `noindex` on the page itself (see watch/[match].astro); listing them
        // here would contradict that and waste crawl budget on thin pages.
        const ch = m.channelId ? getChannelById(m.channelId) : undefined;
        if (
          selectMatchSources(m.id).length === 0 &&
          (!ch || selectRenderableSources(ch).length === 0)
        ) {
          continue;
        }
        entries.push({
          loc: `${origin}/watch/${encodeURIComponent(encodeMatchSlug(m))}/`,
          changefreq: offset === 0 ? "hourly" : "daily",
          priority: offset === 0 ? "0.8" : "0.6",
        });
      }
    } catch {
      // A data outage must not break the sitemap.
    }
  }

  const todayKey = dayKeyFor(0, DEFAULT_TZ);
  // No <lastmod>: these pages change with live scores and channel state, so
  // "now" on every request would be a constant lie and Google discounts a
  // lastmod it cannot trust. Omission is the honest option, and the main site's
  // sitemap carries real per-entry dates.
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (e) => `  <url>
    <loc>${e.loc}</loc>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>
<!-- day ${todayKey} -->`;

  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=1800, stale-while-revalidate=3600",
    },
  });
};
