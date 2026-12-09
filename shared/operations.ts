import { z } from "zod";
import type { ApiMap, CypherQueryResult, SupplyChainGraph } from "./contracts";
import {
  bottlenecks,
  ghostChains,
  minimalFixSet,
  packageRisk,
  severityMatrix,
  simulateFix,
  summary,
} from "./analysis";
const empty = z.object({}).strict();
const schemas = {
  graph: empty,
  summary: empty,
  "ghost-chains": z
    .object({
      minDepth: z.number().int().min(1).max(16).optional(),
      severity: z
        .enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"])
        .optional(),
    })
    .strict(),
  "minimal-fix-set": z
    .object({ maxFixes: z.number().int().min(1).max(50).optional() })
    .strict(),
  bottlenecks: z
    .object({ limit: z.number().int().min(1).max(100).optional() })
    .strict(),
  "severity-matrix": empty,
  "simulate-fix": z
    .object({ packageIds: z.array(z.string().max(2100)).max(50) })
    .strict(),
  cypher: z.object({ query: z.string().max(2048) }).strict(),
  "package-risk": z
    .object({ packageName: z.string().min(1).max(214) })
    .strict(),
  import: z
    .object({
      lockfileText: z.string(),
      mode: z.enum(["offline_snapshot", "live_osv"]),
      confirmLiveOsv: z.boolean().optional(),
    })
    .strict(),
};
export function parseInput<K extends keyof ApiMap>(
  operation: K,
  input: unknown,
): ApiMap[K]["request"] {
  return schemas[operation].parse(input) as ApiMap[K]["request"];
}
/** 所有分析入口都需先由後端查詢 Relate，再共用有界演算法。 */
export function analyze<K extends Exclude<keyof ApiMap, "import">>(
  operation: K,
  input: unknown,
  graph: SupplyChainGraph,
  cypher: (query: string) => CypherQueryResult,
): ApiMap[K]["response"] {
  const parsed = parseInput(operation, input);
  let result: unknown;
  switch (operation) {
    case "graph":
      result = graph;
      break;
    case "summary":
      result = summary(graph);
      break;
    case "ghost-chains": {
      const params = parsed as ApiMap["ghost-chains"]["request"];
      result = ghostChains(graph, params.minDepth, params.severity);
      break;
    }
    case "minimal-fix-set":
      result = minimalFixSet(
        graph,
        (parsed as ApiMap["minimal-fix-set"]["request"]).maxFixes,
      );
      break;
    case "bottlenecks":
      result = bottlenecks(
        graph,
        (parsed as ApiMap["bottlenecks"]["request"]).limit,
      );
      break;
    case "severity-matrix":
      result = severityMatrix(graph);
      break;
    case "simulate-fix":
      result = simulateFix(
        graph,
        (parsed as ApiMap["simulate-fix"]["request"]).packageIds,
      );
      break;
    case "package-risk":
      result = packageRisk(
        graph,
        (parsed as ApiMap["package-risk"]["request"]).packageName,
      );
      break;
    case "cypher":
      result = cypher((parsed as ApiMap["cypher"]["request"]).query);
      break;
    default:
      throw new Error("UNKNOWN_OPERATION");
  }
  return result as ApiMap[K]["response"];
}
