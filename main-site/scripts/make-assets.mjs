/**
 * Generates static brand assets (favicon + social card + PWA icons).
 *
 * Run once, or whenever the brand changes:  node scripts/make-assets.mjs
 * Output is committed to public/ so the build stays dependency-free.
 *
 * The social card deliberately uses Latin text only: rasterising Arabic via
 * librsvg skips shaping and produces disconnected letters.
 */
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve("public");
await fs.mkdir(OUT, { recursive: true });

const LIME = "#D6FF3F";
const INK = "#0B1220";
const INK2 = "#101A2C";
const TEXT = "#F3F6FB";
const MUTED = "#A9B6CC";

/** Ball-in-circle mark, same geometry as the header logo. */
function mark(size, stroke, fill) {
  const s = size;
  return `
    <circle cx="${s / 2}" cy="${s / 2}" r="${s * 0.44}" stroke="${stroke}" stroke-width="${s * 0.075}" fill="none"/>
    <path d="M${s / 2} ${s * 0.27}l${s * 0.135} ${s * 0.098}-${s * 0.052} ${s * 0.159}h-${s * 0.166}l-${s * 0.052}-${s * 0.159}L${s / 2} ${s * 0.27}z" fill="${fill}"/>
    <path d="M${s / 2} ${s * 0.77}v-${s * 0.13}" stroke="${fill}" stroke-width="${s * 0.075}" stroke-linecap="round"/>
  `;
}

// ── favicon.svg ────────────────────────────────────────────────────────────
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${INK}"/>
  ${mark(64, LIME, LIME)}
</svg>`;
await fs.writeFile(path.join(OUT, "favicon.svg"), favicon, "utf8");

// ── social card 1200x630 ───────────────────────────────────────────────────
const W = 1200;
const H = 630;
const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${INK}"/>
      <stop offset="1" stop-color="${INK2}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>

  <!-- pitch arc -->
  <circle cx="${W - 90}" cy="${H / 2}" r="300" fill="none" stroke="${LIME}" stroke-opacity="0.10" stroke-width="2"/>
  <circle cx="${W - 90}" cy="${H / 2}" r="200" fill="none" stroke="${LIME}" stroke-opacity="0.07" stroke-width="2"/>

  <g transform="translate(96, 150)">${mark(112, LIME, LIME)}</g>

  <text x="96" y="360" font-family="Segoe UI, Arial, sans-serif" font-size="72" font-weight="700" fill="${TEXT}" letter-spacing="-1">HRILASPORT</text>
  <text x="96" y="418" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="400" fill="${MUTED}">Football fixtures, live scores &amp; broadcast info</text>

  <rect x="96" y="462" width="120" height="5" rx="2.5" fill="${LIME}"/>

  <text x="96" y="536" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="600" fill="${LIME}">Arabic-first &#183; Ad-free &#183; Fast</text>
</svg>`;

await sharp(Buffer.from(ogSvg)).png().toFile(path.join(OUT, "og-default.png"));

// ── PWA icons ──────────────────────────────────────────────────────────────
for (const size of [192, 512]) {
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <rect width="512" height="512" rx="112" fill="${INK}"/>
    ${mark(512, LIME, LIME)}
  </svg>`;
  await sharp(Buffer.from(iconSvg)).resize(size, size).png().toFile(path.join(OUT, `icon-${size}.png`));
}

console.log("assets written to public/");
