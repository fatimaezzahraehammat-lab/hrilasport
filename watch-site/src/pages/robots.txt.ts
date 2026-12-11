import type { APIRoute } from "astro";
import { readConfig } from "@shared/config";

export const GET: APIRoute = ({ site }) => {
  const cfg = readConfig();
  const origin = (site?.href ?? cfg.watchUrl).replace(/\/$/, "");

  const body = `# ${cfg.brandName} — watch platform
User-agent: *
Allow: /

# Player pages are date-bounded; anything outside the window is a 404.
Disallow: /404/
Disallow: /crest

Sitemap: ${origin}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600",
    },
  });
};
