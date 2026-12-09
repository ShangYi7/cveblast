import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { READONLY_QUERIES } from "../shared/contracts";
const client = new Client({ name: "cveblast-verification", version: "1.0.0" });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["--import", "tsx", "server/mcp.ts"],
  cwd: process.cwd(),
  stderr: "pipe",
});
const results: unknown[] = [];
try {
  await client.connect(transport);
  const list = await client.listTools();
  assert.equal(list.tools.length, 7);
  const cases: [string, Record<string, unknown>][] = [
    ["get_supply_chain_summary", {}],
    ["find_ghost_cve_chains", { min_depth: 2 }],
    ["compute_minimal_fix_set", { max_fixes: 2 }],
    ["find_bottleneck_packages", { limit: 5 }],
    ["simulate_package_fix", { package_id: "pkg:node_modules/express" }],
    ["explain_package_risk", { package_name: "express" }],
    ["run_readonly_cypher", { query: READONLY_QUERIES[1] }],
  ];
  for (const [name, args] of cases) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result));
    results.push({ name, result });
  }
  const rejected = await client.callTool({
    name: "run_readonly_cypher",
    arguments: { query: "CALL db.labels()" },
  });
  assert.equal(rejected.isError, true);
  results.push({ name: "rejected-call", result: rejected });
  await mkdir(".verification", { recursive: true });
  await writeFile(".verification/mcp.json", JSON.stringify(results, null, 2));
  console.log("PASS seven MCP tools + rejected CALL");
} finally {
  await client.close();
  await transport.close();
}
