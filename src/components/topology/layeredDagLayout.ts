import type {
  GraphEdge,
  PackageNode,
  Severity,
  SupplyChainGraph,
  VulnerabilityNode,
} from '../../../shared/contracts';

export type TopologyVisibilityMode = 'vulnerable_spine' | 'all_deps';
export type ColumnKey = 'ROOT' | 'L1' | 'L2' | 'L3' | 'L4+' | 'UNREACHABLE' | 'CVE';
export type CveClusterTier = 'CRITICAL_HIGH' | 'MEDIUM' | 'LOW_UNKNOWN';

export interface PositionedNode {
  id: string;
  kind: 'project' | 'package' | 'vulnerability' | 'safe_cluster' | 'cve_cluster';
  columnIndex: number;
  columnKey: ColumnKey;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  sublabel: string;
  isOnVulnerablePath: boolean;
  isMinimalFix: boolean;
  severity: Severity | null;
  pkg?: PackageNode;
  vuln?: VulnerabilityNode;
  collapsedCount?: number;
  collapsedIds?: string[];
  cveClusterTier?: CveClusterTier;
}

export interface PositionedBezierEdge {
  id: string;
  sourceId: string;
  targetId: string;
  kind: GraphEdge['kind'];
  isOnVulnerablePath: boolean;
  maxSeverity: Severity | null;
  isBackEdge: boolean;
  x1: number;
  y1: number;
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  x2: number;
  y2: number;
  svgPath: string;
}

export interface LayoutColumn {
  index: number;
  key: ColumnKey;
  x: number;
  width: number;
  totalCount: number;
  vulnerableCount: number;
}

export interface LayeredLayoutResult {
  columns: LayoutColumn[];
  nodes: PositionedNode[];
  edges: PositionedBezierEdge[];
  nodeById: Map<string, PositionedNode>;
  bounds: { width: number; height: number };
  cycleBackEdgeCount: number;
  vulnerableNodeIds: Set<string>;
  collapsedCveCount: number;
}

const SEVERITY_RANK: Record<Severity, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  UNKNOWN: 1,
};

const MAX_INLINE_CVES_IN_SPINE = 10;

export function compareSeverityDesc(a: Severity | null, b: Severity | null): number {
  const rankA = a ? SEVERITY_RANK[a] : 0;
  const rankB = b ? SEVERITY_RANK[b] : 0;
  return rankB - rankA;
}

