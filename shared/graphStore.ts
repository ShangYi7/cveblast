import type { SupplyChainGraph } from "./contracts";
export interface GraphQuery {
  (
    query: string,
    params?: Record<string, string | number | boolean | null>,
  ): Record<string, unknown>[];
}
/** 屬性與 JSON 原文同時保存；JSON 保留 nullable 與陣列型別，關係仍是實體圖邊。 */
export function writeGraph(query: GraphQuery, graph: SupplyChainGraph): void {
  const createNode = (
    label: "Project" | "Package" | "Vulnerability" | "ImportMeta",
    properties: Record<string, string | number | boolean | null>,
  ) =>
    query(
      `CREATE (n:${label} {${Object.keys(properties)
        .map((key) => `${key}: $${key}`)
        .join(", ")}})`,
      properties,
    );
  createNode("Project", {
    id: graph.project.id,
    name: graph.project.name,
    lockfile_version: graph.project.lockfileVersion,
    total_packages: graph.project.totalPackages,
    total_cves: graph.project.totalCves,
    scanned_at: graph.project.scannedAt,
    payload: JSON.stringify(graph.project),
  });
  for (const pkg of graph.packages)
    createNode("Package", {
      id: pkg.id,
      name: pkg.name,
      version: pkg.version,
      depth: pkg.depth,
      purl: pkg.purl,
      is_direct: pkg.isDirect,
      is_dev: pkg.isDev,
      is_vulnerable: pkg.isVulnerable,
      direct_cve_count: pkg.directCveCount,
      transitive_cve_count: pkg.transitiveCveCount,
      max_severity: pkg.maxSeverity,
      fan_in: pkg.fanIn,
      payload: JSON.stringify(pkg),
    });
  for (const vuln of graph.vulnerabilities)
    createNode("Vulnerability", {
      id: vuln.id,
      cve_id: vuln.cveId,
      ghsa_id: vuln.ghsaId,
      severity: vuln.severity,
      cvss_score: vuln.cvssScore,
      fixed_in: vuln.fixedIn,
      summary: vuln.summary,
      published_at: vuln.publishedAt,
      source_url: vuln.sourceUrl,
      payload: JSON.stringify(vuln),
    });
  for (const edge of graph.edges)
    query(
      `MATCH (a {id: $source}), (b {id: $target}) CREATE (a)-[:${edge.kind} {range: $range, fixed_in: $fixed, payload: $payload}]->(b)`,
      {
        source: edge.sourceId,
        target: edge.targetId,
        range: edge.range ?? null,
        fixed: edge.fixedIn ?? null,
        payload: JSON.stringify(edge),
      },
    );
  const metadata = {
    receipt: graph.receipt,
    unresolved: graph.unresolved,
    snapshotCoverage: graph.snapshotCoverage,
  };
  createNode("ImportMeta", {
    id: "import",
    source_name: "npm-lockfile",
    osv_mode: graph.receipt.mode,
    created_at: graph.project.scannedAt,
    payload: JSON.stringify(metadata),
  });
}
export function readGraph(query: GraphQuery): SupplyChainGraph {
  const values = <T>(label: string): T[] =>
    query(`MATCH (n:${label}) RETURN n.payload AS payload`).map(
      (row) => JSON.parse(String(row.payload)) as T,
    );
  const metadata =
    values<
      Pick<SupplyChainGraph, "receipt" | "unresolved" | "snapshotCoverage">
    >("ImportMeta")[0];
  if (!metadata) throw new Error("GRAPH_NOT_IMPORTED");
  return {
    project: values<SupplyChainGraph["project"]>("Project")[0],
    packages: values<SupplyChainGraph["packages"][number]>("Package"),
    vulnerabilities:
      values<SupplyChainGraph["vulnerabilities"][number]>("Vulnerability"),
    edges: query("MATCH (a)-[r]->(b) RETURN r.payload AS payload").map(
      (row) =>
        JSON.parse(String(row.payload)) as SupplyChainGraph["edges"][number],
    ),
    ...metadata,
  };
}
