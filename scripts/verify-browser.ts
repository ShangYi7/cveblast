import { chromium } from "@playwright/test";
import { startServer } from "../server/http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { READONLY_QUERIES, type ApiMap } from "../shared/contracts";
const service = await startServer({ production: true });
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  const context = await browser.newContext({ serviceWorkers: "allow" });
  const page = await context.newPage();
  const errors: string[] = [];
  const external: string[] = [];
  const missing: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() === 404) missing.push(response.url());
  });
  page.on("request", (request) => {
    if (
      !request.url().startsWith("http://127.0.0.1:8787") &&
      !request.url().startsWith("blob:") &&
      !request.url().startsWith("data:")
    )
      external.push(request.url());
  });
  await page.goto("http://127.0.0.1:8787/engine.html");
  assert.equal(
    (await page.request.get("http://127.0.0.1:8787/favicon.svg")).status(),
    200,
  );
  // NOTE: 透過產品公開 client 載入 worker，無測試假圖或替代資料庫。
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();
  const run = async () =>
    page.evaluate(async (query) => {
      const client = window.cveblastEngine;
      const graph = await client.request("graph", {});
      const summary = await client.request("summary", {});
      const ghost = await client.request("ghost-chains", {});
      const fixes = await client.request("minimal-fix-set", { maxFixes: 2 });
      const bottlenecks = await client.request("bottlenecks", { limit: 5 });
      const matrix = await client.request("severity-matrix", {});
      const simulation = await client.request("simulate-fix", {
        packageIds: fixes.candidates.map((candidate) => candidate.packageId),
      });
      const cypher = await client.request("cypher", { query });
      const risk = await client.request("package-risk", {
        packageName: "express",
      });
      return {
        packages: graph.packages.length,
        summary,
        ghost: ghost.chains.length,
        fixes,
        bottlenecks: bottlenecks.packages.length,
        matrix: matrix.cells,
        simulation,
        cypher,
        risk: risk.packages.length,
      };
    }, READONLY_QUERIES[1]);
  const first = await run();
  assert.equal(first.packages, 84);
  assert.equal(first.ghost, 19);
  assert.equal(first.cypher.rows[0].packages, 84);
  assert.equal(first.cypher.dbHashBefore, first.cypher.dbHashAfter);
  await context.setOffline(true);
  await page.reload();
  const offline = await run();
  await mkdir(".verification", { recursive: true });
  await writeFile(
    ".verification/browser-diagnostic.json",
    JSON.stringify({ first, offline, external, missing, errors }, null, 2),
  );
  assert.equal(offline.packages, first.packages);
  assert.equal(offline.ghost, first.ghost);
  assert.equal(offline.fixes.coveredChains, 56);
  assert.deepEqual(external, []);
  assert.deepEqual(missing, []);
  assert.deepEqual(errors, []);
  const imported = await page.evaluate(
    async (text) => {
      const graph = await window.cveblastEngine.request("import", {
        lockfileText: text,
        mode: "offline_snapshot",
      });
      return {
        packages: graph.packages.length,
        coverage: graph.snapshotCoverage,
        receipt: graph.receipt,
      };
    },
    await readFile("sample-data/real-lockfile-sample.json", "utf8"),
  );
  assert.equal(imported.packages, 84);
  assert.equal(imported.coverage.unmatched, 0);
  assert.equal(imported.receipt.requestsSent, 0);
  await page.reload();
  assert.equal((await run()).packages, 84);
  await context.setOffline(false);
  const responses: unknown[] = [];
  for (const operation of [
    "graph",
    "summary",
    "ghost-chains",
    "minimal-fix-set",
    "bottlenecks",
    "severity-matrix",
    "simulate-fix",
    "cypher",
    "package-risk",
  ] as const) {
    const body =
      operation === "simulate-fix"
        ? { packageIds: ["pkg:node_modules/express"] }
        : operation === "cypher"
          ? { query: READONLY_QUERIES[1] }
          : operation === "package-risk"
            ? { packageName: "express" }
            : {};
    const response = await page.request.post(
      `http://127.0.0.1:8787/api/${operation}`,
      { data: body },
    );
    assert.equal(response.status(), 200, await response.text());
    responses.push({
      operation,
      result: (await response.json()) as ApiMap[typeof operation]["response"],
    });
  }
  const forbidden = await page.request.post(
    "http://127.0.0.1:8787/api/summary",
    { headers: { Origin: "https://evil.invalid" }, data: {} },
  );
  assert.equal(forbidden.status(), 403);
  const invalid = await page.request.post(
    "http://127.0.0.1:8787/api/ghost-chains",
    { data: { minDepth: -1 } },
  );
  assert.equal(invalid.status(), 400);
  const call = await page.request.post("http://127.0.0.1:8787/api/cypher", {
    data: { query: "CALL db.labels()" },
  });
  assert.equal(call.status(), 400);
  await mkdir(".verification", { recursive: true });
  await writeFile(
    ".verification/browser.json",
    JSON.stringify(
      { first, offline, external, missing, errors, http: responses },
      null,
      2,
    ),
  );
  await page.screenshot({ path: ".verification/browser.png", fullPage: true });
  const app = await context.newPage();
  const appExternal: string[] = [];
  const appErrors: string[] = [];
  const appMissing: string[] = [];
  app.on("request", (request) => {
    if (
      !request.url().startsWith("http://127.0.0.1:8787") &&
      !request.url().startsWith("blob:") &&
      !request.url().startsWith("data:")
    )
      appExternal.push(request.url());
  });
  app.on("pageerror", (error) => appErrors.push(error.message));
  app.on("response", (response) => {
    if (response.status() === 404) appMissing.push(response.url());
  });
  await app.goto("http://127.0.0.1:8787");
  await app.waitForLoadState("networkidle");
  await app.screenshot({ path: ".verification/app.png", fullPage: true });
  await writeFile(
    ".verification/app.json",
    JSON.stringify(
      {
        external: appExternal,
        errors: appErrors,
        missing: appMissing,
        title: await app.title(),
      },
      null,
      2,
    ),
  );
  assert.deepEqual(appExternal, []);
  assert.deepEqual(appMissing, []);
  assert.deepEqual(appErrors, []);
  console.log(
    "PASS browser WASM OPFS reopen + offline reload + six analyses + favicon + HTTP Origin/input rejection + app zero external requests",
  );
  await context.close();
} finally {
  await browser.close();
  await service.close();
}
