import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  READONLY_QUERIES,
  type BottleneckPackage,
  type CypherQueryResult,
  type GhostChainItem,
  type GhostChainsResult,
  type ImportRequest,
  type MinimalFixResult,
  type PackageNode,
  type PackageRisk,
  type PathReport,
  type SeverityDepthCell,
  type SimulationResult,
  type SupplyChainGraph,
  type SupplyChainSummary,
  type VulnerabilityNode,
} from '../../shared/contracts';
import { graphClient } from '../services/graphClient';
import {
  computeLayeredDagLayout,
  type ColumnKey,
  type CveClusterTier,
  type LayeredLayoutResult,
  type TopologyVisibilityMode,
} from '../components/topology/layeredDagLayout';

export type InsightTabId = 'ghost' | 'minimal_fix' | 'bottlenecks' | 'matrix' | 'simulate' | 'cypher';
export type DrawerMode = 'evidence' | 'ai';

export interface FocusHighlight {
  isActive: boolean;
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

/**
 * 中央工作台狀態層：單一真相來源對齊 shared/contracts.ts，
 * 內建 AbortController 與 requestSeq 防止專案切換時舊請求污染畫面。
 */
export function useCveBlastStore() {
  const [graph, setGraph] = useState<SupplyChainGraph | null>(null);
  const [summary, setSummary] = useState<SupplyChainSummary | null>(null);
  const [ghostResult, setGhostResult] = useState<GhostChainsResult | null>(null);
  const [minimalFixResult, setMinimalFixResult] = useState<MinimalFixResult | null>(null);
  const [bottlenecks, setBottlenecks] = useState<BottleneckPackage[]>([]);
  const [bottlenecksReport, setBottlenecksReport] = useState<PathReport | null>(null);
  const [matrixCells, setMatrixCells] = useState<SeverityDepthCell[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  // 互動與視圖狀態
  const [activeTab, setActiveTab] = useState<InsightTabId>('ghost');
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('evidence');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [visibilityMode, setVisibilityMode] = useState<TopologyVisibilityMode>('vulnerable_spine');
  const [expandedClusterColumns, setExpandedClusterColumns] = useState<Set<ColumnKey>>(() => new Set());
  const [expandedCveTiers, setExpandedCveTiers] = useState<Set<CveClusterTier>>(() => new Set());

  // 聚焦狀態
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activeChainId, setActiveChainId] = useState<string | null>(null);
  const [hoveredChainId, setHoveredChainId] = useState<string | null>(null);
  const [activeMatrixCell, setActiveMatrixCell] = useState<SeverityDepthCell | null>(null);

  // 模擬修補狀態
  const [simulatedPackageIds, setSimulatedPackageIds] = useState<string[]>([]);
  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);
  const [simulationLoading, setSimulationLoading] = useState<boolean>(false);
  const [simulationError, setSimulationError] = useState<unknown>(null);

  // 套件證據（package-risk）
  const [packageRisk, setPackageRisk] = useState<PackageRisk | null>(null);
  const [packageRiskLoading, setPackageRiskLoading] = useState<boolean>(false);
  const [packageRiskError, setPackageRiskError] = useState<unknown>(null);

  // 唯讀 Cypher 查詢狀態
  const [selectedCypherIndex, setSelectedCypherIndex] = useState<number>(0);
  const [cypherResult, setCypherResult] = useState<CypherQueryResult | null>(null);
  const [cypherLoading, setCypherLoading] = useState<boolean>(false);
  const [cypherError, setCypherError] = useState<unknown>(null);

  const loadSeqRef = useRef<number>(0);
  const loadAbortRef = useRef<AbortController | null>(null);
  const simSeqRef = useRef<number>(0);
  const simAbortRef = useRef<AbortController | null>(null);
  const riskSeqRef = useRef<number>(0);
  const riskAbortRef = useRef<AbortController | null>(null);
  const cypherAbortRef = useRef<AbortController | null>(null);

