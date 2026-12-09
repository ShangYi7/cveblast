import init, { RelateDb } from "@relate/relate-wasm";
import wasmUrl from "@relate/relate-wasm/relate_bg.wasm?url";
import {
  readGraph,
  writeGraph,
  type GraphQuery,
} from "../../shared/graphStore";
import { analyze, parseInput } from "../../shared/operations";
import { createGraph, type Snapshot } from "../../shared/snapshot";
import { validateReadonlyQuery } from "../../shared/queries";
import type {
  ApiMap,
  SupplyChainGraph,
  CypherQueryResult,
} from "../../shared/contracts";
let db: RelateDb;
let initialized = false;
let queue = Promise.resolve();
let offlineSnapshot: Snapshot | undefined;
interface Envelope {
  rows: Record<string, unknown>[];
  columns: string[];
  error?: unknown;
}
const query: GraphQuery = (text, params) => {
  const result = JSON.parse(
    db.execute(text, JSON.stringify(params ?? {})),
  ) as Envelope;
  if (result.error) throw new Error(JSON.stringify(result.error));
  return result.rows;
};
async function replace(graph: SupplyChainGraph) {
  db.begin();
  try {
    query("MATCH (n) DETACH DELETE n");
    writeGraph(query, graph);
    if (offlineSnapshot)
      query("CREATE (:OfflineSnapshot {payload: $payload})", {
        payload: JSON.stringify(offlineSnapshot),
      });
    db.commit();
  } catch (error) {
    db.rollback();
    throw error;
  }
}
async function ensure() {
  if (initialized) return;
  await init({ module_or_path: wasmUrl });
  db = await RelateDb.open("opfs://cveblast-v1");
  db.setStatementTimeout(5000);
  if (!query("MATCH (p:Project) RETURN p.id AS id").length) {
    const response = await fetch("/demo-graph.json");
    if (!response.ok) throw new Error("DEMO_FETCH_FAILED");
    await replace((await response.json()) as SupplyChainGraph);
  }
  const cached = query(
    "MATCH (s:OfflineSnapshot) RETURN s.payload AS payload",
  )[0];
  if (cached) offlineSnapshot = JSON.parse(String(cached.payload)) as Snapshot;
  else {
    const response = await fetch("/osv-snapshot.json");
    if (!response.ok) throw new Error("SNAPSHOT_FETCH_FAILED");
    offlineSnapshot = (await response.json()) as Snapshot;
    query("CREATE (:OfflineSnapshot {payload: $payload})", {
      payload: JSON.stringify(offlineSnapshot),
    });
  }
  initialized = true;
}
async function hash(text: string) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  ]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}
async function request(operation: keyof ApiMap, input: unknown) {
  await ensure();
  if (operation === "import") {
    const params = parseInput("import", input);
    if (params.mode === "live_osv") throw new Error("LIVE_OSV_NATIVE_REQUIRED");
    if (!offlineSnapshot) throw new Error("SNAPSHOT_UNAVAILABLE");
    const graph = createGraph(params.lockfileText, offlineSnapshot);
    await replace(graph);
    return readGraph(query);
  }
  const graph = readGraph(query);
  if (operation === "cypher") {
    const params = parseInput("cypher", input);
    validateReadonlyQuery(params.query);
    const before = await hash(JSON.stringify(graph));
    const start = performance.now();
    const envelope = JSON.parse(
      db.execute(params.query, null, { readOnly: true }),
    ) as Envelope;
    if (envelope.error) throw new Error(JSON.stringify(envelope.error));
    const after = await hash(JSON.stringify(readGraph(query)));
    if (before !== after) throw new Error("DATABASE_HASH_CHANGED");
    return {
      query: params.query,
      rows: envelope.rows,
      columns: envelope.columns,
      rowCount: envelope.rows.length,
      executionMs: performance.now() - start,
      dbHashBefore: before,
      dbHashAfter: after,
    } satisfies CypherQueryResult;
  }
  return analyze(operation, input, graph, () => {
    throw new Error("UNEXPECTED_CYPHER");
  });
}
globalThis.onmessage = (
  event: MessageEvent<{ id: number; operation: keyof ApiMap; input: unknown }>,
) => {
  const { id, operation, input } = event.data;
  queue = queue.then(async () => {
    try {
      globalThis.postMessage({ id, result: await request(operation, input) });
    } catch (error) {
      globalThis.postMessage({
        id,
        error: error instanceof Error ? error.message : "REQUEST_FAILED",
      });
    }
  });
};
