#!/usr/bin/env node
/**
 * Sync embed sources from `iframes.txt` into `shared/data/embeds.json`.
 *
 * Format (one source per line, `#` starts a comment):
 *
 *   <channelIdOrSlug> <iframeEmbedUrl> [quality] [labelAr]
 *
 * Example:
 *   bein-hd-1 https://27.shootinggames1.com/albaplayer/bein-sports-hd-1/ 1080p بث مباشر
 *
 * `channelIdOrSlug` may be either a channel id ("bein-hd-1") or its public
 * slug ("bein-sports-hd-1"). The canonical channel id is stored in the
 * registry, so both spellings resolve to the same channel.
 *
 * Entries are written with `authorized: false` so nothing is ever rendered
 * until the owner explicitly reviews and authorizes (`--authorize`) after
 * confirming the embedding/redistribution terms.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const IFRAMES = resolve(root, "iframes.txt");
const OUT = resolve(root, "shared", "data", "embeds.json");

const args = process.argv.slice(2);
const authorize = args.includes("--authorize");

function loadChannelIndex() {
  const ts = readFileSync(resolve(root, "shared", "channels.ts"), "utf8");
  const entries = new Map();

  const concretize = (v) => {
    if (v.includes("${")) {
      const base = v.split("${")[0];
      const out = new Set();
      for (let n = 1; n <= 99; n++) out.add(base + n);
      return [...out];
    }
    return [v];
  };

  // plainChannel("arryadia", …): the id is the first string literal of the
  // call and its slug equals its id. These strings are not preceded by
  // `id:`/`slug:` anywhere in the file (the helper assigns `slug: id`), so
  // the property-based scans below would otherwise miss every plain channel.
  for (const m of ts.matchAll(/plainChannel\(\s*"([^"]+)"/g)) {
    entries.set(m[1], m[1]);
  }

  // Templated helpers (bein(), beinExtra()): `id: \`bein-hd-${number}\``
  // pairs with `slug: \`bein-sports-hd-${number}\``. Pair the i-th id
  // template carrying ${number} with the i-th slug template; the helpers
  // declare id before slug, and other templates (embed:…) never use ${number}.
  const numbered = (re) =>
    [...ts.matchAll(re)].map((m) => m[1]).filter((v) => v.includes("${number}"));
  const idTemplates = numbered(/id:\s*`([^`]+)`/g);
  const slugTemplates = numbered(/slug:\s*`([^`]+)`/g);
  slugTemplates.forEach((sv, i) => {
    const ids = concretize(idTemplates[i] ?? "");
    concretize(sv).forEach((slug, j) => {
      if (ids[j]) entries.set(slug, ids[j]);
    });
  });

  // Channel ids themselves, quoted or templated.
  for (const m of ts.matchAll(/id:\s*(?:"([^"]+)"|`([^`]+)`)/g)) {
    for (const id of concretize(m[1] ?? m[2])) entries.set(id, id);
  }

  return entries;
}

const INDEX = loadChannelIndex();
const sources = [];

const text = readFileSync(IFRAMES, "utf8");
for (const rawLine of text.split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) continue;
  const tokens = line.split(/\s+/).filter(Boolean);
  const key = tokens[0];
  const embedUrl = tokens[1];
  const quality = tokens[2] ?? "";
  // The label may contain spaces ("بث مباشر"); taking only the next token
  // truncates it to the first word.
  const labelAr = tokens.slice(3).join(" ");
  if (!embedUrl) {
    console.warn("[sync-iframes] skipping malformed line: " + line);
    continue;
  }
  const canonical = INDEX.get(key);
  if (!canonical) {
    console.warn('[sync-iframes] unknown channel key "' + key + '" — line skipped: ' + line);
    continue;
  }
  sources.push({
    channelId: canonical,
    embedUrl: embedUrl,
    quality: quality,
    labelAr: labelAr,
    label: embedUrl,
    authorized: authorize,
  });
}

const payload = { version: 1, sources };
writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n");
console.log(
  "[sync-iframes] wrote " + sources.length + " source(s) to shared/data/embeds.json" +
    (authorize ? " (AUTHORIZED)" : " (pending — run with --authorize after review)"),
);
