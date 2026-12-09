import { z } from "zod";
import type { GraphEdge, PackageNode } from "./contracts";
export const MAX_LOCK_BYTES = 20 * 1024 * 1024;
export const MAX_INSTALL_DEPTH = 64;
export const MAX_PACKAGE_DEPENDENCIES = 1000;
export const MAX_DEPENDENCY_EDGES = 20000;
const packageNamePattern = /^(@[a-zA-Z0-9_.-]+\/)?[a-zA-Z0-9_.-]+$/;

/** 只接受 npm 安裝位置，先限制長度與層數，避免向上解析反覆切割惡意路徑。 */
function validateInstallPath(path: string): void {
  if (path.length > 2048) throw new Error("INVALID_INSTALL_PATH");
  const parts = path.split("/");
  if (parts.some((part) => part === "." || part === ".." || part === ""))
    throw new Error("INVALID_INSTALL_PATH");
  let depth = 0;
  for (let index = 0; index < parts.length;) {
    if (parts[index++] !== "node_modules") throw new Error("INVALID_INSTALL_PATH");
    if (++depth > MAX_INSTALL_DEPTH) throw new Error("INSTALL_PATH_TOO_DEEP");
    const first = parts[index++];
    const name = first?.startsWith("@") ? `${first}/${parts[index++] ?? ""}` : first;
    if (!name || !packageNamePattern.test(name) || name === "." || name === "..")
      throw new Error("INVALID_INSTALL_PATH");
  }
}
const entry = z.object({
  name: z.string().max(214).optional(),
  version: z.string().max(256).optional(),
  dev: z.boolean().optional(),
  link: z.boolean().optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
  optionalDependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
});
const lockSchema = z.object({
  name: z.string().max(256).optional(),
  lockfileVersion: z.union([z.literal(2), z.literal(3)]),
  packages: z.record(z.string(), entry),
});
/** 在 JSON.parse 前掃描結構深度，避免惡意巢狀資料導致後續工具堆疊溢位。 */
export function parseSafeJson(
  text: string,
  maxBytes = MAX_LOCK_BYTES,
): unknown {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw new Error("INPUT_TOO_LARGE");
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (const char of text) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{" || char === "[") {
      if (++depth > 64) throw new Error("JSON_TOO_DEEP");
    } else if (char === "}" || char === "]") depth--;
  }
  const value: unknown = JSON.parse(text);
  const queue: unknown[] = [value];
  let examined = 0;
  while (queue.length) {
    const current = queue.pop();
    if (++examined > 500000) throw new Error("JSON_TOO_COMPLEX");
    if (current && typeof current === "object") {
      for (const [key, child] of Object.entries(current)) {
        if (["__proto__", "constructor", "prototype"].includes(key))
          throw new Error("UNSAFE_KEY");
        queue.push(child);
      }
    }
  }
  return value;
}
export interface ParsedLock {
  name: string;
  lockfileVersion: 2 | 3;
  packages: PackageNode[];
  edges: GraphEdge[];
  unresolved: Array<{ from: string; name: string; range: string }>;
}
/** 依 npm NODE_MODULES_PATHS 向上查找；node_modules 自身不再追加 node_modules。 */
export function resolveDependency(
  from: string,
  name: string,
  installed: Map<string, PackageNode>,
): PackageNode | undefined {
  const parts = from ? from.split("/") : [];
  for (let index = parts.length; index >= 0; index--) {
    if (parts[index - 1] === "node_modules") continue;
    const prefix = parts.slice(0, index).join("/");
    const candidate = installed.get(
      `${prefix ? prefix + "/" : ""}node_modules/${name}`,
    );
    if (candidate) return candidate;
  }
  return undefined;
}
export function parseLockfile(text: string): ParsedLock {
  const lock = lockSchema.parse(parseSafeJson(text));
  const installed = new Map<string, PackageNode>();
  const edges: GraphEdge[] = [];
  const unresolved: ParsedLock["unresolved"] = [];
  const entries = Object.entries(lock.packages);
  if (entries.length > 2001) throw new Error("TOO_MANY_PACKAGES");
  if (!Object.hasOwn(lock.packages, ""))
    throw new Error("ROOT_PACKAGE_REQUIRED");
  for (const [path, value] of entries) {
    // NOTE: 包含非根套件的 dev 宣告，讓未參與建圖的輸入也受到相同資源上限約束。
    const declared = new Set<string>();
    for (const group of [value.dependencies, value.optionalDependencies, value.peerDependencies, value.devDependencies]) {
      for (const name of Object.keys(group ?? {})) {
        declared.add(name);
        if (declared.size > MAX_PACKAGE_DEPENDENCIES) throw new Error("TOO_MANY_DEPENDENCIES");
      }
    }
    if (!path) continue;
    validateInstallPath(path);
    if (value.link) throw new Error("WORKSPACE_LINK_UNSUPPORTED");
    if (!value.version) throw new Error("MISSING_PACKAGE_VERSION");
    const inferred = path.slice(path.lastIndexOf("node_modules/") + 13);
    const name = value.name ?? inferred;
    if (!/^(@[a-zA-Z0-9_.-]+\/)?[a-zA-Z0-9_.-]+$/.test(name))
      throw new Error("INVALID_PACKAGE_NAME");
    installed.set(path, {
      id: `pkg:${path}`,
      name,
      version: value.version,
      installPath: path,
      purl: `pkg:npm/${name}@${value.version}`,
      depth: null,
      isDirect: false,
      isDev: value.dev ?? false,
      isVulnerable: false,
      directCveCount: 0,
      transitiveCveCount: 0,
      maxSeverity: null,
      fanIn: 0,
    });
  }
  for (const [path, value] of entries) {
    const from = path ? installed.get(path)?.id : "project";
    if (!from) continue;
    const dependencies = {
      ...value.dependencies,
      ...value.optionalDependencies,
      ...value.peerDependencies,
      ...(!path ? value.devDependencies : {}),
    };
    for (const [name, range] of Object.entries(dependencies)) {
      if (!/^(@[a-zA-Z0-9_.-]+\/)?[a-zA-Z0-9_.-]+$/.test(name))
        throw new Error("INVALID_DEPENDENCY_NAME");
      const target = resolveDependency(path, name, installed);
      if (!target) {
        unresolved.push({ from, name, range });
        continue;
      }
      edges.push({
        id: `edge:${edges.length}`,
        sourceId: from,
        targetId: target.id,
        kind: path ? "DEPENDS_ON" : "DIRECT_DEP",
        range,
      });
      if (edges.length > MAX_DEPENDENCY_EDGES) throw new Error("TOO_MANY_EDGES");
      if (!path) target.isDirect = true;
    }
  }
  const nodes = new Map([...installed.values()].map((pkg) => [pkg.id, pkg]));
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const list = adjacency.get(edge.sourceId) ?? [];
    list.push(edge.targetId);
    adjacency.set(edge.sourceId, list);
    if (edge.kind === "DEPENDS_ON") nodes.get(edge.targetId)!.fanIn++;
  }
  const queue: Array<[string, number]> = [["project", 0]];
  const seen = new Set(["project"]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const [id, depth] = queue[cursor];
    for (const target of adjacency.get(id) ?? []) {
      if (seen.has(target)) continue;
      seen.add(target);
      nodes.get(target)!.depth = depth + 1;
      queue.push([target, depth + 1]);
    }
  }
  return {
    name: lock.name ?? "Imported project",
    lockfileVersion: lock.lockfileVersion,
    packages: [...installed.values()],
    edges,
    unresolved,
  };
}
