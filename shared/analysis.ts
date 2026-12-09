import type {
  SupplyChainGraph,
  GhostChainsResult,
  PathLimits,
  MinimalFixResult,
  SimulationResult,
  SeverityDepthCell,
  BottleneckPackage,
  SupplyChainSummary,
  PackageRisk,
  Severity,
} from "./contracts";
export const PATH_LIMITS: PathLimits = {
  maxDepth: 16,
  maxPaths: 10000,
  maxExpansions: 50000,
};
export const SIMULATION_NOTICE =
  "Path-cut simulation only; this does not prove an upgrade fixes vulnerabilities. Rescan a new lockfile to verify. Truncated results cover enumerated paths only.";
/** 呼叫端提供從 Relate 查回的圖；用顯式堆疊列舉簡單路徑，避免循環與無界展開。 */
export function enumerateChains(
  graph: SupplyChainGraph,
  limits: PathLimits = PATH_LIMITS,
): GhostChainsResult {
  const packages = new Map(graph.packages.map((pkg) => [pkg.id, pkg]));
  const vulns = new Map(graph.vulnerabilities.map((v) => [v.id, v]));
  const adjacency = new Map<string, typeof graph.edges>();
  for (const edge of [...graph.edges].sort((a, b) =>
    a.id.localeCompare(b.id),
  )) {
    const list = adjacency.get(edge.sourceId) ?? [];
    list.push(edge);
    adjacency.set(edge.sourceId, list);
  }
  const chains: GhostChainsResult["chains"] = [];
  const report: GhostChainsResult["report"] = {
    limits,
    truncated: false,
    reasons: [],
    expansions: 0,
    cyclesSkipped: 0,
  };
  const reasons = new Set<string>();
  const stack = [
    { id: graph.project.id, nodes: [graph.project.id], edges: [] as string[] },
  ];
  while (stack.length) {
    if (report.expansions >= limits.maxExpansions) {
      reasons.add("MAX_EXPANSIONS");
      break;
    }
    const path = stack.pop()!;
    report.expansions++;
    for (const edge of adjacency.get(path.id) ?? []) {
      if (path.nodes.includes(edge.targetId)) {
        report.cyclesSkipped++;
        continue;
      }
      const nodes = [...path.nodes, edge.targetId];
      const edges = [...path.edges, edge.id];
      if (edge.kind === "AFFECTED_BY") {
        const vuln = vulns.get(edge.targetId);
        if (!vuln) throw new Error("GRAPH_TARGET_MISSING");
        chains.push({
          id: `chain:${chains.length}`,
          cveId: vuln.cveId,
          vulnerabilityId: vuln.id,
          severity: vuln.severity,
          cvssScore: vuln.cvssScore,
          hops: edges.length,
          packageDepth: path.nodes.length - 1,
          nodeIds: nodes,
          edgeIds: edges,
          packagePathLabels: path.nodes.slice(1).map((id) => {
            const pkg = packages.get(id)!;
            return `${pkg.name}@${pkg.version}`;
          }),
          fixedIn: edge.fixedIn ?? null,
        });
        if (chains.length >= limits.maxPaths) {
          reasons.add("MAX_PATHS");
          break;
        }
      } else if (nodes.length - 1 > limits.maxDepth) reasons.add("MAX_DEPTH");
      else stack.push({ id: edge.targetId, nodes, edges });
    }
    if (reasons.has("MAX_PATHS")) break;
  }
  report.reasons = [...reasons];
  report.truncated = reasons.size > 0;
  return { chains, report };
}
export function ghostChains(
  graph: SupplyChainGraph,
  minDepth = 2,
  severity?: Severity,
): GhostChainsResult {
  const result = enumerateChains(graph);
  return {
    ...result,
    chains: result.chains.filter(
      (chain) =>
        chain.packageDepth >= minDepth &&
        (!severity || chain.severity === severity),
    ),
  };
}
/** Greedy set cover 僅對已列舉路徑選擇直接依賴，沒有全域最優保證。 */
export function minimalFixSet(
  graph: SupplyChainGraph,
  maxFixes = 3,
): MinimalFixResult {
  const { chains, report } = enumerateChains(graph);
  const remaining = new Set(chains.map((chain) => chain.id));
  const candidates: MinimalFixResult["candidates"] = [];
  const direct = graph.packages.filter((pkg) => pkg.isDirect);
  const selected = new Set<string>();
  for (let step = 0; step < maxFixes; step++) {
    const ranked = direct
      .filter((pkg) => !selected.has(pkg.id))
      .map((pkg) => ({
        pkg,
        covered: chains.filter(
          (chain) => remaining.has(chain.id) && chain.nodeIds[1] === pkg.id,
        ),
      }))
      .sort(
        (a, b) =>
          b.covered.length - a.covered.length ||
          a.pkg.id.localeCompare(b.pkg.id),
      );
    const best = ranked[0];
    if (!best?.covered.length) break;
    selected.add(best.pkg.id);
    for (const chain of best.covered) remaining.delete(chain.id);
    const remainingVulnerabilities = new Set(
      chains
        .filter((chain) => remaining.has(chain.id))
        .map((chain) => chain.vulnerabilityId),
    );
    candidates.push({
      packageId: best.pkg.id,
      packageName: best.pkg.name,
      currentVersion: best.pkg.version,
      recommendedVersion: null,
      strategy: "cut_direct_path",
      eliminatesCveIds: [
        ...new Set(best.covered.map((chain) => chain.vulnerabilityId)),
      ].filter((id) => !remainingVulnerabilities.has(id)),
      eliminatesChainCount: best.covered.length,
      coveragePercent: chains.length
        ? (best.covered.length / chains.length) * 100
        : 0,
    });
  }
  return {
    algorithm: "greedy-set-cover",
    optimal: false,
    candidates,
    coveredChains: chains.length - remaining.size,
    totalChains: chains.length,
    coveragePercent: chains.length
      ? ((chains.length - remaining.size) / chains.length) * 100
      : 0,
    disclaimer: SIMULATION_NOTICE,
    report,
  };
}
export function simulateFix(
  graph: SupplyChainGraph,
  packageIds: string[],
): SimulationResult {
  const { chains, report } = enumerateChains(graph);
  const selected = new Set(packageIds);
  for (const id of selected)
    if (!graph.packages.some((pkg) => pkg.id === id))
      throw new Error("PACKAGE_NOT_FOUND");
  const removed = chains.filter((chain) =>
    chain.nodeIds.some((id) => selected.has(id)),
  );
  const remaining = chains.filter(
    (chain) => !chain.nodeIds.some((id) => selected.has(id)),
  );
  const remainingVulns = new Set(
    remaining.map((chain) => chain.vulnerabilityId),
  );
  const neutralized = [
    ...new Set(removed.map((chain) => chain.vulnerabilityId)),
  ].filter((id) => !remainingVulns.has(id));
  const remainingEdges = new Set(remaining.flatMap((chain) => chain.edgeIds));
  return {
    appliedPackageIds: [...selected],
    neutralizedCveIds: neutralized,
    remainingCveIds: [...remainingVulns],
    neutralizedEdgeIds: [
      ...new Set(removed.flatMap((chain) => chain.edgeIds)),
    ].filter((id) => !remainingEdges.has(id)),
    remainingVulnEdgeIds: [...remainingEdges],
    removedChainIds: removed.map((chain) => chain.id),
    remainingChainIds: remaining.map((chain) => chain.id),
    reductionPercent: chains.length
      ? (removed.length / chains.length) * 100
      : 0,
    suggestedOverridesJson: null,
    disclaimer: SIMULATION_NOTICE,
    report,
  };
}
export function severityMatrix(graph: SupplyChainGraph): {
  cells: SeverityDepthCell[];
} {
  const cells = new Map<string, SeverityDepthCell>();
  const vulns = new Map(graph.vulnerabilities.map((v) => [v.id, v]));
  const packages = new Map(graph.packages.map((pkg) => [pkg.id, pkg]));
  for (const edge of graph.edges.filter(
    (edge) => edge.kind === "AFFECTED_BY",
  )) {
    const pkg = packages.get(edge.sourceId)!;
    const vuln = vulns.get(edge.targetId)!;
    const bucket =
      pkg.depth === null
        ? "UNREACHABLE"
        : pkg.depth === 1
          ? "L1"
          : pkg.depth === 2
            ? "L2"
            : pkg.depth === 3
              ? "L3"
              : "L4+";
    const key = `${vuln.severity}:${bucket}`;
    const cell = cells.get(key) ?? {
      severity: vuln.severity,
      depthBucket: bucket,
      count: 0,
      vulnerabilityIds: [],
      nodeIds: [],
    };
    cell.count++;
    cell.vulnerabilityIds = [...new Set([...cell.vulnerabilityIds, vuln.id])];
    cell.nodeIds = [...new Set([...cell.nodeIds, pkg.id])];
    cells.set(key, cell);
  }
  return { cells: [...cells.values()] };
}
export function bottlenecks(
  graph: SupplyChainGraph,
  limit = 10,
): { packages: BottleneckPackage[]; report: GhostChainsResult["report"] } {
  const { chains, report } = enumerateChains(graph);
  return {
    packages: graph.packages
      .map((pkg) => {
        const exposedCveCount = new Set(
          chains
            .filter((chain) => chain.nodeIds.includes(pkg.id))
            .map((chain) => chain.vulnerabilityId),
        ).size;
        return {
          packageId: pkg.id,
          packageName: pkg.name,
          version: pkg.version,
          depth: pkg.depth,
          fanIn: pkg.fanIn,
          exposedCveCount,
          maxSeverity: pkg.maxSeverity,
          blastRadiusScore: pkg.fanIn * exposedCveCount,
        };
      })
      .filter((pkg) => pkg.exposedCveCount > 0)
      .sort(
        (a, b) =>
          b.blastRadiusScore - a.blastRadiusScore ||
          b.fanIn - a.fanIn ||
          a.packageId.localeCompare(b.packageId),
      )
      .slice(0, limit),
    report,
  };
}
export function summary(graph: SupplyChainGraph): SupplyChainSummary {
  const ghosts = ghostChains(graph);
  return {
    packages: graph.packages.length,
    dependencyEdges: graph.edges.filter((edge) => edge.kind !== "AFFECTED_BY")
      .length,
    vulnerabilities: graph.vulnerabilities.length,
    cves: new Set(
      graph.vulnerabilities.flatMap((v) =>
        v.aliases.filter((id) => id.startsWith("CVE-")),
      ),
    ).size,
    ghsas: new Set(
      graph.vulnerabilities.flatMap((v) =>
        v.aliases.filter((id) => id.startsWith("GHSA-")),
      ),
    ).size,
    ghostChains: ghosts.chains.length,
    ghostVulnerabilities: new Set(
      ghosts.chains.map((chain) => chain.vulnerabilityId),
    ).size,
    criticalHigh: graph.vulnerabilities.filter(
      (v) => v.severity === "CRITICAL" || v.severity === "HIGH",
    ).length,
    report: ghosts.report,
    receipt: graph.receipt,
  };
}
export function packageRisk(
  graph: SupplyChainGraph,
  name: string,
): PackageRisk {
  const packages = graph.packages.filter((pkg) => pkg.name === name);
  if (!packages.length) throw new Error("PACKAGE_NOT_FOUND");
  const ids = new Set(packages.map((pkg) => pkg.id));
  const result = enumerateChains(graph);
  const chains = result.chains.filter((chain) =>
    chain.nodeIds.some((id) => ids.has(id)),
  );
  const vulnIds = new Set(chains.map((chain) => chain.vulnerabilityId));
  return {
    packages,
    upstream: graph.edges.filter((edge) => ids.has(edge.targetId)),
    downstream: graph.edges.filter((edge) => ids.has(edge.sourceId)),
    vulnerabilities: graph.vulnerabilities.filter((v) => vulnIds.has(v.id)),
    chains,
    report: result.report,
  };
}
