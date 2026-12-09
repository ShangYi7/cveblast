import type { MouseEvent as ReactMouseEvent } from 'react';
import type { Severity } from '../../../shared/contracts';
import type { FocusHighlight } from '../../hooks/useCveBlastStore';
import type { ViewportTransform } from '../../hooks/useCanvasViewport';
import { useI18n } from '../../i18n';
import type {
  ColumnKey,
  CveClusterTier,
  LayeredLayoutResult,
  PositionedBezierEdge,
  PositionedNode,
} from './layeredDagLayout';
import type { HoverTooltipState } from './NodeHoverTooltip';

export interface EdgeVisualStyle {
  stroke: string;
  strokeWidth: number;
  opacity: number;
  dashed: boolean;
  hidden: boolean;
  state: 'neutralized' | 'active' | 'dim' | 'default';
}

export function severityStrokeColor(severity: Severity | null): string {
  switch (severity) {
    case 'CRITICAL':
    case 'HIGH':
      return '#C2302A';
    case 'MEDIUM':
      return '#B86B11';
    case 'LOW':
    case 'UNKNOWN':
      return '#5B6B7C';
    default:
      return '#0F4C81';
  }
}

/**
 * 單一共享的邊線視覺與四階透明度規則（SVG 與 Canvas 渲染器共用）：
 * - 預設總覽：高/嚴重 0.72、中 0.62、低/未知 0.48、純安全細絲 0.08
 * - 焦點聚焦：焦點路徑 1.00、非焦點所有邊壓低至 0.025（嚴格 <= 0.03）
 * - 模擬修補：已切斷漏洞邊平滑轉為松綠 #1C6B4A 虛線（5 4, alpha 0.68），殘留漏洞邊維持高對比實線（0.95）
 */
export function resolveEdgeVisualStyle(
  edge: PositionedBezierEdge,
  focus: FocusHighlight,
  simulationActive: boolean,
  neutralizedEdgeIds: Set<string>,
  remainingVulnEdgeIds: Set<string>,
): EdgeVisualStyle {
  const isFocusedEdge = focus.isActive && focus.edgeIds.has(edge.id);

  // 循環回邊平時隱藏，避免製造毛線球；僅在焦點聚焦包含該邊時以淡虛弧顯示
  if (edge.isBackEdge && !isFocusedEdge) {
    return {
      stroke: '#7A7E86',
      strokeWidth: 1,
      opacity: 0,
      dashed: true,
      hidden: true,
      state: 'dim',
    };
  }

  const isNeutralized = simulationActive && neutralizedEdgeIds.has(edge.id);
  const isRemainingVuln = simulationActive && remainingVulnEdgeIds.has(edge.id);

  if (focus.isActive) {
    if (isFocusedEdge) {
      if (isNeutralized) {
        return {
          stroke: '#1C6B4A',
          strokeWidth: 2.2,
          opacity: 0.92,
          dashed: true,
          hidden: false,
          state: 'neutralized',
        };
      }
      return {
        stroke: edge.isOnVulnerablePath ? severityStrokeColor(edge.maxSeverity) : '#0F4C81',
        strokeWidth: 2.5,
        opacity: 1,
        dashed: edge.isBackEdge,
        hidden: false,
        state: 'active',
      };
    }
    return {
      stroke: '#7A7E86',
      strokeWidth: 1,
      opacity: 0.025,
      dashed: false,
      hidden: false,
      state: 'dim',
    };
  }

  if (simulationActive) {
    if (isNeutralized) {
      return {
        stroke: '#1C6B4A',
        strokeWidth: 1.65,
        opacity: 0.68,
        dashed: true,
        hidden: false,
        state: 'neutralized',
      };
    }
    if (isRemainingVuln) {
      return {
        stroke: severityStrokeColor(edge.maxSeverity),
        strokeWidth: 2.2,
        opacity: 0.95,
        dashed: false,
        hidden: false,
        state: 'active',
      };
    }
    if (edge.isOnVulnerablePath) {
      return {
        stroke: severityStrokeColor(edge.maxSeverity),
        strokeWidth: 1.4,
        opacity: 0.25,
        dashed: false,
        hidden: false,
        state: 'default',
      };
    }
    return {
      stroke: '#7A7E86',
      strokeWidth: 1,
      opacity: 0.04,
      dashed: false,
      hidden: false,
      state: 'dim',
    };
  }

  if (edge.isOnVulnerablePath) {
    if (edge.maxSeverity === 'CRITICAL' || edge.maxSeverity === 'HIGH') {
      return { stroke: '#C2302A', strokeWidth: 1.8, opacity: 0.72, dashed: false, hidden: false, state: 'default' };
    }
    if (edge.maxSeverity === 'MEDIUM') {
      return { stroke: '#B86B11', strokeWidth: 1.5, opacity: 0.62, dashed: false, hidden: false, state: 'default' };
    }
    return { stroke: '#5B6B7C', strokeWidth: 1.3, opacity: 0.48, dashed: false, hidden: false, state: 'default' };
  }

  return {
    stroke: '#7A7E86',
    strokeWidth: 1,
    opacity: 0.08,
    dashed: false,
    hidden: false,
    state: 'default',
  };
}