  const resetInteractionState = useCallback((nextGraph: SupplyChainGraph) => {
    setSelectedNodeId(null);
    setActiveChainId(null);
    setHoveredChainId(null);
    setActiveMatrixCell(null);
    setSimulatedPackageIds([]);
    setSimulationResult(null);
    setSimulationError(null);
    setPackageRisk(null);
    setPackageRiskError(null);
    setCypherResult(null);
    setCypherError(null);
    setExpandedClusterColumns(new Set());
    setExpandedCveTiers(new Set());
    setVisibilityMode(
      nextGraph.packages.length > 48 || nextGraph.vulnerabilities.length > 12
        ? 'vulnerable_spine'
        : 'all_deps',
    );
  }, []);

  const fetchAnalysesForCurrentGraph = useCallback(
    async (seq: number, signal: AbortSignal) => {
      const [summaryRes, ghostRes, minFixRes, bottleneckRes, matrixRes] = await Promise.all([
        graphClient.request('summary', {}, signal),
        graphClient.request('ghost-chains', { minDepth: 2 }, signal),
        graphClient.request('minimal-fix-set', {}, signal),
        graphClient.request('bottlenecks', { limit: 50 }, signal),
        graphClient.request('severity-matrix', {}, signal),
      ]);

      if (loadSeqRef.current !== seq) return;
      setSummary(summaryRes);
      setGhostResult(ghostRes);
      setMinimalFixResult(minFixRes);
      setBottlenecks(bottleneckRes.packages);
      setBottlenecksReport(bottleneckRes.report);
      setMatrixCells(matrixRes.cells);
    },
    [],
  );

