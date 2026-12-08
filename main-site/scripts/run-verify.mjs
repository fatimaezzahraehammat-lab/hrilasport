/**
 * Bundles the TypeScript verification script with esbuild (already a dependency
 * of Astro) and runs it, so `shared/` can keep extensionless imports.
 */
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "node_modules", ".cache");
fs.mkdirSync(outDir, { recursive: true });
const outfile = path.join(outDir, "verify-data.mjs");

await build({
  entryPoints: [path.join(root, "scripts", "verify-data.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile,
  logLevel: "error",
  resolveExtensions: [".ts", ".js", ".json", ".mjs"],
});

await import(pathToFileURL(outfile).href);
