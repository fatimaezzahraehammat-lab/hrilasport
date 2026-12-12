import type { APIRoute } from "astro";
import { getMatchById, normalizeSlugParam } from "@shared/fixtures";
import { formatDateLong, formatTime, tzLabel, DEFAULT_TZ } from "@shared/format";
import { readConfig } from "@shared/config";

/**
 * Per-fixture social card (1200×630 SVG).
 *
 * The static `/og-default.png` stays the first og:image on every page:
 * WhatsApp and Facebook only rasterise JPG/PNG, and those are where this
 * audience actually shares. This SVG card is emitted as a second og:image
 * for platforms that rasterise SVG themselves (Discord, Telegram, browsers),
 * so the fixture's own teams and kickoff can appear there without risking
 * the default card anywhere else. Rendering a true PNG per fixture on the
 * Worker would need a bundled rasteriser plus an Arabic font; the SVG
 * carries the same design with none of that weight or failure surface.
 */

const esc = (v: string): string =>
  v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/** Shrink long Arabic names so they stay on one line at 1200px wide. */
function teamFontSize(name: string): number {
  const len = [...name].length;
  if (len <= 16) return 68;
  if (len <= 22) return 58;
  if (len <= 30) return 48;
  return 40;
}

export const GET: APIRoute = async ({ params }) => {
  const slug = normalizeSlugParam(params.slug ?? "");
  const match = await getMatchById(slug);
  if (!match) {
    return new Response("Not found", { status: 404 });
  }

  const cfg = readConfig();
  const tz = DEFAULT_TZ;
  const dateAr = formatDateLong(match.utcDate, tz);
  const timeAr = formatTime(match.utcDate, tz);
  const hasScore = match.score.home != null && match.score.away != null;

  const home = esc(match.home.nameAr);
  const away = esc(match.away.nameAr);
  const comp = esc(match.competition.nameAr);
  const brand = esc(cfg.brandNameAr);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${home} ضد ${away}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0B1220"/>
      <stop offset="1" stop-color="#070C16"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="0" y="0" width="1200" height="10" fill="#D6FF3F"/>
  <polygon points="0,630 340,630 520,430 300,430" fill="#D6FF3F" opacity="0.07"/>
  <polygon points="1200,0 900,0 720,180 920,180" fill="#D6FF3F" opacity="0.05"/>
  <g font-family="'IBM Plex Sans Arabic','Noto Sans Arabic','Segoe UI',Tahoma,sans-serif" text-anchor="middle">
    <text x="600" y="128" font-size="34" font-weight="700" fill="#D6FF3F">${comp}</text>
    <text x="600" y="252" font-size="${teamFontSize(match.home.nameAr)}" font-weight="700" fill="#F3F6FB">${home}</text>
    ${
      hasScore
        ? `<text x="600" y="332" font-size="56" font-weight="700" fill="#D6FF3F">${match.score.home} - ${match.score.away}</text>`
        : `<text x="600" y="330" font-size="38" font-weight="700" fill="#D6FF3F">ضد</text>`
    }
    <text x="600" y="420" font-size="${teamFontSize(match.away.nameAr)}" font-weight="700" fill="#F3F6FB">${away}</text>
    <text x="600" y="512" font-size="32" fill="#A9B4C6">${esc(dateAr)} — ${esc(timeAr)} بتوقيت ${esc(tzLabel(tz))}</text>
    <text x="600" y="584" font-size="24" fill="#76839B">${brand}</text>
  </g>
</svg>`;

  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml;charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
};