  const loadWorkspace = useCallback(async () => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;

    setLoading(true);
    setLoadError(null);

    try {
      const nextGraph = await graphClient.request('graph', {}, controller.signal);
      if (loadSeqRef.current !== seq) return;
      setGraph(nextGraph);
      resetInteractionState(nextGraph);
      await fetchAnalysesForCurrentGraph(seq, controller.signal);
    } catch (err) {
      if (isAbortError(err) || loadSeqRef.current !== seq) return;
      setLoadError(err);
    } finally {
      if (loadSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [fetchAnalysesForCurrentGraph, resetInteractionState]);

  useEffect(() => {
    void loadWorkspace();
    return () => {
      loadAbortRef.current?.abort();
      simAbortRef.current?.abort();
      riskAbortRef.current?.abort();
      cypherAbortRef.current?.abort();
    };
  }, [loadWorkspace]);

  const importLockfile = useCallback(
    async (request: ImportRequest): Promise<SupplyChainGraph> => {
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;
      const seq = loadSeqRef.current + 1;
      loadSeqRef.current = seq;

      const importedGraph = await graphClient.request('import', request, controller.signal);
      if (loadSeqRef.current !== seq) {
        return importedGraph;
      }

      setGraph(importedGraph);
      setLoadError(null);
      resetInteractionState(importedGraph);
      await fetchAnalysesForCurrentGraph(seq, controller.signal);
      return importedGraph;
    },
    [fetchAnalysesForCurrentGraph, resetInteractionState],
  );

  // 當模擬勾選清單變化時同步呼叫 simulate-fix
  useEffect(() => {
    simAbortRef.current?.abort();
    if (simulatedPackageIds.length === 0) {
      setSimulationResult(null);
      setSimulationLoading(false);
      setSimulationError(null);
      return;
    }

    const controller = new AbortController();
    simAbortRef.current = controller;
    const seq = simSeqRef.current + 1;
    simSeqRef.current = seq;
    setSimulationLoading(true);
    setSimulationError(null);

    void graphClient
      .request('simulate-fix', { packageIds: simulatedPackageIds }, controller.signal)
      .then((res) => {
        if (simSeqRef.current !== seq) return;
        setSimulationResult(res);
      })
      .catch((err) => {
        if (isAbortError(err) || simSeqRef.current !== seq) return;
        setSimulationError(err);
      })
      .finally(() => {
        if (simSeqRef.current === seq) {
          setSimulationLoading(false);
        }
      });
  }, [simulatedPackageIds]);

  const pkgById = useMemo(() => {
    const map = new Map<string, PackageNode>();
    if (graph) {
      for (const p of graph.packages) map.set(p.id, p);
    }
    return map;
  }, [graph]);

  const vulnById = useMemo(() => {
    const map = new Map<string, VulnerabilityNode>();
    if (graph) {
      for (const v of graph.vulnerabilities) map.set(v.id, v);
    }
    return map;
  }, [graph]);

  const selectedPackage = selectedNodeId ? pkgById.get(selectedNodeId) ?? null : null;
  const selectedVulnerability = selectedNodeId ? vulnById.get(selectedNodeId) ?? null : null;

  // 選中套件節點時向後端請求精準的 package-risk 證據
  useEffect(() => {
    riskAbortRef.current?.abort();
    if (!selectedPackage) {
      setPackageRisk(null);
      setPackageRiskLoading(false);
      setPackageRiskError(null);
      return;
    }

    const controller = new AbortController();
    riskAbortRef.current = controller;
    const seq = riskSeqRef.current + 1;
    riskSeqRef.current = seq;
    setPackageRiskLoading(true);
    setPackageRiskError(null);

    void graphClient
      .request('package-risk', { packageName: selectedPackage.name }, controller.signal)
      .then((res) => {
        if (riskSeqRef.current !== seq) return;
        setPackageRisk(res);
      })
      .catch((err) => {
        if (isAbortError(err) || riskSeqRef.current !== seq) return;
        setPackageRiskError(err);
      })
      .finally(() => {
        if (riskSeqRef.current === seq) {
          setPackageRiskLoading(false);
        }
      });
  }, [selectedPackage]);

  const runReadOnlyCypher = useCallback(async (templateIndex: number) => {
    const query = READONLY_QUERIES[templateIndex];
    if (!query) return;
    cypherAbortRef.current?.abort();
    const controller = new AbortController();
    cypherAbortRef.current = controller;

    setSelectedCypherIndex(templateIndex);
    setCypherLoading(true);
    setCypherError(null);

    try {
      const res = await graphClient.request('cypher', { query }, controller.signal);
      setCypherResult(res);
    } catch (err) {
      if (isAbortError(err)) return;
      setCypherError(err);
    } finally {
      setCypherLoading(false);
    }
  }, []);

  const minimalFixPackageIds = useMemo(() => {
    const set = new Set<string>();
    if (minimalFixResult) {
      for (const c of minimalFixResult.candidates) {
        set.add(c.packageId);
      }
    }
    return set;
  }, [minimalFixResult]);

  const alwaysShowNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedNodeId) set.add(selectedNodeId);
    const chainTargetId = hoveredChainId ?? activeChainId;
    if (chainTargetId) {
      const chain = ghostResult?.chains.find((c) => c.id === chainTargetId) ??
        packageRisk?.chains.find((c) => c.id === chainTargetId);
      if (chain) {
        for (const id of chain.nodeIds) set.add(id);
      }
    }
    if (activeMatrixCell) {
      for (const id of activeMatrixCell.nodeIds) set.add(id);
      for (const id of activeMatrixCell.vulnerabilityIds) set.add(id);
    }
    return set;
  }, [selectedNodeId, hoveredChainId, activeChainId, ghostResult, packageRisk, activeMatrixCell]);

  // 計算零毛線球左至右分層貝茲佈局（只依圖與展開狀態重算，切頁籤零延遲）
  const layout: LayeredLayoutResult | null = useMemo(() => {
    if (!graph) return null;
    return computeLayeredDagLayout(graph, {
      visibilityMode,
      minimalFixPackageIds,
      expandedClusterColumns,
      expandedCveTiers,
      alwaysShowNodeIds,
    });
  }, [graph, visibilityMode, minimalFixPackageIds, expandedClusterColumns, expandedCveTiers, alwaysShowNodeIds]);

  const chainById = useMemo(() => {
    const map = new Map<string, GhostChainItem>();
    if (ghostResult) {
      for (const c of ghostResult.chains) map.set(c.id, c);
    }
    if (packageRisk) {
      for (const c of packageRisk.chains) map.set(c.id, c);
    }
    return map;
  }, [ghostResult, packageRisk]);

  // 計算焦點路徑集合（聚焦時非相關邊 <= 0.03）
  const focusHighlight: FocusHighlight = useMemo(() => {
    if (!graph) {
      return { isActive: false, nodeIds: new Set(), edgeIds: new Set() };
    }

    const chainTargetId = hoveredChainId ?? activeChainId;
    if (chainTargetId) {
      const chain = chainById.get(chainTargetId);
      if (chain) {
        return {
          isActive: true,
          nodeIds: new Set(chain.nodeIds),
          edgeIds: new Set(chain.edgeIds),
        };
      }
    }

    if (activeMatrixCell) {
      const seedNodes = new Set<string>([
        ...activeMatrixCell.nodeIds,
        ...activeMatrixCell.vulnerabilityIds,
      ]);
      const nodeIds = new Set<string>(seedNodes);
      const edgeIds = new Set<string>();

      const incomingByTarget = new Map<string, typeof graph.edges>();
      for (const e of graph.edges) {
        const list = incomingByTarget.get(e.targetId);
        if (list) list.push(e);
        else incomingByTarget.set(e.targetId, [e]);
      }

      // 往上游回溯引入路徑，確保高亮完整鏈
      const queue = [...seedNodes];
      let idx = 0;
      while (idx < queue.length) {
        const cur = queue[idx];
        idx += 1;
        const inc = incomingByTarget.get(cur);
        if (!inc) continue;
        for (const e of inc) {
          edgeIds.add(e.id);
          if (!nodeIds.has(e.sourceId)) {
            nodeIds.add(e.sourceId);
            queue.push(e.sourceId);
          }
        }
      }
      return { isActive: true, nodeIds, edgeIds };
    }

    if (selectedNodeId) {
      const nodeIds = new Set<string>([selectedNodeId]);
      const edgeIds = new Set<string>();

      const incoming = new Map<string, typeof graph.edges>();
      const outgoing = new Map<string, typeof graph.edges>();
      for (const e of graph.edges) {
        const inc = incoming.get(e.targetId);
        if (inc) inc.push(e);
        else incoming.set(e.targetId, [e]);

        const out = outgoing.get(e.sourceId);
        if (out) out.push(e);
        else outgoing.set(e.sourceId, [e]);
      }

      // 上游回溯至根專案
      const upQueue = [selectedNodeId];
      for (let i = 0; i < upQueue.length; i += 1) {
        const cur = upQueue[i];
        const inc = incoming.get(cur);
        if (!inc) continue;
        for (const e of inc) {
          edgeIds.add(e.id);
          if (!nodeIds.has(e.sourceId)) {
            nodeIds.add(e.sourceId);
            upQueue.push(e.sourceId);
          }
        }
      }

      // 下游追蹤至漏洞終點
      const downQueue = [selectedNodeId];
      for (let i = 0; i < downQueue.length; i += 1) {
        const cur = downQueue[i];
        const out = outgoing.get(cur);
        if (!out) continue;
        for (const e of out) {
          edgeIds.add(e.id);
          if (!nodeIds.has(e.targetId)) {
            nodeIds.add(e.targetId);
            downQueue.push(e.targetId);
          }
        }
      }

      return { isActive: true, nodeIds, edgeIds };
    }

    return { isActive: false, nodeIds: new Set(), edgeIds: new Set() };
  }, [graph, hoveredChainId, activeChainId, activeMatrixCell, selectedNodeId, chainById]);

  const toggleSimulatedPackage = useCallback((packageId: string) => {
    setSimulatedPackageIds((prev) =>
      prev.includes(packageId) ? prev.filter((id) => id !== packageId) : [...prev, packageId],
    );
  }, []);

  const applyTopMinimalFixes = useCallback(
    (count = 2) => {
      if (!minimalFixResult) return;
      const topIds = minimalFixResult.candidates.slice(0, count).map((c) => c.packageId);
      setSimulatedPackageIds(topIds);
    },
    [minimalFixResult],
  );

  const resetSimulation = useCallback(() => {
    setSimulatedPackageIds([]);
  }, []);

  const selectNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    setActiveChainId(null);
    setActiveMatrixCell(null);
    if (nodeId) {
      setDrawerOpen(true);
      setDrawerMode('evidence');
    }
  }, []);

  const selectGhostChain = useCallback((chain: GhostChainItem) => {
    setActiveChainId((prev) => (prev === chain.id ? null : chain.id));
    setSelectedNodeId(chain.vulnerabilityId);
    setActiveMatrixCell(null);
    setDrawerOpen(true);
    setDrawerMode('evidence');
  }, []);

  const selectMatrixCell = useCallback((cell: SeverityDepthCell | null) => {
    setActiveMatrixCell((prev) => {
      if (
        prev &&
        cell &&
        prev.severity === cell.severity &&
        prev.depthBucket === cell.depthBucket
      ) {
        return null;
      }
      return cell;
    });
    setActiveChainId(null);
    setSelectedNodeId(null);
  }, []);

  const clearFocus = useCallback(() => {
    setSelectedNodeId(null);
    setActiveChainId(null);
    setHoveredChainId(null);
    setActiveMatrixCell(null);
  }, []);

  const toggleClusterColumn = useCallback((colKey: ColumnKey) => {
    setExpandedClusterColumns((prev) => {
      const next = new Set(prev);
      if (next.has(colKey)) next.delete(colKey);
      else next.add(colKey);
      return next;
    });
  }, []);

  const toggleCveCluster = useCallback((tier: CveClusterTier) => {
    setExpandedCveTiers((prev) => {
      const next = new Set(prev);
      if (next.has(tier)) next.delete(tier);
      else next.add(tier);
      return next;
    });
  }, []);

  return {
    // 核心圖與分析資料
    graph,
    summary,
    ghostResult,
    minimalFixResult,
    bottlenecks,
    bottlenecksReport,
    matrixCells,
    layout,
    pkgById,
    vulnById,
    minimalFixPackageIds,

    // 載入狀態
    loading,
    loadError,
    reload: loadWorkspace,
    importLockfile,

    // 導覽與抽屜
    activeTab,
    setActiveTab,
    drawerMode,
    setDrawerMode,
    drawerOpen,
    setDrawerOpen,
    visibilityMode,
    setVisibilityMode,
    toggleClusterColumn,
    toggleCveCluster,

    // 選取與聚焦
    selectedNodeId,
    selectedPackage,
    selectedVulnerability,
    activeChainId,
    hoveredChainId,
    setHoveredChainId,
    activeMatrixCell,
    focusHighlight,
    selectNode,
    selectGhostChain,
    selectMatrixCell,
    clearFocus,

    // 模擬修補
    simulatedPackageIds,
    simulationResult,
    simulationLoading,
    simulationError,
    toggleSimulatedPackage,
    applyTopMinimalFixes,
    resetSimulation,

    // 套件風險
    packageRisk,
    packageRiskLoading,
    packageRiskError,

    // 唯讀 Cypher
    selectedCypherIndex,
    cypherResult,
    cypherLoading,
    cypherError,
    runReadOnlyCypher,
  };
}

export type CveBlastStore = ReturnType<typeof useCveBlastStore>;
