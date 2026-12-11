/**
 * Runtime configuration.
 *
 * Env is read from three places, in order:
 *   1. globalThis.__HRILA_ENV__  — set by Astro middleware from
 *      `Astro.locals.runtime.env` on Cloudflare (the real source in prod)
 *   2. import.meta.env           — Vite/Astro build + dev
 *   3. process.env               — Node scripts and tests
 *
 * No secret is ever written to disk or logged.
 */

type EnvBag = Record<string, string | undefined>;

function bag(): EnvBag {
  const merged: EnvBag = {};
  const g = (globalThis as any).__HRILA_ENV__;
  if (g && typeof g === "object") Object.assign(merged, g);
  try {
    const m = (import.meta as any)?.env;
    if (m && typeof m === "object") {
      for (const [k, v] of Object.entries(m)) {
        if (typeof v === "string" && merged[k] === undefined) merged[k] = v;
      }
    }
  } catch {
    /* ignore */
  }
  if (typeof process !== "undefined" && process.env) {
    for (const [k, v] of Object.entries(process.env)) {
      if (typeof v === "string" && merged[k] === undefined) merged[k] = v;
    }
  }
  return merged;
}

export interface AppConfig {
  footballDataKey: string | null;
  apiFootballKey: string | null;
  /** "auto" | "football-data" | "api-football" | "seed" */
  provider: string;
  siteUrl: string;
  watchUrl: string;
  brandNameAr: string;
  brandName: string;
  /** Google Search Console verification token (the content value of the meta tag). */
  gscVerification: string | null;
  /** Bing Webmaster verification token (meta tag content value). */
  bingVerification: string | null;
  /** Cloudflare Web Analytics beacon token. Free, cookieless, no consent banner. */
  cfAnalyticsToken: string | null;
  /** Hours a finished day's data stays cached. */
  finishedTtl: number;
  /** Seconds live data stays cached. */
  liveTtl: number;
  /** Seconds upcoming data stays cached. */
  upcomingTtl: number;
}

export function readConfig(): AppConfig {
  const e = bag();
  return {
    footballDataKey: e.FOOTBALL_DATA_KEY || null,
    apiFootballKey: e.API_FOOTBALL_KEY || null,
    provider: (e.DATA_PROVIDER || "auto").toLowerCase(),
    siteUrl: e.PUBLIC_SITE_URL || "https://hrilasport.pages.dev",
    watchUrl: e.PUBLIC_WATCH_URL || "https://hrilasport-watch.pages.dev",
    brandNameAr: e.PUBLIC_BRAND_AR || "هريلا سبورت",
    brandName: e.PUBLIC_BRAND || "HrilaSport",
    gscVerification: e.PUBLIC_GSC_VERIFICATION || null,
    bingVerification: e.PUBLIC_BING_VERIFICATION || null,
    cfAnalyticsToken: e.PUBLIC_CF_ANALYTICS_TOKEN || null,
    finishedTtl: Number(e.TTL_FINISHED || 86400),
    liveTtl: Number(e.TTL_LIVE || 30),
    upcomingTtl: Number(e.TTL_UPCOMING || 300),
  };
}

export function setRuntimeEnv(env: EnvBag): void {
  (globalThis as any).__HRILA_ENV__ = { ...((globalThis as any).__HRILA_ENV__ || {}), ...env };
}
