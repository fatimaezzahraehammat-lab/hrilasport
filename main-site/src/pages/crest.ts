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
/** Failures are cached briefly so a dead logo host is not retried per visitor. */
const FAILURE_CACHE_SECONDS = 300;

/**
 * Neutral badge served when the upstream image cannot be used.
 *
 * A 4xx/5xx here would render as a broken-image icon in the fixture list — a
 * visible "error" on a page that is otherwise fine. A quiet placeholder keeps
 * the layout intact and still tells the eye "crest missing".
 */
const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48"><circle cx="24" cy="24" r="21" fill="none" stroke="#3a4250" stroke-width="2"/><path d="M24 12l7.6 5.5-2.9 8.9h-9.4l-2.9-8.9z" fill="#4b5566"/><path d="M15 33c2.4-3.6 5.4-5.4 9-5.4s6.6 1.8 9 5.4" fill="none" stroke="#4b5566" stroke-width="2" stroke-linecap="round"/></svg>`;

function placeholder(): Response {
  return new Response(PLACEHOLDER_SVG, {
    status: 200,
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": `public, max-age=${FAILURE_CACHE_SECONDS}`,
      "x-content-type-options": "nosniff",
    },
  });
}

export const GET: APIRoute = async ({ request }) => {
  const src = new URL(request.url).searchParams.get("src");
  // A malformed src is a 400 because it means the page emitted a bad URL; it
  // is not an image problem. Nothing renders this in the UI.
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

  // Every upstream failure renders the neutral placeholder (status 200), never
  // a broken-image icon. The placeholder is edge-cached for a few minutes so a
  // dead logo host is not retried on every visitor's page view.
  const fallback = async (): Promise<Response> => {
    const p = placeholder();
    if (edge) {
      try {
        await edge.put(cacheKey, p.clone());
      } catch {
        /* best-effort */
      }
    }
    return p;
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream: Response;
  let body: ArrayBuffer;
  let type = "";
  try {
    upstream = await fetch(src, {
      headers: {
        // Some CDNs 403 an empty UA. A plain, honest UA is enough.
        "user-agent": "HrilaSport-CrestProxy/1.0",
        accept: "image/avif,image/webp,image/png,image/*;q=0.8",
      },
      signal: controller.signal,
    });
    if (!upstream.ok) return await fallback();

    type = upstream.headers.get("content-type") ?? "";
    if (!/^image\//i.test(type)) return await fallback();

    // The abort timer stays armed until the body is fully read: headers can
    // arrive quickly while a stalled body would otherwise hang unbounded.
    body = await upstream.arrayBuffer();
  } catch {
    return await fallback();
  } finally {
    clearTimeout(timer);
  }

  if (body!.byteLength === 0 || body!.byteLength > MAX_BYTES) {
    return await fallback();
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
