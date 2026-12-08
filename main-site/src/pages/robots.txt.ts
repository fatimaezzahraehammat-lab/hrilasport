import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";

export const GET: APIRoute = () => {
  const cfg = readConfig();
  const site = cfg.siteUrl.replace(/\/$/, "");

  const body = `# ${cfg.brandName}
User-agent: *
Allow: /

# Search result pages are generated per query and add no crawl value.
Disallow: /search/
Disallow: /404/

# The viewing platform is a separate origin and is intentionally excluded from
# search; it is linked with rel="nofollow" from match pages.

Sitemap: ${site}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600",
    },
  });
};