interface LayeredSvgRendererProps {
  layout: LayeredLayoutResult;
  transform: ViewportTransform;
  focus: FocusHighlight;
  selectedNodeId: string | null;
  simulatedPackageIds: Set<string>;
  neutralizedCveIds: Set<string>;
  neutralizedEdgeIds: Set<string>;
  remainingVulnEdgeIds: Set<string>;
  simulationActive: boolean;
  onSelectNode: (nodeId: string) => void;
  onExpandCluster: (colKey: ColumnKey) => void;
  onExpandCveCluster: (tier: CveClusterTier) => void;
  onHoverNode: (hover: HoverTooltipState | null) => void;
}

/**
 * 向量精裝級 SVG 分層拓樸渲染器（可視節點 <= 260 時啟用，等寬文字與貝茲曲線零鋸齒）
 */
export function LayeredSvgRenderer({
  layout,
  transform,
  focus,
  selectedNodeId,
  simulatedPackageIds,
  neutralizedCveIds,
  neutralizedEdgeIds,
  remainingVulnEdgeIds,
  simulationActive,
  onSelectNode,
  onExpandCluster,
  onExpandCveCluster,
  onHoverNode,
}: LayeredSvgRendererProps) {
  const { t, format } = useI18n();

  // 先畫背景細絲，再畫涉漏與焦點邊，確保高風險與松綠切斷邊永遠在最上層
  const orderedEdges = [...layout.edges].sort((a, b) => {
    const score = (e: PositionedBezierEdge) => {
      if (focus.isActive && focus.edgeIds.has(e.id)) return 4;
      if (simulationActive && remainingVulnEdgeIds.has(e.id)) return 3;
      if (simulationActive && neutralizedEdgeIds.has(e.id)) return 2;
      if (e.isOnVulnerablePath) return 1;
      return 0;
    };
    return score(a) - score(b);
  });

  const handleNodeMouseMove = (node: PositionedNode, event: ReactMouseEvent<SVGGElement>) => {
    onHoverNode({ node, clientX: event.clientX, clientY: event.clientY });
  };

  return (
    <svg
      width="100%"
      height="100%"
      role="img"
      aria-label={t.brand.subtitle}
      style={{ display: 'block', userSelect: 'none' }}
    >
      <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}>
        {/* 垂直分層製圖參考虛線 */}
        {layout.columns.map((col) => (
          <line
            key={`rule-${col.key}`}
            x1={col.x}
            y1={0}
            x2={col.x}
            y2={layout.bounds.height}
            stroke="#E4E1D8"
            strokeWidth={1}
            strokeDasharray="3 5"
          />
        ))}

        {/* 水平三次貝茲曲線邊 */}
        {orderedEdges.map((edge) => {
          const style = resolveEdgeVisualStyle(
            edge,
            focus,
            simulationActive,
            neutralizedEdgeIds,
            remainingVulnEdgeIds,
          );
          if (style.hidden) return null;
          return (
            <path
              key={edge.id}
              d={edge.svgPath}
              className="cb-edge-path"
              data-state={style.state}
              stroke={style.stroke}
              strokeWidth={style.strokeWidth}
              strokeOpacity={style.opacity}
              strokeDasharray={style.dashed ? '5 4' : undefined}
              strokeLinecap="round"
            />
          );
        })}

        {/* 節點藍圖卡片 */}
        {layout.nodes.map((node) => {
          const isSelected = selectedNodeId === node.id;
          const isDimmed = focus.isActive && !focus.nodeIds.has(node.id);
          const isSimTarget = simulatedPackageIds.has(node.id);
          const isNeutralizedCve = node.kind === 'vulnerability' && neutralizedCveIds.has(node.id);

          if (node.kind === 'project') {
            return (
              <g
                key={node.id}
                className="cb-node-group"
                data-interactive-node="true"
                transform={`translate(${node.x}, ${node.y})`}
                opacity={isDimmed ? 0.25 : 1}
                onClick={() => onSelectNode(node.id)}
                onMouseMove={(e) => handleNodeMouseMove(node, e)}
                onMouseLeave={() => onHoverNode(null)}
              >
                <rect
                  className="cb-node-card"
                  width={node.width}
                  height={node.height}
                  rx={6}
                  fill="#15171A"
                  stroke={isSelected ? '#0F4C81' : '#15171A'}
                  strokeWidth={isSelected ? 2 : 1}
                />
                <text
                  x={12}
                  y={21}
                  fill="#FCFBF8"
                  fontSize={12.5}
                  fontWeight={600}
                  fontFamily="var(--cb-font-sans)"
                >
                  {node.label}
                </text>
                <text
                  x={12}
                  y={38}
                  fill="#C4C0B5"
                  fontSize={10.5}
                  fontFamily="var(--cb-font-mono)"
                >
                  {node.sublabel}
                </text>
              </g>
            );
          }

          if (node.kind === 'safe_cluster') {
            return (
              <g
                key={node.id}
                className="cb-node-group"
                data-interactive-node="true"
                transform={`translate(${node.x}, ${node.y})`}
                opacity={focus.isActive ? 0.16 : 0.92}
                onClick={() => onExpandCluster(node.columnKey)}
                onMouseMove={(e) => handleNodeMouseMove(node, e)}
                onMouseLeave={() => onHoverNode(null)}
              >
                <rect
                  className="cb-node-card"
                  width={node.width}
                  height={node.height}
                  rx={5}
                  fill="#F1EFE9"
                  stroke="#C4C0B5"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
                <text
                  x={node.width / 2}
                  y={19}
                  textAnchor="middle"
                  fill="#484C52"
                  fontSize={11}
                  fontWeight={500}
                  fontFamily="var(--cb-font-mono)"
                >
                  {format(t.topology.collapsedLabel, { count: node.collapsedCount ?? 0 })}
                </text>
              </g>
            );
          }

          if (node.kind === 'cve_cluster') {
            const stripeColor = severityStrokeColor(node.severity);
            const fillColor =
              node.cveClusterTier === 'CRITICAL_HIGH'
                ? '#FCEAE9'
                : node.cveClusterTier === 'MEDIUM'
                  ? '#FBF1E1'
                  : '#ECEFF2';
            return (
              <g
                key={node.id}
                className="cb-node-group"
                data-interactive-node="true"
                transform={`translate(${node.x}, ${node.y})`}
                opacity={isDimmed ? 0.2 : 0.96}
                onClick={() => node.cveClusterTier && onExpandCveCluster(node.cveClusterTier)}
                onMouseMove={(e) => handleNodeMouseMove(node, e)}
                onMouseLeave={() => onHoverNode(null)}
              >
                <rect
                  className="cb-node-card"
                  width={node.width}
                  height={node.height}
                  rx={6}
                  fill={fillColor}
                  stroke={stripeColor}
                  strokeWidth={1.1}
                  strokeDasharray="4 3"
                />
                <rect x={0} y={0} width={4} height={node.height} rx={2} fill={stripeColor} />
                <text
                  x={11}
                  y={16}
                  fill="#15171A"
                  fontSize={11.5}
                  fontWeight={600}
                  fontFamily="var(--cb-font-mono)"
                >
                  {format(t.topology.collapsedCveLabel, { count: node.collapsedCount ?? 0 })}
                </text>
                <text
                  x={11}
                  y={29}
                  fill="#484C52"
                  fontSize={10}
                  fontFamily="var(--cb-font-mono)"
                >
                  {node.sublabel}
                </text>
              </g>
            );
          }

          if (node.kind === 'vulnerability') {
            const stripeColor = isNeutralizedCve ? '#1C6B4A' : severityStrokeColor(node.severity);
            const cardFill = isNeutralizedCve ? '#E4F3EC' : '#FCFBF8';
            const borderColor = isSelected
              ? '#0F4C81'
              : isNeutralizedCve
                ? '#1C6B4A'
                : node.severity === 'CRITICAL' || node.severity === 'HIGH'
                  ? 'rgba(194, 48, 42, 0.42)'
                  : '#DDD9CF';

            return (
              <g
                key={node.id}
                className="cb-node-group"
                data-interactive-node="true"
                transform={`translate(${node.x}, ${node.y})`}
                opacity={isDimmed ? 0.18 : 1}
                onClick={() => onSelectNode(node.id)}
                onMouseMove={(e) => handleNodeMouseMove(node, e)}
                onMouseLeave={() => onHoverNode(null)}
              >
                <rect
                  className="cb-node-card"
                  width={node.width}
                  height={node.height}
                  rx={6}
                  fill={cardFill}
                  stroke={borderColor}
                  strokeWidth={isSelected ? 2 : 1.1}
                />
                <rect x={0} y={0} width={4} height={node.height} rx={2} fill={stripeColor} />
                <text
                  x={12}
                  y={17}
                  fill={isNeutralizedCve ? '#0E422C' : '#15171A'}
                  fontSize={11.5}
                  fontWeight={600}
                  fontFamily="var(--cb-font-mono)"
                  textDecoration={isNeutralizedCve ? 'line-through' : undefined}
                >
                  {node.label}
                </text>
                <text
                  x={12}
                  y={33}
                  fill={isNeutralizedCve ? '#1C6B4A' : '#484C52'}
                  fontSize={10.5}
                  fontFamily="var(--cb-font-mono)"
                >
                  {node.sublabel}
                </text>
                {isNeutralizedCve && (
                  <g transform={`translate(${node.width - 36}, 6)`}>
                    <rect width={30} height={14} rx={3} fill="#1C6B4A" />
                    <text
                      x={15}
                      y={10.5}
                      textAnchor="middle"
                      fill="#FCFBF8"
                      fontSize={9}
                      fontWeight={700}
                      fontFamily="var(--cb-font-mono)"
                    >
                      {t.topology.nodeFixed}
                    </text>
                  </g>
                )}
              </g>
            );
          }

          // Package Node
          const isDirect = node.pkg?.isDirect ?? false;
          const stripeColor = isSimTarget
            ? '#1C6B4A'
            : node.isMinimalFix
              ? '#B86B11'
              : node.isOnVulnerablePath
                ? severityStrokeColor(node.severity)
                : isDirect
                  ? '#0F4C81'
                  : '#C4C0B5';

          const cardFill = isSimTarget
            ? '#E4F3EC'
            : node.isMinimalFix
              ? '#FBF1E1'
              : '#FCFBF8';

          const borderColor = isSelected
            ? '#0F4C81'
            : isSimTarget
              ? '#1C6B4A'
              : node.isMinimalFix
                ? '#B86B11'
                : node.isOnVulnerablePath
                  ? 'rgba(194, 48, 42, 0.32)'
                  : '#DDD9CF';

          const showTwoLines = node.height >= 38;

          return (
            <g
              key={node.id}
              className="cb-node-group"
              data-interactive-node="true"
              transform={`translate(${node.x}, ${node.y})`}
              opacity={isDimmed ? 0.16 : 1}
              onClick={() => onSelectNode(node.id)}
              onMouseMove={(e) => handleNodeMouseMove(node, e)}
              onMouseLeave={() => onHoverNode(null)}
            >
              <rect
                className="cb-node-card"
                width={node.width}
                height={node.height}
                rx={6}
                fill={cardFill}
                stroke={borderColor}
                strokeWidth={isSelected ? 2 : isSimTarget || node.isMinimalFix ? 1.5 : 1}
              />
              <rect
                x={0}
                y={0}
                width={node.isOnVulnerablePath || isSimTarget || node.isMinimalFix ? 3.5 : 3}
                height={node.height}
                rx={2}
                fill={stripeColor}
              />
              <text
                x={10}
                y={showTwoLines ? 17 : 20}
                fill="#15171A"
                fontSize={11.5}
                fontWeight={node.isOnVulnerablePath || node.isMinimalFix ? 600 : 500}
                fontFamily="var(--cb-font-mono)"
              >
                {node.label}
              </text>
              {showTwoLines && (
                <text
                  x={10}
                  y={32}
                  fill="#686D75"
                  fontSize={10.5}
                  fontFamily="var(--cb-font-mono)"
                >
                  {node.sublabel}
                </text>
              )}
              {(isSimTarget || node.isMinimalFix) && (
                <g transform={`translate(${node.width - 34}, 5)`}>
                  <rect width={28} height={14} rx={3} fill={isSimTarget ? '#1C6B4A' : '#B86B11'} />
                  <text
                    x={14}
                    y={10.5}
                    textAnchor="middle"
                    fill="#FCFBF8"
                    fontSize={8.5}
                    fontWeight={700}
                    fontFamily="var(--cb-font-mono)"
                  >
                    {isSimTarget ? t.topology.nodeSimBadge : t.topology.nodeFixBadge}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
