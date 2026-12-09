/** 唯一的產品資料合約；安裝位置是節點身分，不能只用名稱與版本合併。 */
export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";
export type OsvMode = "offline_snapshot" | "live_osv";
export interface ProjectNode {
  id: string;
  name: string;
  lockfileVersion: 2 | 3;
  totalPackages: number;
  totalCves: number;
  scannedAt: string;
  osvMode: OsvMode;
  osvQueriesSent: number;
}
export interface PackageNode {
  id: string;
  name: string;
  version: string;
  installPath: string;
  purl: string;
  depth: number | null;
  isDirect: boolean;
  isDev: boolean;
  isVulnerable: boolean;
  directCveCount: number;
  transitiveCveCount: number;
  maxSeverity: Severity | null;
  fanIn: number;
}
export interface VulnerabilityNode {
  id: string;
  aliases: string[];
  cveId: string | null;
  ghsaId: string | null;
  severity: Severity;
  cvssScore: number | null;
  cvssVectors: string[];
  summary: string;
  fixedIn: string | null;
  publishedAt: string | null;
  sourceUrl: string;
}
export interface GraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  kind: "DIRECT_DEP" | "DEPENDS_ON" | "AFFECTED_BY";
  range?: string;
  fixedIn?: string | null;
}
export interface QueryReceipt {
  mode: OsvMode;
  queriesSent: number;
  requestsSent: number;
  payloadSha256: string | null;
  fetchedAt: string;
  sources: Array<{ url: string; sha256: string }>;
  coveredPackageVersions: string[];
}
export interface SupplyChainGraph {
  project: ProjectNode;
  packages: PackageNode[];
  vulnerabilities: VulnerabilityNode[];
  edges: GraphEdge[];
  receipt: QueryReceipt;
  unresolved: Array<{ from: string; name: string; range: string }>;
  snapshotCoverage: { matched: number; unmatched: number };
}
export interface PathLimits {
  maxDepth: number;
  maxPaths: number;
  maxExpansions: number;
}
export interface PathReport {
  limits: PathLimits;
  truncated: boolean;
  reasons: string[];
  expansions: number;
  cyclesSkipped: number;
}
export interface GhostChainItem {
  id: string;
  cveId: string | null;
  vulnerabilityId: string;
  severity: Severity;
  cvssScore: number | null;
  hops: number;
  packageDepth: number;
  nodeIds: string[];
  edgeIds: string[];
  packagePathLabels: string[];
  fixedIn: string | null;
}
export interface GhostChainsResult {
  chains: GhostChainItem[];
  report: PathReport;
}
export interface MinimalFixCandidate {
  packageId: string;
  packageName: string;
  currentVersion: string;
  recommendedVersion: string | null;
  strategy: "cut_direct_path";
  eliminatesCveIds: string[];
  eliminatesChainCount: number;
  coveragePercent: number;
}
export interface MinimalFixResult {
  algorithm: "greedy-set-cover";
  optimal: false;
  candidates: MinimalFixCandidate[];
  coveredChains: number;
  totalChains: number;
  coveragePercent: number;
  disclaimer: string;
  report: PathReport;
}
export interface BottleneckPackage {
  packageId: string;
  packageName: string;
  version: string;
  depth: number | null;
  fanIn: number;
  exposedCveCount: number;
  maxSeverity: Severity | null;
  blastRadiusScore: number;
}
export interface SeverityDepthCell {
  severity: Severity;
  depthBucket: "L1" | "L2" | "L3" | "L4+" | "UNREACHABLE";
  count: number;
  vulnerabilityIds: string[];
  nodeIds: string[];
}
export interface SimulationResult {
  appliedPackageIds: string[];
  neutralizedCveIds: string[];
  remainingCveIds: string[];
  neutralizedEdgeIds: string[];
  remainingVulnEdgeIds: string[];
  removedChainIds: string[];
  remainingChainIds: string[];
  reductionPercent: number;
  suggestedOverridesJson: null;
  disclaimer: string;
  report: PathReport;
}
export interface CypherQueryResult {
  query: string;
  columns: string[];
  rows: Record<string, unknown>[];
  executionMs: number;
  rowCount: number;
  dbHashBefore: string;
  dbHashAfter: string;
}
export interface SupplyChainSummary {
  packages: number;
  dependencyEdges: number;
  vulnerabilities: number;
  cves: number;
  ghsas: number;
  ghostChains: number;
  ghostVulnerabilities: number;
  criticalHigh: number;
  report: PathReport;
  receipt: QueryReceipt;
}
export interface PackageRisk {
  packages: PackageNode[];
  upstream: GraphEdge[];
  downstream: GraphEdge[];
  vulnerabilities: VulnerabilityNode[];
  chains: GhostChainItem[];
  report: PathReport;
}
export interface ImportRequest {
  lockfileText: string;
  mode: OsvMode;
  confirmLiveOsv?: boolean;
}
export interface ApiMap {
  graph: { request: Record<string, never>; response: SupplyChainGraph };
  summary: { request: Record<string, never>; response: SupplyChainSummary };
  "ghost-chains": {
    request: { minDepth?: number; severity?: Severity };
    response: GhostChainsResult;
  };
  "minimal-fix-set": {
    request: { maxFixes?: number };
    response: MinimalFixResult;
  };
  bottlenecks: {
    request: { limit?: number };
    response: { packages: BottleneckPackage[]; report: PathReport };
  };
  "severity-matrix": {
    request: Record<string, never>;
    response: { cells: SeverityDepthCell[] };
  };
  "simulate-fix": {
    request: { packageIds: string[] };
    response: SimulationResult;
  };
  cypher: { request: { query: string }; response: CypherQueryResult };
  "package-risk": { request: { packageName: string }; response: PackageRisk };
  import: { request: ImportRequest; response: SupplyChainGraph };
}
export interface ApiError {
  error: { code: string; message: string };
}
export const READONLY_QUERIES = [
  "MATCH (p:Package) RETURN p.name AS name, p.version AS version LIMIT 100",
  "MATCH (p:Package) RETURN count(p) AS packages",
  "MATCH (v:Vulnerability) RETURN v.id AS id, v.severity AS severity LIMIT 100",
  "MATCH (a:Package)-[:DEPENDS_ON]->(b:Package) RETURN a.name AS source, b.name AS target LIMIT 100",
] as const;
