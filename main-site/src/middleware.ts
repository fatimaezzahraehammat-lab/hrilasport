import { defineMiddleware } from "astro:middleware";
import { setRuntimeEnv } from "@shared/config";

/**
 * True for a real, public hostname (not localhost, not a CI preview host).
 */
function isPublicHost(hostname: string): boolean {
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname)) return false;
  if (hostname === "localhost") return false;
  if (hostname.endsWith(".workers.dev")) return false;
  return true;
}

/**
 * - Bridges Cloudflare runtime bindings into the shared config layer so
 *   provider keys are readable without importing Astro types into `shared`.
 * - Applies a conservative default cache policy. Pages override it.
 *
 * Only HTML documents are touched. Endpoints such as `/crest` (images),
 * `/sitemap.xml` and `/robots.txt` set their own headers and can hand back a
 * response with immutable headers — writing to those throws
 * "Can't modify immutable headers", which surfaced as HTTP 500 on every logo.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const runtime = (context.locals as any)?.runtime;
  if (runtime?.env) {
    setRuntimeEnv(runtime.env as Record<string, string | undefined>);
  }

  // Canonical, og:url, sitemap and robots must name the host that serves the
  // page. A stale PUBLIC_SITE_URL in the Pages dashboard pointed all of them
  // at an unrelated, failing domain — every page told Google to index that
  // domain instead. The request host is the one fact that cannot go stale,
  // and it becomes the right value automatically on a custom domain.
  if (isPublicHost(context.url.hostname)) {
    setRuntimeEnv({ PUBLIC_SITE_URL: context.url.origin });
  }

  const response = await next();

  const type = response.headers.get("content-type") ?? "";
  if (!/text\/html/i.test(type)) return response;

  try {
    if (!response.headers.has("cache-control")) {
      response.headers.set(
        "cache-control",
        "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
      );
    }
    response.headers.set("x-content-type-options", "nosniff");
    response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  } catch {
    // A frozen header bag is never worth failing a page over.
  }

  return response;
});
