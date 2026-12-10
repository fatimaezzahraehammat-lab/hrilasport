#!/usr/bin/env node
/**
 * Submit every URL in a live sitemap to IndexNow.
 *
 * IndexNow reaches Bing, Yandex, Seznam, Naver, Yep, Amazonbot and the
 * Internet Archive. Google does not take part and still uses the sitemap +
 * Search Console.
 *
 * Usage:
 *   node scripts/indexnow.mjs https://hrilasport-watch.pages.dev
 *   node scripts/indexnow.mjs https://hrilasport.pages.dev
 *
 * Optional: --dry to print the payload without sending it.
 */

const KEY = "hrilasport-2026-indexnow-key";
const ENDPOINT = "https://api.indexnow.org/indexnow";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const target = args.find((a) => !a.startsWith("--"));

if (!target) {
  console.error("Give the site origin, e.g. node scripts/indexnow.mjs https://hrilasport-watch.pages.dev");
  process.exit(1);
}

const origin = target.replace(/\/$/, "");
const host = new URL(origin).host;

const sitemapUrl = `${origin}/sitemap.xml`;

const res = await fetch(sitemapUrl);
if (!res.ok) {
  console.error(`sitemap ${sitemapUrl} returned ${res.status}`);
  process.exit(1);
}
const xml = await res.text();
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

if (urlList.length === 0) {
  console.error("the sitemap has no <loc> entries");
  process.exit(1);
}

// IndexNow allows 10,000 URLs per POST. Stay well under it and keep batches small
// so one bad batch cannot lose the rest.
const BATCH = 500;
const payloadBase = {
  host,
  key: KEY,
  keyLocation: `${origin}/${KEY}.txt`,
};

let sent = 0;
let failed = 0;

for (let i = 0; i < urlList.length; i += BATCH) {
  const urlListBatch = urlList.slice(i, i + BATCH);
  const payload = { ...payloadBase, urlList: urlListBatch };

  if (dry) {
    console.log(`[dry] would POST ${urlListBatch.length} URLs to ${ENDPOINT}`);
    console.log(JSON.stringify(payload, null, 2));
    sent += urlListBatch.length;
    continue;
  }

  const post = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });

  if (post.status === 200 || post.status === 202) {
    sent += urlListBatch.length;
    console.log(`batch ${i / BATCH + 1}: ${urlListBatch.length} URLs accepted (${post.status})`);
  } else {
    failed += urlListBatch.length;
    const body = await post.text().catch(() => "");
    console.error(`batch ${i / BATCH + 1}: failed (${post.status}) ${body.slice(0, 300)}`);
  }

  // Be polite: the protocol asks for no rapid resubmission.
  await new Promise((r) => setTimeout(r, 1200));
}

console.log(`${host}: ${sent} submitted, ${failed} failed, ${urlList.length} in sitemap`);
process.exit(failed > 0 ? 1 : 0);
