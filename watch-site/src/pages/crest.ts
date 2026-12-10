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
 *
 * Failures: any upstream problem (timeout, non-image, too large) serves a
 * neutral SVG placeholder with status 200 instead of a broken-image icon, and
 * caches it briefly so a dead logo host is not retried per visitor. Only a
 * malformed `src` parameter itself is a 400.
 */

import type { APIRoute } from "astro";
import { isProxiableImage } from "@shared/logos";

export const prerender = false;

const MAX_BYTES = 2_000_000;
const CACHE_SECONDS = 60 * 60 * 24 * 30;
const UPSTREAM_TIMEOUT_MS = 8000;
const FAILURE_CACHE_SECONDS = 300;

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
  if (!src || !isProxiableImage(src)) {
    return new Response("Bad image source", { status: 400 });
  }

  const cacheKey = new Request(request.url, { method: "GET" });
  const edge: Cache | undefined = (globalThis as { caches?: { default?: Cache } }).caches?.default;

  if (edge) {
    const hit = await edge.match(cacheKey);
    if (hit) return hit;
  }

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
  let body: ArrayBuffer;
  let type = "";
  try {
    const upstream = await fetch(src, {
      headers: {
        "user-agent": "HrilaSport-CrestProxy/1.0",
        accept: "image/avif,image/webp,image/png,image/*;q=0.8",
      },
      signal: controller.signal,
    });
    if (!upstream.ok) return await fallback();

    type = upstream.headers.get("content-type") ?? "";
    if (!/^image\//i.test(type)) return await fallback();

    // Timer stays armed until the body is fully read (stalled-body guard).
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
