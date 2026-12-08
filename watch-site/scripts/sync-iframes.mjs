#!/usr/bin/env node
/**
 * Sync embed sources from `iframes.txt` into `shared/data/embeds.json`.
 *
 * Format (one source per line, `#` starts a comment):
 *
 *   <channelIdOrSlug> <iframeEmbedUrl> [quality] [labelAr]
 *
 * Example:
 *   bein-hd-1 https://28.pinkshooters.com/bein-sports-hd-1 1080p بث مباشر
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

  const idRe = /id:\s*(?:"([^"]+)"|`([^`]+)`)/g;
  const slugRe = /slug:\s*(?:"([^"]+)"|`([^`]+)`)/g;
  const idVals = [...ts.matchAll(idRe)].map((m) => m[1] ?? m[2]);
  const slugVals = [...ts.matchAll(slugRe)].map((m) => m[1] ?? m[2]);

  const concretize = (v) => {
    if (v.includes("${")) {
      const base = v.split("${")[0];
      const out = new Set();
      for (let n = 1; n <= 99; n++) out.add(base + n);
      return [...out];
    }
    return [v];
  };

  for (const idv of idVals) {
    for (const id of concretize(idv)) {
      entries.set(id, id);
      for (const sv of slugVals) {
        const base = sv.split("${")[0];
        const re = new RegExp("^" + base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[0-9]+$");
        const all = [...sv.matchAll(new RegExp("^" + base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[0-9]+$", "g"))].map((mm) => mm[0]);
        for (const slug of all) entries.set(slug, id);
      }
    }
  }
  // Channels whose id equals their slug (Arabic, ON Sport, Arryadia, Starzplay...).
  for (const sv of slugVals) {
    for (const slug of concretize(sv)) {
      entries.set(slug, slug);
    }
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
  const labelAr = tokens[3] ?? "";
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
