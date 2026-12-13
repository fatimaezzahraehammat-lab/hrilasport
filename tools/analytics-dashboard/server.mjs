// Local-only analytics dashboard server for iptvn.site.
//
// Serves index.html and proxies Cloudflare GraphQL (Web Analytics / RUM)
// requests server-side, because browsers cannot call api.cloudflare.com
// directly due to CORS. Binds to 127.0.0.1 only — nothing is exposed.
//
// Token resolution order:
//   1. CF_API_TOKEN environment variable
//   2. .token file next to this script (gitignored, local only)
//   3. x-cf-token header sent by the dashboard UI (stored in localStorage)
//
// Run:  node server.mjs   ->   http://127.0.0.1:8787

import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = "127.0.0.1";
const CF_API = "https://api.cloudflare.com/client/v4/graphql";

const tokenFile = join(here, ".token");
const fileToken = existsSync(tokenFile) ? readFileSync(tokenFile, "utf8").trim() : "";

function resolveToken(req) {
  return process.env.CF_API_TOKEN || fileToken || req.headers["x-cf-token"] || "";
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, x-cf-token",
    "access-control-allow-methods": "GET, POST, OPTIONS",
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type, x-cf-token",
      "access-control-allow-methods": "GET, POST, OPTIONS",
    });
    return res.end();
  }

  if (url.pathname === "/health") {
    return sendJson(res, 200, { ok: true, hasToken: Boolean(resolveToken(req)) });
  }

  if (url.pathname === "/" || url.pathname === "/index.html") {
    try {
      const html = readFileSync(join(here, "index.html"), "utf8");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(html);
    } catch {
      return sendJson(res, 500, { error: "index.html missing next to server.mjs" });
    }
  }

  if (url.pathname === "/api/graphql" && req.method === "POST") {
    const token = resolveToken(req);
    if (!token) {
      return sendJson(res, 401, {
        errors: [
          {
            message:
              "No Cloudflare API token configured. Put it in tools/analytics-dashboard/.token, set CF_API_TOKEN, or paste it in the dashboard Settings panel.",
          },
        ],
      });
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", async () => {
      let payload;
      try {
        payload = JSON.parse(raw || "{}");
      } catch {
        return sendJson(res, 400, { errors: [{ message: "Invalid JSON body" }] });
      }
      try {
        const cfRes = await fetch(CF_API, {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ query: payload.query }),
        });
        const text = await cfRes.text();
        res.writeHead(cfRes.status, {
          "content-type": "application/json; charset=utf-8",
          "access-control-allow-origin": "*",
        });
        return res.end(text);
      } catch (e) {
        return sendJson(res, 502, { errors: [{ message: `Proxy fetch failed: ${e.message}` }] });
      }
    });
    return;
  }

  return sendJson(res, 404, { error: "not found" });
});

server.listen(PORT, HOST, () => {
  console.log(`iptvn.site analytics dashboard: http://${HOST}:${PORT}`);
  console.log(`Token source: ${process.env.CF_API_TOKEN ? "env CF_API_TOKEN" : fileToken ? ".token file" : "dashboard UI / not set"}`);
});
