import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { parseLockfile } from "../shared/parser";

type Entry = {
  version?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const lockfile = (packages: Record<string, Entry>): string =>
  JSON.stringify({ lockfileVersion: 3, packages: { "": {}, ...packages } });
const dependencies = (count: number, prefix = "p"): Record<string, string> =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i}`, "1"]));

test("安裝位置限制在 64 層，並接受 scope 與正常向上解析", () => {
  const path = Array(64).fill("node_modules/a").join("/");
  assert.equal(parseLockfile(lockfile({ [path]: { version: "1", dependencies: { missing: "1" } } })).unresolved.length, 1);
  assert.throws(() => parseLockfile(lockfile({ [`${path}/node_modules/a`]: { version: "1" } })), /INSTALL_PATH_TOO_DEEP/);
  const graph = parseLockfile(lockfile({
    "": { dependencies: { "@scope/a": "1" } },
    "node_modules/@scope/a": { version: "1", dependencies: { b: "1" } },
    "node_modules/b": { version: "1" },
  }));
  assert.equal(graph.edges.length, 2);
});

test("拒絕非 npm 安裝格式與惡意片段", () => {
  for (const path of ["a/b", "node_modules", "node_modules/", "node_modules/@scope", "node_modules/a/extra", "node_modules/../a", "node_modules/@scope/..", "node_modules/a\\b", "a/".repeat(900) + "a"])
    assert.throws(() => parseLockfile(lockfile({ [path]: { version: "1" } })), /INVALID_INSTALL_PATH/);
});

test("每套件 1000 項相異依賴邊界涵蓋合併欄位、根與非根 dev 宣告", () => {
  const thousand = dependencies(1000);
  assert.equal(parseLockfile(lockfile({ "": { dependencies: thousand, peerDependencies: thousand } })).unresolved.length, 1000);
  assert.throws(() => parseLockfile(lockfile({ "": { dependencies: thousand, optionalDependencies: { extra: "1" } } })), /TOO_MANY_DEPENDENCIES/);
  assert.throws(() => parseLockfile(lockfile({ "node_modules/a": { version: "1", devDependencies: dependencies(1001) } })), /TOO_MANY_DEPENDENCIES/);
});

test("20000 邊可建圖，20001 邊立即拒絕且不走到後續非法宣告", () => {
  const deps = dependencies(1000);
  const packages: Record<string, Entry> = {};
  for (const name of Object.keys(deps)) packages[`node_modules/${name}`] = { version: "1" };
  for (let i = 0; i < 20; i++) packages[`node_modules/source${i}`] = { version: "1", dependencies: deps };
  assert.equal(parseLockfile(lockfile(packages)).edges.length, 20000);
  packages["node_modules/overflow"] = { version: "1", dependencies: { p0: "1", "invalid/name": "1" } };
  assert.throws(() => parseLockfile(lockfile(packages)), /TOO_MANY_EDGES/);
});

test("惡意深段數路徑在獨立程序限時拒絕，避免測試執行緒永久卡死", () => {
  // NOTE: 同步 CPU 卡死不能由同執行緒 timeout 中斷，必須由父程序強制限制子程序時間。
  const script = `
    import { parseLockfile } from './shared/parser.ts';
    import assert from 'node:assert/strict';
    const dependencies = Object.fromEntries(Array.from({length: 1000}, (_, i) => ['missing'+i, '1']));
    const paths = ['a/'.repeat(900)+'a', Array(65).fill('node_modules/a').join('/')];
    const elapsed = [];
    for (const path of paths) {
      const text = JSON.stringify({lockfileVersion:3,packages:{'':{},[path]:{version:'1',dependencies}}});
      const start = performance.now();
      assert.throws(() => parseLockfile(text), /INVALID_INSTALL_PATH|INSTALL_PATH_TOO_DEEP/);
      elapsed.push(Number((performance.now()-start).toFixed(3)));
    }
    console.log(JSON.stringify({invalidSegmentsMs:elapsed[0],tooDeepMs:elapsed[1]}));
  `;
  const output = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8", timeout: 5000 });
  const timings = JSON.parse(output) as { invalidSegmentsMs: number; tooDeepMs: number };
  assert.ok(timings.invalidSegmentsMs < 1000 && timings.tooDeepMs < 1000);
  console.log("M1 惡意路徑實測（毫秒）", timings);
});
