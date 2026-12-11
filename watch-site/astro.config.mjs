import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const shared = path.resolve(here, "../shared");

// `site` decides every absolute URL this app emits: canonical, og:url, and
// the sitemap. It must be the *watch* origin. It previously read
// PUBLIC_SITE_URL, which is the main site's origin — correct only by accident
// while that variable is unset.
export default defineConfig({
  site: process.env.PUBLIC_WATCH_URL || "https://hrilasport-watch.pages.dev",
  output: "server",
  adapter: cloudflare({
    platformProxy: { enabled: true },
  }),
  trailingSlash: "always",
  build: { format: "directory" },
  compressHTML: true,
  vite: {
    resolve: {
      alias: { "@shared": shared },
    },
    server: {
      fs: { allow: [path.resolve(here, "..")] },
    },
  },
});
