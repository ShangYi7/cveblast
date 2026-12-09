import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "@relate/relate";
import { parseLockfile, parseSafeJson, MAX_LOCK_BYTES } from "../shared/parser";
import { createGraph, type Snapshot } from "../shared/snapshot";
import {
  enumerateChains,
  ghostChains,
  minimalFixSet,
  simulateFix,
  severityMatrix,
} from "../shared/analysis";
import { loadGraph, persistGraph, readonlyCypher } from "../server/graph";
import { READONLY_QUERIES } from "../shared/contracts";
import { fetchOsv, sha256 } from "../server/osv";
import { GraphRuntime } from "../server/runtime";
const lock = readFileSync("sample-data/real-lockfile-sample.json", "utf8");
const snapshot = JSON.parse(
  readFileSync("public/osv-snapshot.json", "utf8"),
) as Snapshot;
const fixture = (version: 2 | 3) =>
  JSON.stringify({
    lockfileVersion: version,
    packages: {
      "": { dependencies: { a: "1", missing: "1" } },
      "node_modules/a": { version: "1", dependencies: { b: "2", c: "1" } },
      "node_modules/b": { version: "1" },
      "node_modules/a/node_modules/b": {
        version: "2",
        dependencies: { a: "1" },
      },
      "node_modules/c": { version: "1" },
    },
  });
for (const version of [2, 3] as const)
  test(`npm v${version} 安裝位置、向上查找、缺邊與循環`, () => {
    const graph = parseLockfile(fixture(version));
    assert.equal(graph.packages.length, 4);
    assert.equal(graph.unresolved.length, 1);
    assert.ok(
      graph.edges.some(
        (edge) =>
          edge.sourceId === "pkg:node_modules/a" &&
          edge.targetId === "pkg:node_modules/a/node_modules/b",
      ),
    );
    assert.ok(
      graph.edges.some(
        (edge) =>
          edge.sourceId === "pkg:node_modules/a/node_modules/b" &&
          edge.targetId === "pkg:node_modules/a",
      ),
    );
    assert.ok(
      !graph.edges.some(
        (edge) =>
          edge.sourceId === "pkg:node_modules/a" &&
          edge.targetId === "pkg:node_modules/b",
      ),
    );
    assert.equal(
      graph.packages.find((pkg) => pkg.installPath === "node_modules/b")?.depth,
      null,
    );
  });
