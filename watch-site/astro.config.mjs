import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const shared = path.resolve(here, "../shared");

// https://astro.build/config
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || "https://hrilasport-watch.pages.dev",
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
