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
# Image-proxy endpoint: crawlers should index the crests' pages, not the proxy
# URLs, which are unbounded query strings.
Disallow: /crest

# The viewing platform is a separate origin with its own sitemap. Match pages
# link to it normally so authority flows between the two domains.

Sitemap: ${site}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600",
    },
  });
};
