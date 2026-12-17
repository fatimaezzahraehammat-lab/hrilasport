import { defineMiddleware } from "astro:middleware";
import { setRuntimeEnv } from "@shared/config";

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

  // One canonical host: www.iptvn.site 301s to the apex so links to either
  // name consolidate on the URL every canonical already points to.
  const host = context.url.hostname.toLowerCase();
  if (host.startsWith("www.")) {
    const target = new URL(context.url);
    target.hostname = host.slice(4);
    target.protocol = "https:";
    target.port = "";
    return context.redirect(target.toString(), 301);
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
