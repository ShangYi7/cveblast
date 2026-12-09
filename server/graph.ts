import { Database } from "@relate/relate";
import { readFileSync } from "node:fs";
import type { SupplyChainGraph, CypherQueryResult } from "../shared/contracts";
import { readGraph, writeGraph } from "../shared/graphStore";
import { validateReadonlyQuery } from "../shared/queries";
import { sha256 } from "./osv";
export const DEMO_DB = "data/cveblast-demo.rl";
export function persistGraph(path: string, graph: SupplyChainGraph): void {
  const db = Database.open(path);
  const conn = db.connect();
  try {
    conn.begin();
    writeGraph((query, params) => conn.query(query, params).rows, graph);
    conn.commit();
    db.checkpoint();
  } catch (error) {
    try {
      conn.rollback();
    } catch {
      /* NOTE: 保留原始失敗，不讓回滾錯誤蓋掉。 */
    }
    throw error;
  } finally {
    conn.close();
    db.close();
  }
}
export function loadGraph(path = DEMO_DB): SupplyChainGraph {
  const db = Database.open(path, { readOnly: true });
  const conn = db.connect();
  try {
    return readGraph((query, params) => conn.query(query, params).rows);
  } finally {
    conn.close();
    db.close();
  }
}
export function readonlyCypher(
  query: string,
  path = DEMO_DB,
): CypherQueryResult {
  validateReadonlyQuery(query);
  const before = sha256(readFileSync(path));
  const start = performance.now();
  const db = Database.open(path, { readOnly: true });
  const conn = db.connect();
  let rows: Record<string, unknown>[];
  let columns: string[];
  try {
    const result = conn.query(query);
    rows = result.rows;
    columns = result.columns;
  } finally {
    conn.close();
    db.close();
  }
  const after = sha256(readFileSync(path));
  if (before !== after) throw new Error("DATABASE_HASH_CHANGED");
  return {
    query,
    columns,
    rows,
    executionMs: performance.now() - start,
    rowCount: rows.length,
    dbHashBefore: before,
    dbHashAfter: after,
  };
}