function higherSeverity(a: Severity | null, b: Severity | null): Severity | null {
  if (!a) return b;
  if (!b) return a;
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

function severityToCveTier(sev: Severity): CveClusterTier {
  if (sev === 'CRITICAL' || sev === 'HIGH') return 'CRITICAL_HIGH';
  if (sev === 'MEDIUM') return 'MEDIUM';
  return 'LOW_UNKNOWN';
}

function tierRepresentativeSeverity(tier: CveClusterTier): Severity {
  if (tier === 'CRITICAL_HIGH') return 'HIGH';
  if (tier === 'MEDIUM') return 'MEDIUM';
  return 'LOW';
}

function depthToColumnKey(depth: number | null): ColumnKey {
  if (depth === null) return 'UNREACHABLE';
  if (depth <= 1) return 'L1';
  if (depth === 2) return 'L2';
  if (depth === 3) return 'L3';
  return 'L4+';
}

function columnWidthFor(key: ColumnKey): number {
  switch (key) {
    case 'ROOT':
      return 156;
    case 'L1':
      return 160;
    case 'CVE':
      return 168;
    default:
      return 154;
  }
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function formatCvePrimaryLabel(v: VulnerabilityNode): string {
  return v.cveId ?? v.ghsaId ?? v.id;
}

function buildHorizontalBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  isBackEdge: boolean,
  bottomY: number,
): Pick<PositionedBezierEdge, 'cx1' | 'cy1' | 'cx2' | 'cy2' | 'svgPath'> {
  if (isBackEdge) {
    const loopY =
      Math.max(y1, y2) + Math.min(64, Math.max(30, (bottomY - Math.max(y1, y2)) * 0.2 + 28));
    const cx1 = x1 + 30;
    const cy1 = loopY;
    const cx2 = x2 - 30;
    const cy2 = loopY;
    return {
      cx1,
      cy1,
      cx2,
      cy2,
      svgPath: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
    };
  }

  const dx = Math.max(36, (x2 - x1) * 0.48);
  const cx1 = x1 + dx;
  const cy1 = y1;
  const cx2 = x2 - dx;
  const cy2 = y2;
  return {
    cx1,
    cy1,
    cx2,
    cy2,
    svgPath: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
  };
}

export interface LayoutOptions {
  visibilityMode: TopologyVisibilityMode;
  minimalFixPackageIds: Set<string>;
  expandedClusterColumns: Set<ColumnKey>;
  expandedCveTiers: Set<CveClusterTier>;
  alwaysShowNodeIds?: Set<string>;
}

/**
 * 零毛線球左至右分層貝茲佈局引擎（純函式）：
 * 1. 依最短深度分欄（ROOT -> L1 -> L2 -> L3 -> L4+ -> [UNREACHABLE] -> CVE）
 * 2. 反向標記全部涉漏傳導路徑與最高嚴重度
 * 3. 風險重力置頂（涉漏節點置於上半部，安全節點收束下半部留 24px 空白帶）
 * 4. Vulnerable Spine 模式下：
 *    - 每欄安全套件折疊為可點選展開的 safe_cluster 膠囊
 *    - 當 CVE > 10 筆時，置頂呈現最高風險 Top 10 CVE 並將其餘依嚴重度收斂為可點選展開的 cve_cluster 膠囊，
 *      徹底解決 80+ 漏洞垂直拉長導致 1280x720 被迫縮放到 25% 的可讀性痛點
 * 5. 兩輪 Barycenter 重心降交叉（右至左 + 左至右）
 * 6. 循環回邊標記破環，避免破壞左至右流向
 */
export function computeLayeredDagLayout(
  graph: SupplyChainGraph,
  options: LayoutOptions,
): LayeredLayoutResult {
  const incomingByTarget = new Map<string, GraphEdge[]>();
  for (const edge of graph.edges) {
    const inc = incomingByTarget.get(edge.targetId);
    if (inc) inc.push(edge);
    else incomingByTarget.set(edge.targetId, [edge]);
  }

  const nodePropagatedSeverity = new Map<string, Severity>();
  const vulnerableNodeIds = new Set<string>();
  const bfsQueue: Array<{ id: string; severity: Severity }> = [];

  for (const vuln of graph.vulnerabilities) {
    vulnerableNodeIds.add(vuln.id);
    nodePropagatedSeverity.set(vuln.id, vuln.severity);
    bfsQueue.push({ id: vuln.id, severity: vuln.severity });
  }

  let cursor = 0;
  while (cursor < bfsQueue.length) {
    const current = bfsQueue[cursor];
    cursor += 1;
    const incoming = incomingByTarget.get(current.id);
    if (!incoming) continue;
    for (const edge of incoming) {
      const prevSev = nodePropagatedSeverity.get(edge.sourceId) ?? null;
      const merged = higherSeverity(prevSev, current.severity);
      const isNew = !vulnerableNodeIds.has(edge.sourceId);
      if (merged && (isNew || merged !== prevSev)) {
        vulnerableNodeIds.add(edge.sourceId);
        nodePropagatedSeverity.set(edge.sourceId, merged);
        bfsQueue.push({ id: edge.sourceId, severity: merged });
      }
    }
  }

  for (const pkg of graph.packages) {
    if (pkg.isVulnerable) {
      vulnerableNodeIds.add(pkg.id);
      if (pkg.maxSeverity) {
        const merged = higherSeverity(nodePropagatedSeverity.get(pkg.id) ?? null, pkg.maxSeverity);
        if (merged) nodePropagatedSeverity.set(pkg.id, merged);
      }
    }
  }

  const presentDepthKeys = new Set<ColumnKey>();
  const vulnerableDepthKeys = new Set<ColumnKey>();
  for (const pkg of graph.packages) {
    const colKey = depthToColumnKey(pkg.depth);
    presentDepthKeys.add(colKey);
    if (
      vulnerableNodeIds.has(pkg.id) ||
      options.minimalFixPackageIds.has(pkg.id) ||
      (options.alwaysShowNodeIds?.has(pkg.id) ?? false)
    ) {
      vulnerableDepthKeys.add(colKey);
    }
  }

  const orderedColumnKeys: ColumnKey[] = ['ROOT'];
  const candidateDepthOrder: ColumnKey[] = ['L1', 'L2', 'L3', 'L4+', 'UNREACHABLE'];
  for (const key of candidateDepthOrder) {
    if (!presentDepthKeys.has(key) && !(key === 'L1' && graph.packages.length > 0)) {
      continue;
    }
    // 在 Vulnerable Paths 模式下，若中間深度欄完全沒有涉漏/修補/聚焦節點且未手動展開，則不在主圖佔據空欄，
    // 讓 ROOT -> 涉漏層 -> REAL CVEs 緊密並排，切換 All Deps 時即完整展開所有深度層。
    const keepInSpine =
      options.visibilityMode === 'all_deps' ||
      key === 'L1' ||
      vulnerableDepthKeys.has(key) ||
      options.expandedClusterColumns.has(key);
    if (keepInSpine) {
      orderedColumnKeys.push(key);
    }
  }
  if (graph.vulnerabilities.length > 0) {
    orderedColumnKeys.push('CVE');
  }

  const columnIndexByKey = new Map<ColumnKey, number>();
  orderedColumnKeys.forEach((key, idx) => {
    columnIndexByKey.set(key, idx);
  });

  interface DraftNode {
    id: string;
    kind: PositionedNode['kind'];
    columnKey: ColumnKey;
    columnIndex: number;
    width: number;
    height: number;
    label: string;
    sublabel: string;
    isOnVulnerablePath: boolean;
    isMinimalFix: boolean;
    severity: Severity | null;
    pkg?: PackageNode;
    vuln?: VulnerabilityNode;
    collapsedCount?: number;
    collapsedIds?: string[];
    cveClusterTier?: CveClusterTier;
  }

  const columnVulnNodes = new Map<ColumnKey, DraftNode[]>();
  const columnSafeNodes = new Map<ColumnKey, DraftNode[]>();
  const columnTotalCounts = new Map<ColumnKey, number>();
  for (const key of orderedColumnKeys) {
    columnVulnNodes.set(key, []);
    columnSafeNodes.set(key, []);
    columnTotalCounts.set(key, 0);
  }

  const alwaysShow = options.alwaysShowNodeIds ?? new Set<string>();

  // Col 0: Root Project
  columnVulnNodes.get('ROOT')?.push({
    id: graph.project.id,
    kind: 'project',
    columnKey: 'ROOT',
    columnIndex: 0,
    width: columnWidthFor('ROOT'),
    height: 48,
    label: truncateLabel(graph.project.name, 18),
    sublabel: `${graph.project.totalPackages} pkgs · ${graph.project.totalCves} CVEs`,
    isOnVulnerablePath: vulnerableNodeIds.has(graph.project.id),
    isMinimalFix: false,
    severity: nodePropagatedSeverity.get(graph.project.id) ?? null,
  });
  columnTotalCounts.set('ROOT', 1);

  // Package Columns
  for (const pkg of graph.packages) {
    const colKey = depthToColumnKey(pkg.depth);
    const colIdx = columnIndexByKey.get(colKey);
    if (colIdx === undefined) continue;

    columnTotalCounts.set(colKey, (columnTotalCounts.get(colKey) ?? 0) + 1);
    const onVuln = vulnerableNodeIds.has(pkg.id);
    const isMinFix = options.minimalFixPackageIds.has(pkg.id);
    const sev = nodePropagatedSeverity.get(pkg.id) ?? pkg.maxSeverity ?? null;
    const width = columnWidthFor(colKey);
    const fullName = `${pkg.name}@${pkg.version}`;
    const totalLinkedCves = pkg.directCveCount + pkg.transitiveCveCount;

    const sublabel = onVuln
      ? `${totalLinkedCves > 0 ? `${totalLinkedCves} CVE · ` : ''}fan-in ${pkg.fanIn}`
      : pkg.depth === null
        ? `unreachable · fan-in ${pkg.fanIn}`
        : `fan-in ${pkg.fanIn}`;

    const draft: DraftNode = {
      id: pkg.id,
      kind: 'package',
      columnKey: colKey,
      columnIndex: colIdx,
      width,
      height: isMinFix ? 42 : onVuln ? 38 : 30,
      label: truncateLabel(fullName, 19),
      sublabel,
      isOnVulnerablePath: onVuln,
      isMinimalFix: isMinFix,
      severity: sev,
      pkg,
    };

    if (onVuln || isMinFix || alwaysShow.has(pkg.id)) {
      columnVulnNodes.get(colKey)?.push(draft);
    } else {
      columnSafeNodes.get(colKey)?.push(draft);
    }
  }

  // CVE Column（先依嚴重度與 CVSS 排序，讓最具殺傷力的漏洞穩居頂部）
  const cveColIdx = columnIndexByKey.get('CVE');
  const sortedVulns = [...graph.vulnerabilities].sort((a, b) => {
    const sevDiff = compareSeverityDesc(a.severity, b.severity);
    if (sevDiff !== 0) return sevDiff;
    const scoreA = a.cvssScore ?? -1;
    const scoreB = b.cvssScore ?? -1;
    if (scoreA !== scoreB) return scoreB - scoreA;
    return formatCvePrimaryLabel(a).localeCompare(formatCvePrimaryLabel(b));
  });

  const collapsedRedirect = new Map<string, string>();
  let collapsedCveCount = 0;

  if (cveColIdx !== undefined) {
    const cveWidth = columnWidthFor('CVE');
    columnTotalCounts.set('CVE', sortedVulns.length);

    const shouldClusterCves =
      options.visibilityMode === 'vulnerable_spine' &&
      sortedVulns.length > MAX_INLINE_CVES_IN_SPINE;

    const visibleVulns: VulnerabilityNode[] = [];
    const groupedOverflow = new Map<CveClusterTier, VulnerabilityNode[]>([
      ['CRITICAL_HIGH', []],
      ['MEDIUM', []],
      ['LOW_UNKNOWN', []],
    ]);

    if (!shouldClusterCves) {
      visibleVulns.push(...sortedVulns);
    } else {
      // 保留 Top N 最高嚴重度 CVE 完整呈現；若聚焦中包含被折疊的 CVE 也自動展開它
      sortedVulns.forEach((vuln, idx) => {
        const tier = severityToCveTier(vuln.severity);
        const keepInline =
          idx < MAX_INLINE_CVES_IN_SPINE ||
          alwaysShow.has(vuln.id) ||
          options.expandedCveTiers.has(tier);

        if (keepInline) {
          visibleVulns.push(vuln);
        } else {
          groupedOverflow.get(tier)?.push(vuln);
        }
      });
    }

    for (const vuln of visibleVulns) {
      const primary = formatCvePrimaryLabel(vuln);
      const cvssPart = vuln.cvssScore !== null ? `CVSS ${vuln.cvssScore.toFixed(1)}` : 'CVSS N/A';
      columnVulnNodes.get('CVE')?.push({
        id: vuln.id,
        kind: 'vulnerability',
        columnKey: 'CVE',
        columnIndex: cveColIdx,
        width: cveWidth,
        height: 40,
        label: truncateLabel(primary, 19),
        sublabel: `${cvssPart} · ${vuln.severity}`,
        isOnVulnerablePath: true,
        isMinimalFix: false,
        severity: vuln.severity,
        vuln,
      });
    }

    const tierOrder: CveClusterTier[] = ['CRITICAL_HIGH', 'MEDIUM', 'LOW_UNKNOWN'];
    for (const tier of tierOrder) {
      const list = groupedOverflow.get(tier) ?? [];
      if (list.length === 0) continue;
      collapsedCveCount += list.length;
      const clusterId = `__cve_cluster__:${tier}`;
      for (const v of list) {
        collapsedRedirect.set(v.id, clusterId);
      }
      const repSev = tierRepresentativeSeverity(tier);
      columnSafeNodes.get('CVE')?.push({
        id: clusterId,
        kind: 'cve_cluster',
        columnKey: 'CVE',
        columnIndex: cveColIdx,
        width: cveWidth,
        height: 36,
        label: `+${list.length} more CVEs`,
        sublabel: tier === 'CRITICAL_HIGH' ? 'CRITICAL / HIGH' : tier === 'MEDIUM' ? 'MEDIUM' : 'LOW / UNKNOWN',
        isOnVulnerablePath: true,
        isMinimalFix: false,
        severity: repSev,
        collapsedCount: list.length,
        collapsedIds: list.map((v) => v.id),
        cveClusterTier: tier,
      });
    }
  }

  // 安全套件折疊與排序
  const finalColumnVuln = new Map<ColumnKey, DraftNode[]>();
  const finalColumnSafe = new Map<ColumnKey, DraftNode[]>();

  for (const key of orderedColumnKeys) {
    const vNodes = [...(columnVulnNodes.get(key) ?? [])];
    const sNodes = [...(columnSafeNodes.get(key) ?? [])];

    if (key !== 'CVE') {
      vNodes.sort((a, b) => {
        const sevDiff = compareSeverityDesc(a.severity, b.severity);
        if (sevDiff !== 0) return sevDiff;
        if (a.isMinimalFix !== b.isMinimalFix) return a.isMinimalFix ? -1 : 1;
        const fanA = a.pkg?.fanIn ?? 0;
        const fanB = b.pkg?.fanIn ?? 0;
        if (fanA !== fanB) return fanB - fanA;
        return a.label.localeCompare(b.label);
      });

      sNodes.sort((a, b) => {
        const fanA = a.pkg?.fanIn ?? 0;
        const fanB = b.pkg?.fanIn ?? 0;
        if (fanA !== fanB) return fanB - fanA;
        return a.label.localeCompare(b.label);
      });
    }

    finalColumnVuln.set(key, vNodes);

    const shouldCollapseSafe =
      options.visibilityMode === 'vulnerable_spine' &&
      key !== 'ROOT' &&
      key !== 'CVE' &&
      sNodes.length > 0 &&
      !options.expandedClusterColumns.has(key);

    if (shouldCollapseSafe) {
      const clusterId = `__safe_cluster__:${key}`;
      for (const n of sNodes) {
        collapsedRedirect.set(n.id, clusterId);
      }
      finalColumnSafe.set(key, [
        {
          id: clusterId,
          kind: 'safe_cluster',
          columnKey: key,
          columnIndex: columnIndexByKey.get(key) ?? 0,
          width: columnWidthFor(key),
          height: 30,
          label: `+${sNodes.length} safe packages`,
          sublabel: key,
          isOnVulnerablePath: false,
          isMinimalFix: false,
          severity: null,
          collapsedCount: sNodes.length,
          collapsedIds: sNodes.map((n) => n.id),
        },
      ]);
    } else {
      finalColumnSafe.set(key, sNodes);
    }
  }

  // 兩輪 Barycenter 重心降交叉
  const neighborOut = new Map<string, string[]>();
  const neighborIn = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const src = collapsedRedirect.get(edge.sourceId) ?? edge.sourceId;
    const dst = collapsedRedirect.get(edge.targetId) ?? edge.targetId;
    if (src === dst) continue;
    const out = neighborOut.get(src);
    if (out) out.push(dst);
    else neighborOut.set(src, [dst]);
    const inc = neighborIn.get(dst);
    if (inc) inc.push(src);
    else neighborIn.set(dst, [src]);
  }

  const orderIndex = new Map<string, number>();
  const rebuildOrderIndex = () => {
    orderIndex.clear();
    for (const key of orderedColumnKeys) {
      const combined = [...(finalColumnVuln.get(key) ?? []), ...(finalColumnSafe.get(key) ?? [])];
      combined.forEach((n, idx) => orderIndex.set(n.id, idx));
    }
  };
  rebuildOrderIndex();

  const barycenterSort = (list: DraftNode[], adj: Map<string, string[]>, keepSeverityTier: boolean) => {
    if (list.length <= 1) return;
    const scores = new Map<string, number>();
    list.forEach((node, idx) => {
      const linked = adj.get(node.id);
      if (!linked || linked.length === 0) {
        scores.set(node.id, idx);
        return;
      }
      let sum = 0;
      let count = 0;
      for (const nid of linked) {
        const pos = orderIndex.get(nid);
        if (pos !== undefined) {
          sum += pos;
          count += 1;
        }
      }
      scores.set(node.id, count > 0 ? sum / count : idx);
    });

    list.sort((a, b) => {
      if (keepSeverityTier) {
        const tierA = a.severity === 'CRITICAL' || a.severity === 'HIGH' ? 2 : a.severity === 'MEDIUM' ? 1 : 0;
        const tierB = b.severity === 'CRITICAL' || b.severity === 'HIGH' ? 2 : b.severity === 'MEDIUM' ? 1 : 0;
        if (tierA !== tierB) return tierB - tierA;
      }
      const diff = (scores.get(a.id) ?? 0) - (scores.get(b.id) ?? 0);
      if (Math.abs(diff) > 0.001) return diff;
      return a.label.localeCompare(b.label);
    });
  };

  for (let i = orderedColumnKeys.length - 2; i >= 1; i -= 1) {
    const key = orderedColumnKeys[i];
    barycenterSort(finalColumnVuln.get(key) ?? [], neighborOut, true);
    barycenterSort(finalColumnSafe.get(key) ?? [], neighborOut, false);
    rebuildOrderIndex();
  }
  for (let i = 1; i < orderedColumnKeys.length; i += 1) {
    const key = orderedColumnKeys[i];
    if (key === 'CVE') continue;
    barycenterSort(finalColumnVuln.get(key) ?? [], neighborIn, true);
    barycenterSort(finalColumnSafe.get(key) ?? [], neighborIn, false);
    rebuildOrderIndex();
  }

  // 緊湊且優雅的藍圖幾何座標（專為 1280x720 及 1440x900 黃金視窗調校）
  const PAD_X = 20;
  const PAD_Y = 18;
  const COL_GAP = 56;
  const NODE_GAP = 8;
  const SAFE_SECTION_GAP = 16;

  const columns: LayoutColumn[] = [];
  const positionedNodes: PositionedNode[] = [];
  const nodeById = new Map<string, PositionedNode>();

  let currentX = PAD_X;
  let maxBottomY = 0;

  for (let i = 0; i < orderedColumnKeys.length; i += 1) {
    const key = orderedColumnKeys[i];
    const colWidth = columnWidthFor(key);
    const vList = finalColumnVuln.get(key) ?? [];
    const sList = finalColumnSafe.get(key) ?? [];

    columns.push({
      index: i,
      key,
      x: currentX,
      width: colWidth,
      totalCount: columnTotalCounts.get(key) ?? 0,
      vulnerableCount: vList.length,
    });

    let currentY = PAD_Y;
    for (const draft of vList) {
      const node: PositionedNode = { ...draft, x: currentX, y: currentY };
      positionedNodes.push(node);
      nodeById.set(node.id, node);
      currentY += draft.height + NODE_GAP;
    }

    if (vList.length > 0 && sList.length > 0) {
      currentY += SAFE_SECTION_GAP - NODE_GAP;
    }

    for (const draft of sList) {
      const node: PositionedNode = { ...draft, x: currentX, y: currentY };
      positionedNodes.push(node);
      nodeById.set(node.id, node);
      currentY += draft.height + NODE_GAP;
    }

    if (currentY > maxBottomY) maxBottomY = currentY;
    currentX += colWidth + COL_GAP;
  }

  // 讓 Root Project 對齊 L1 涉漏區重心
  const rootNode = nodeById.get(graph.project.id);
  const l1VulnNodes = (finalColumnVuln.get('L1') ?? [])
    .map((d) => nodeById.get(d.id))
    .filter((n): n is PositionedNode => Boolean(n));
  if (rootNode && l1VulnNodes.length > 0) {
    const topY = l1VulnNodes[0].y;
    const last = l1VulnNodes[Math.min(l1VulnNodes.length - 1, 5)];
    const centerY = (topY + last.y + last.height) / 2 - rootNode.height / 2;
    rootNode.y = Math.max(PAD_Y, Math.round(centerY));
  }

  const totalWidth = Math.max(580, currentX - COL_GAP + PAD_X);
  const totalHeight = Math.max(360, maxBottomY + 42);

  // 計算全部三次貝茲曲線邊（合併連向同一折疊膠囊的重複邊以維持零毛線球）
  const positionedEdges: PositionedBezierEdge[] = [];
  const seenClusterEdge = new Set<string>();
  let cycleBackEdgeCount = 0;

  for (const edge of graph.edges) {
    const resolvedSourceId = collapsedRedirect.get(edge.sourceId) ?? edge.sourceId;
    const resolvedTargetId = collapsedRedirect.get(edge.targetId) ?? edge.targetId;
    if (resolvedSourceId === resolvedTargetId) continue;

    const srcNode = nodeById.get(resolvedSourceId);
    const dstNode = nodeById.get(resolvedTargetId);
    if (!srcNode || !dstNode) continue;

    const involvesSafeCluster = srcNode.kind === 'safe_cluster' || dstNode.kind === 'safe_cluster';
    const involvesCveCluster = dstNode.kind === 'cve_cluster';
    if (involvesSafeCluster || involvesCveCluster) {
      const dedupKey = `${srcNode.id}->${dstNode.id}`;
      if (seenClusterEdge.has(dedupKey)) continue;
      seenClusterEdge.add(dedupKey);
    }

    const isBackEdge = dstNode.columnIndex <= srcNode.columnIndex;
    if (isBackEdge) {
      cycleBackEdgeCount += 1;
    }

    const isVulnEdge =
      !involvesSafeCluster &&
      (edge.kind === 'AFFECTED_BY' ||
        involvesCveCluster ||
        (vulnerableNodeIds.has(edge.sourceId) && vulnerableNodeIds.has(edge.targetId)));

    const edgeSeverity = isVulnEdge
      ? dstNode.kind === 'cve_cluster'
        ? dstNode.severity
        : nodePropagatedSeverity.get(edge.targetId) ?? nodePropagatedSeverity.get(edge.sourceId) ?? null
      : null;

    const x1 = srcNode.x + srcNode.width;
    const y1 = srcNode.y + srcNode.height / 2;
    const x2 = dstNode.x;
    const y2 = dstNode.y + dstNode.height / 2;

    const bezier = buildHorizontalBezier(x1, y1, x2, y2, isBackEdge, totalHeight);

    positionedEdges.push({
      id: edge.id,
      sourceId: srcNode.id,
      targetId: dstNode.id,
      kind: edge.kind,
      isOnVulnerablePath: isVulnEdge,
      maxSeverity: edgeSeverity,
      isBackEdge,
      x1,
      y1,
      x2,
      y2,
      ...bezier,
    });
  }

  return {
    columns,
    nodes: positionedNodes,
    edges: positionedEdges,
    nodeById,
    bounds: { width: totalWidth, height: totalHeight },
    cycleBackEdgeCount,
    vulnerableNodeIds,
    collapsedCveCount,
  };
}
