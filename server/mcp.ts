import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { GraphRuntime } from "./runtime";
import type { ApiMap } from "../shared/contracts";
const runtime = new GraphRuntime();
const server = new McpServer({ name: "cveblast", version: "0.1.0" });
const call = async (operation: keyof ApiMap, input: unknown) => ({
  content: [
    {
      type: "text" as const,
      text: JSON.stringify(await runtime.request(operation, input)),
    },
  ],
});
server.registerTool(
  "get_supply_chain_summary",
  { description: "Summarize the current Relate dependency graph, vulnerability counts, and provenance.", inputSchema: {} },
  () => call("summary", {}),
);
server.registerTool(
  "find_ghost_cve_chains",
  {
    description: "Enumerate bounded transitive vulnerability paths with traversal limits and truncation details.",
    inputSchema: {
      min_depth: z.number().int().min(1).max(16).optional(),
      severity: z
        .enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"])
        .optional(),
    },
  },
  (args) =>
    call("ghost-chains", { minDepth: args.min_depth, severity: args.severity }),
);
server.registerTool(
  "compute_minimal_fix_set",
  {
    description: "Rank direct dependencies using greedy path coverage; results are not globally optimal or verified upgrade recommendations.",
    inputSchema: { max_fixes: z.number().int().min(1).max(50).optional() },
  },
  (args) => call("minimal-fix-set", { maxFixes: args.max_fixes }),
);
server.registerTool(
  "find_bottleneck_packages",
  {
    description: "Rank dependency bottlenecks by fan-in and vulnerability-path exposure in the current graph.",
    inputSchema: { limit: z.number().int().min(1).max(100).optional() },
  },
  (args) => call("bottlenecks", args),
);
server.registerTool(
  "simulate_package_fix",
  {
    description: "Simulate cutting selected package paths; this does not verify that an upgrade fixes vulnerabilities.",
    inputSchema: { package_id: z.string().max(2100) },
  },
  (args) => call("simulate-fix", { packageIds: [args.package_id] }),
);
server.registerTool(
  "explain_package_risk",
  {
    description: "Inspect package instances, upstream and downstream dependencies, and vulnerability-path evidence.",
    inputSchema: { package_name: z.string().min(1).max(214) },
  },
  (args) => call("package-risk", { packageName: args.package_name }),
);
server.registerTool(
  "run_readonly_cypher",
  {
    description: "Run an exact allowlisted read-only Cypher query and verify that the Relate file hash is unchanged.",
    inputSchema: { query: z.string().max(2048) },
  },
  (args) => call("cypher", args),
);
await server.connect(new StdioServerTransport());
