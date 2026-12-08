/**
 * Crest image proxy (watch site).
 *
 *   GET /crest?src=<absolute https image url>
 *
 * Same contract as the one on the main site: crests are fetched server-side and
 * cached at the edge so the page never hotlinks a third-party host. Kept local
 * to this site so its HTML never depends on the other domain being up.
 *
 * Safety:
 *   - the `src` must pass `isProxiableImage` (https, image extension, allowlisted
 *     host) — no open proxy, no SSRF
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
