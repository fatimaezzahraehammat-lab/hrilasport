import { defineMiddleware } from "astro:middleware";
import { setRuntimeEnv } from "@shared/config";

/**
 * - Bridges Cloudflare runtime bindings into the shared config layer so
 *   provider keys are readable without importing Astro types into `shared`.
 * - Applies a conservative default cache policy. Pages override it.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const runtime = (context.locals as any)?.runtime;
  if (runtime?.env) {
    setRuntimeEnv(runtime.env as Record<string, string | undefined>);
  }

  const response = await next();

  if (!response.headers.has("cache-control")) {
    response.headers.set(
      "cache-control",
      "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
    );
  }

  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");

  return response;
});
