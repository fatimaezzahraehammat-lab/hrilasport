/**
 * Crest image proxy.
 *
 *   GET /crest?src=<absolute https image url>
 *
 * Why proxy at all: the fixture source publishes team logos on its own domain.
 * Putting that domain straight into our `<img src>` would hotlink a third-party
 * host from every page — fragile, and it leaks each visitor's IP to it. This
 * endpoint fetches the image once, caches it at the edge, and serves it from
 * our origin. The page HTML then contains only our own URLs.
 *
 * Safety:
 *   - the `src` must pass `isProxiableImage` (https, image extension, and a
 *     host on the explicit allowlist) — no open proxy, no SSRF
 *   - only `image/*` responses are passed through, with `nosniff`
 *   - a hard size cap stops a huge file from eating Worker memory
 */

import type { APIRoute } from "astro";
import { isProxiableImage } from "@shared/logos";

export const prerender = false;

const MAX_BYTES = 2_000_000;
const CACHE_SECONDS = 60 * 60 * 24 * 30;
const UPSTREAM_TIMEOUT_MS = 8000;

export const GET: APIRoute = async ({ request }) => {
  const src = new URL(request.url).searchParams.get("src");
  if (!src || !isProxiableImage(src)) {
    return new Response("Bad image source", { status: 400 });
  }

  // Cache key on our own origin: Cloudflare's Cache API rejects keys outside
  // the zone. The query string makes it unique per image.
  const cacheKey = new Request(request.url, { method: "GET" });
  const edge: Cache | undefined = (globalThis as { caches?: { default?: Cache } }).caches?.default;

  if (edge) {
    const hit = await edge.match(cacheKey);
    if (hit) return hit;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream: Response;
  try {
    upstream = await fetch(src, {
      headers: {
        // Some CDNs 403 an empty UA. A plain, honest UA is enough.
        "user-agent": "HrilaSport-CrestProxy/1.0",
        accept: "image/avif,image/webp,image/png,image/*;q=0.8",
      },
      signal: controller.signal,
    });
  } catch {
    return new Response("Upstream unavailable", { status: 502 });
  } finally {
    clearTimeout(timer);
  }

  if (!upstream.ok) {
    return new Response("Upstream error", { status: 502 });
  }

  const type = upstream.headers.get("content-type") ?? "";
  if (!/^image\//i.test(type)) {
    return new Response("Not an image", { status: 415 });
  }

  const body = await upstream.arrayBuffer();
  if (body.byteLength === 0) return new Response("Empty image", { status: 502 });
  if (body.byteLength > MAX_BYTES) {
    return new Response("Image too large", { status: 413 });
  }

  const response = new Response(body, {
    status: 200,
    headers: {
      "content-type": type,
      "content-length": String(body.byteLength),
      "cache-control": `public, max-age=${CACHE_SECONDS}, immutable`,
      "x-content-type-options": "nosniff",
      // The body is an image; nothing in it should ever execute.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });

  if (edge) {
    try {
      await edge.put(cacheKey, response.clone());
    } catch {
      /* cache is best-effort; serving the image matters more */
    }
  }

  return response;
};