test("真實 npm 產生的 v2/v3 套件與邊完全相同", () => {
  const v2 = parseLockfile(
    readFileSync("sample-data/real-lockfile-v2-sample.json", "utf8"),
  );
  const v3 = parseLockfile(lock);
  assert.equal(v2.lockfileVersion, 2);
  assert.deepEqual(v2.packages, v3.packages);
  assert.deepEqual(v2.edges, v3.edges);
});
test("拒絕超大、惡意深度、原型污染、非法版本與 workspace link", () => {
  assert.throws(
    () => parseSafeJson(" ".repeat(MAX_LOCK_BYTES + 1)),
    /INPUT_TOO_LARGE/,
  );
  assert.throws(
    () => parseSafeJson("[".repeat(65) + "0" + "]".repeat(65)),
    /JSON_TOO_DEEP/,
  );
  for (const key of ["__proto__", "constructor", "prototype"])
    assert.throws(() => parseSafeJson(`{"${key}":{}}`), /UNSAFE_KEY/);
  assert.throws(() => parseLockfile('{"lockfileVersion":1,"packages":{}}'));
  assert.throws(
    () =>
      parseLockfile(
        '{"lockfileVersion":3,"packages":{"":{},"node_modules/a":{"link":true}}}',
      ),
    /WORKSPACE_LINK_UNSUPPORTED/,
  );
});
test("OSV 同意在網路之前驗證，離線匯入與分析零外連", async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    throw new Error("NETWORK_FORBIDDEN");
  };
  const runtime = new GraphRuntime();
  try {
    await assert.rejects(() => fetchOsv([], false), /CONFIRMATION_REQUIRED/);
    const graph = await runtime.request("import", {
      lockfileText: lock,
      mode: "offline_snapshot",
    });
    assert.equal(graph.packages.length, 84);
    assert.equal(graph.receipt.requestsSent, 0);
    assert.equal((await runtime.request("summary", {})).packages, 84);
    assert.equal(requests, 0);
  } finally {
    globalThis.fetch = original;
    await runtime.close();
  }
});
test("真實快照來源 hash 與 querybatch 對應全文", () => {
  const manifest = JSON.parse(
    readFileSync("sample-data/sources.json", "utf8"),
  ) as { sources: Array<{ file: string; sha256: string }> };
  for (const source of manifest.sources)
    assert.equal(
      sha256(readFileSync(`sample-data/${source.file}`)),
      source.sha256,
    );
  const recordIds = new Set(snapshot.records.map((record) => record.id));
  for (const ids of Object.values(snapshot.matches))
    for (const id of ids) assert.ok(recordIds.has(id));
});
test("CVE/GHSA aliases 去重及缺分數／修復版本不補造", () => {
  const custom: Snapshot = {
    records: [
      { id: "GHSA-demo", aliases: ["CVE-2000-0001"], affected: [] },
      { id: "CVE-2000-0001", aliases: ["GHSA-demo"], affected: [] },
    ],
    matches: { "a@1": ["GHSA-demo", "CVE-2000-0001"] },
    receipt: snapshot.receipt,
  };
  const graph = createGraph(fixture(3), custom);
  assert.equal(graph.vulnerabilities.length, 1);
  assert.equal(
    graph.edges.filter((edge) => edge.kind === "AFFECTED_BY").length,
    1,
  );
  assert.equal(graph.vulnerabilities[0].cvssScore, null);
  assert.equal(graph.vulnerabilities[0].fixedIn, null);
  assert.equal(graph.vulnerabilities[0].severity, "UNKNOWN");
});
test("真實 Native 重開、多跳邊與唯讀查詢前後 hash", () => {
  const graph = loadGraph();
  assert.equal(graph.packages.length, 84);
  assert.equal(graph.vulnerabilities.length, 81);
  assert.equal(
    graph.edges.filter((edge) => edge.kind === "DEPENDS_ON").length,
    123,
  );
  const result = readonlyCypher(READONLY_QUERIES[1]);
  assert.equal(result.rows[0].packages, 84);
  assert.equal(result.dbHashBefore, result.dbHashAfter);
  for (const attack of [
    "CALL db.labels()",
    "CREATE (:X)",
    READONLY_QUERIES[1] + "; CREATE (:X)",
    "/* ok */ " + READONLY_QUERIES[1],
    READONLY_QUERIES[1] + " UNION RETURN 1",
    "match (p:Package) RETURN count(p) AS packages",
  ])
    assert.throws(() => readonlyCypher(attack), /CYPHER_NOT_ALLOWLISTED/);
  const db = Database.open("data/cveblast-demo.rl", { readOnly: true });
  const conn = db.connect();
  try {
    assert.throws(() => conn.query("CREATE (:X)"));
    const rows = conn.query(
      "MATCH (a:Package)-[:DEPENDS_ON]->(b:Package)-[:AFFECTED_BY]->(v:Vulnerability) RETURN count(v) AS count",
    ).rows;
    assert.ok(Number(rows[0].count) > 0);
  } finally {
    conn.close();
    db.close();
  }
});
test("循環安全與深度／展開／路徑截斷必須可見", () => {
  const graph = createGraph(fixture(3), snapshot);
  graph.edges.push({
    id: "test-vuln",
    sourceId: "pkg:node_modules/a/node_modules/b",
    targetId: "vuln",
    kind: "AFFECTED_BY",
  });
  graph.vulnerabilities.push({
    id: "vuln",
    aliases: [],
    cveId: null,
    ghsaId: null,
    severity: "UNKNOWN",
    cvssScore: null,
    cvssVectors: [],
    summary: "",
    fixedIn: null,
    publishedAt: null,
    sourceUrl: "",
  });
  assert.equal(enumerateChains(graph).chains.length, 1);
  assert.ok(enumerateChains(graph).report.cyclesSkipped > 0);
  assert.ok(
    enumerateChains(graph, {
      maxDepth: 1,
      maxPaths: 10,
      maxExpansions: 100,
    }).report.reasons.includes("MAX_DEPTH"),
  );
  assert.ok(
    enumerateChains(graph, { maxDepth: 16, maxPaths: 1, maxExpansions: 100 })
      .report.truncated,
  );
  assert.ok(
    enumerateChains(graph, {
      maxDepth: 16,
      maxPaths: 100,
      maxExpansions: 1,
    }).report.reasons.includes("MAX_EXPANSIONS"),
  );
});
test("Greedy 數量、模擬保留交叉路徑與矩陣 incidence 一致", () => {
  const graph = loadGraph();
  const chains = enumerateChains(graph);
  assert.equal(chains.chains.length, 87);
  assert.equal(ghostChains(graph).chains.length, 19);
  const fixes = minimalFixSet(graph, 2);
  assert.equal(fixes.optimal, false);
  assert.equal(fixes.coveredChains, 56);
  assert.deepEqual(
    fixes.candidates.map((c) => c.packageName),
    ["tar", "axios"],
  );
  assert.ok(fixes.candidates.every((c) => c.recommendedVersion === null));
  const simulation = simulateFix(
    graph,
    fixes.candidates.map((c) => c.packageId),
  );
  assert.equal(simulation.removedChainIds.length, 56);
  assert.equal(simulation.remainingChainIds.length, 31);
  assert.ok(
    !simulation.neutralizedCveIds.some((id) =>
      simulation.remainingCveIds.includes(id),
    ),
  );
  assert.equal(
    severityMatrix(graph).cells.reduce((count, cell) => count + cell.count, 0),
    graph.edges.filter((edge) => edge.kind === "AFFECTED_BY").length,
  );
});
test("持久化使用新路徑，獨立檔案重開得到真實資料", () => {
  const directory = mkdtempSync(join(tmpdir(), "cveblast-test-"));
  try {
    const path = join(directory, "test.rl");
    persistGraph(path, createGraph(fixture(3), snapshot));
    assert.equal(loadGraph(path).packages.length, 4);
  } finally {
    rmSync(directory, { recursive: true });
  }
});
test("OSV querybatch 只有 ID 時以 GET 取得全文，payload 不含本機內容", async () => {
  const original = globalThis.fetch;
  const requests: Array<{ url: string; body?: string }> = [];
  globalThis.fetch = async (url, options) => {
    requests.push({
      url: String(url),
      body: options?.body ? String(options.body) : undefined,
    });
    if (String(url).endsWith("querybatch"))
      return new Response(
        JSON.stringify({ results: [{ vulns: [{ id: "GHSA-test" }] }] }),
      );
    return new Response(
      JSON.stringify({
        id: "GHSA-test",
        aliases: ["CVE-2000-0002"],
        summary: "公開測試漏洞",
      }),
    );
  };
  try {
    const pkg = parseLockfile(
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { dependencies: { a: "1" } },
          "node_modules/a": { version: "1" },
        },
      }),
    ).packages;
    const fetched = await fetchOsv(pkg, true);
    assert.equal(fetched.snapshot.records[0].summary, "公開測試漏洞");
    assert.equal(fetched.snapshot.receipt.requestsSent, 2);
    assert.equal(requests[1].url, "https://api.osv.dev/v1/vulns/GHSA-test");
    assert.deepEqual(JSON.parse(requests[0].body!), {
      queries: [{ package: { name: "a", ecosystem: "npm" }, version: "1" }],
    });
  } finally {
    globalThis.fetch = original;
  }
});
test("多個直接依賴共用漏洞時，切掉一條路徑不能宣稱漏洞消失", () => {
  const text = JSON.stringify({
    lockfileVersion: 3,
    packages: {
      "": { dependencies: { a: "1", b: "1" } },
      "node_modules/a": { version: "1", dependencies: { c: "1" } },
      "node_modules/b": { version: "1", dependencies: { c: "1" } },
      "node_modules/c": { version: "1" },
    },
  });
  const graph = createGraph(text, {
    records: [{ id: "GHSA-shared" }],
    matches: { "c@1": ["GHSA-shared"] },
    receipt: snapshot.receipt,
  });
  const one = minimalFixSet(graph, 1);
  assert.equal(one.coveredChains, 1);
  assert.deepEqual(one.candidates[0].eliminatesCveIds, []);
  assert.deepEqual(
    simulateFix(graph, [one.candidates[0].packageId]).neutralizedCveIds,
    [],
  );
  assert.deepEqual(
    simulateFix(
      graph,
      graph.packages.filter((pkg) => pkg.isDirect).map((pkg) => pkg.id),
    ).neutralizedCveIds,
    ["GHSA-shared"],
  );
});
