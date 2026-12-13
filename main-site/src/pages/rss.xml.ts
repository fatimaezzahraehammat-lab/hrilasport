import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";
import { getMatchesForDate, encodeMatchSlug } from "@shared/fixtures";
import { dayKeyFor, formatDateLong, formatTime } from "@shared/format";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Feed of today's fixtures. Useful for feed readers and for search engines that
 * pick up fresh content from syndication.
 */
export const GET: APIRoute = async () => {
  const cfg = readConfig();
  const site = cfg.siteUrl.replace(/\/$/, "");

  let items: string[] = [];
  let lastBuild: string | null = null;
  try {
    const day = await getMatchesForDate(dayKeyFor(0));
    if (day.matches.length > 0) lastBuild = new Date().toUTCString();
    items = day.matches
      .slice(0, 40)
      .map((m) => {
        const url = `${site}/match/${encodeMatchSlug(m)}/`;
        const title = `${m.home.nameAr} ضد ${m.away.nameAr} — ${m.competition.nameAr}`;
        const when = `${formatDateLong(m.utcDate)} ${formatTime(m.utcDate)}`;
        const desc = `${title}. ${when} بتوقيت الرياض.`;
        return `    <item>
      <title>${esc(title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(m.utcDate).toUTCString()}</pubDate>
      <description>${esc(desc)}</description>
    </item>`;
      })
      .join("\n");
  } catch {
    // An outage must not break the feed.
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(cfg.brandNameAr)} — مباريات اليوم</title>
    <link>${site}/</link>
    <description>${esc("جدول مباريات اليوم والنتائج والقنوات الناقلة بالعربية.")}</description>
    <language>ar</language>
    ${lastBuild ? `<lastBuildDate>${lastBuild}</lastBuildDate>` : ""}
    <atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`;

  return new Response(body, {
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=600, stale-while-revalidate=1800",
    },
  });
};
