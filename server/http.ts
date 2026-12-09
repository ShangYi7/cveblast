import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createServer as createViteServer } from "vite";
import { pathToFileURL } from "node:url";
import { ZodError } from "zod";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { GraphRuntime } from "./runtime";
import { parseSafeJson } from "../shared/parser";
import type { ApiMap } from "../shared/contracts";
const OPERATIONS = new Set([
  "graph",
  "summary",
  "ghost-chains",
  "minimal-fix-set",
  "bottlenecks",
  "severity-matrix",
  "simulate-fix",
  "cypher",
  "package-risk",
  "import",
]);
const ORIGIN = "http://127.0.0.1:8787";
export async function startServer(options: { production?: boolean } = {}) {
  const runtime = new GraphRuntime();
  const vite = options.production
    ? undefined
    : await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: "spa",
      });
  let queue = Promise.resolve();
  async function staticAsset(req: IncomingMessage, res: ServerResponse) {
    try {
      const root = resolve("dist");
      const pathname = decodeURIComponent(
        new URL(req.url ?? "/", ORIGIN).pathname,
      );
      const file = resolve(
        root,
        pathname === "/" ? "index.html" : `.${pathname}`,
      );
      if (!file.startsWith(root + sep)) throw new Error("INVALID_PATH");
      const body = await readFile(file);
      const mime: Record<string, string> = {
        ".html": "text/html; charset=utf-8",
        ".js": "application/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".wasm": "application/wasm",
      };
      res.writeHead(200, {
        "Content-Type": mime[extname(file)] ?? "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  }
  async function api(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      if (req.method !== "POST") {
        res.writeHead(405);
        res.end();
        return;
      }
      if (req.headers["content-type"]?.split(";")[0] !== "application/json")
        throw new Error("CONTENT_TYPE_REQUIRED");
      if (Number(req.headers["content-length"] ?? 0) > 41 * 1024 * 1024)
        throw new Error("BODY_TOO_LARGE");
      const op = req.url?.slice(5);
      if (!op || !OPERATIONS.has(op)) throw new Error("UNKNOWN_OPERATION");
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 41 * 1024 * 1024) throw new Error("BODY_TOO_LARGE");
        chunks.push(bytes);
      }
      const input = parseSafeJson(
        Buffer.concat(chunks).toString("utf8"),
        41 * 1024 * 1024,
      );
      const result = await runtime.request(op as keyof ApiMap, input);
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(result));
    } catch (error) {
      const message =
        error instanceof ZodError
          ? "INVALID_INPUT"
          : error instanceof Error && /^[A-Z_0-9]+$/.test(error.message)
            ? error.message
            : "REQUEST_FAILED";
      res.writeHead(message.includes("TOO_LARGE") ? 413 : 400, {
        "Content-Type": "application/json",
      });
      res.end(JSON.stringify({ error: { code: message, message } }));
    }
  }
  const server = createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Vary", "Origin, Sec-Fetch-Site");
    if (
      req.headers.host !== "127.0.0.1:8787" ||
      (req.headers.origin !== undefined && req.headers.origin !== ORIGIN) ||
      req.headers["sec-fetch-site"] === "cross-site"
    ) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    if (req.url?.startsWith("/api/")) {
      queue = queue.then(() => api(req, res));
      return;
    }
    if (vite) vite.middlewares(req, res);
    else {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; worker-src 'self' blob:",
      );
      void staticAsset(req, res);
    }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(8787, "127.0.0.1", resolve);
  });
  return {
    server,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      await queue;
      await vite?.close();
      await runtime.close();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const service = await startServer({
    production: process.env.NODE_ENV === "production",
  });
  console.log("CVEBlast http://127.0.0.1:8787");
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    service.close().then(
      () => process.exit(0),
      (error) => {
        console.error(error);
        process.exit(1);
      },
    );
  };
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
}
