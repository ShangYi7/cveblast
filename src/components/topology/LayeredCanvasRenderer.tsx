import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react';
import type { FocusHighlight } from '../../hooks/useCveBlastStore';
import type { ViewportTransform } from '../../hooks/useCanvasViewport';
import type { ColumnKey, CveClusterTier, LayeredLayoutResult, PositionedNode } from './layeredDagLayout';
import { resolveEdgeVisualStyle, severityStrokeColor } from './LayeredSvgRenderer';
import type { HoverTooltipState } from './NodeHoverTooltip';

interface LayeredCanvasRendererProps {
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * 超大型全展開模式（> 260 可視節點）自動啟用的 High-DPI Canvas 渲染器，
 * 共享同一份 LayeredLayoutResult 與四階透明度樣式，確保千級節點 60fps 互動。
 */
export function LayeredCanvasRenderer({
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
}: LayeredCanvasRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.scale, transform.scale);

    // 垂直分層參考虛線
    ctx.save();
    ctx.strokeStyle = '#E4E1D8';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    for (const col of layout.columns) {
      ctx.beginPath();
      ctx.moveTo(col.x, 0);
      ctx.lineTo(col.x, layout.bounds.height);
      ctx.stroke();
    }
    ctx.restore();

    // 水平三次貝茲曲線邊
    for (const edge of layout.edges) {
      const style = resolveEdgeVisualStyle(
        edge,
        focus,
        simulationActive,
        neutralizedEdgeIds,
        remainingVulnEdgeIds,
      );
      if (style.hidden) continue;

      ctx.save();
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.strokeWidth;
      ctx.globalAlpha = style.opacity;
      if (style.dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(edge.x1, edge.y1);
      ctx.bezierCurveTo(edge.cx1, edge.cy1, edge.cx2, edge.cy2, edge.x2, edge.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 節點卡片
    for (const node of layout.nodes) {
      const isSelected = selectedNodeId === node.id;
      const isDimmed = focus.isActive && !focus.nodeIds.has(node.id);
      const isSimTarget = simulatedPackageIds.has(node.id);
      const isNeutralizedCve = node.kind === 'vulnerability' && neutralizedCveIds.has(node.id);

      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.18 : 1;

      const fill =
        node.kind === 'project'
          ? '#15171A'
          : node.kind === 'safe_cluster'
            ? '#F1EFE9'
            : node.kind === 'cve_cluster'
              ? node.cveClusterTier === 'CRITICAL_HIGH'
                ? '#FCEAE9'
                : node.cveClusterTier === 'MEDIUM'
                  ? '#FBF1E1'
                  : '#ECEFF2'
              : isNeutralizedCve || isSimTarget
                ? '#E4F3EC'
                : node.isMinimalFix
                  ? '#FBF1E1'
                  : '#FCFBF8';

      const stroke = isSelected
        ? '#0F4C81'
        : node.kind === 'cve_cluster'
          ? severityStrokeColor(node.severity)
          : isSimTarget || isNeutralizedCve
            ? '#1C6B4A'
            : node.isMinimalFix
              ? '#B86B11'
              : '#DDD9CF';

      drawRoundedRect(ctx, node.x, node.y, node.width, node.height, 6);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isSelected ? 2 : 1;
      if (node.kind === 'safe_cluster' || node.kind === 'cve_cluster') ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (node.kind !== 'project' && node.kind !== 'safe_cluster') {
        const stripe = isSimTarget || isNeutralizedCve
          ? '#1C6B4A'
          : node.isMinimalFix
            ? '#B86B11'
            : node.isOnVulnerablePath
              ? severityStrokeColor(node.severity)
              : node.pkg?.isDirect
                ? '#0F4C81'
                : '#C4C0B5';
        ctx.fillStyle = stripe;
        ctx.fillRect(node.x, node.y + 1, 3.5, node.height - 2);
      }

      ctx.fillStyle = node.kind === 'project' ? '#FCFBF8' : '#15171A';
      ctx.font = '600 11.5px "JetBrains Mono", monospace';
      ctx.fillText(node.label, node.x + 10, node.y + (node.height >= 38 ? 17 : 20), node.width - 18);

      if (node.height >= 38) {
        ctx.fillStyle = node.kind === 'project' ? '#C4C0B5' : '#686D75';
        ctx.font = '400 10.5px "JetBrains Mono", monospace';
        ctx.fillText(node.sublabel, node.x + 10, node.y + 32, node.width - 18);
      }

      ctx.restore();
    }

    ctx.restore();
  }, [
    layout,
    transform,
    focus,
    selectedNodeId,
    simulatedPackageIds,
    neutralizedCveIds,
    neutralizedEdgeIds,
    remainingVulnEdgeIds,
    simulationActive,
  ]);

  const hitTest = (event: ReactMouseEvent<HTMLCanvasElement>): PositionedNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const wx = (event.clientX - rect.left - transform.x) / transform.scale;
    const wy = (event.clientY - rect.top - transform.y) / transform.scale;
    for (let i = layout.nodes.length - 1; i >= 0; i -= 1) {
      const n = layout.nodes[i];
      if (wx >= n.x && wx <= n.x + n.width && wy >= n.y && wy <= n.y + n.height) {
        return n;
      }
    }
    return null;
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', width: '100%', height: '100%' }}
      onMouseMove={(e) => {
        const hit = hitTest(e);
        onHoverNode(hit ? { node: hit, clientX: e.clientX, clientY: e.clientY } : null);
      }}
      onMouseLeave={() => onHoverNode(null)}
      onClick={(e) => {
        const hit = hitTest(e);
        if (!hit) return;
        if (hit.kind === 'safe_cluster') onExpandCluster(hit.columnKey);
        else if (hit.kind === 'cve_cluster' && hit.cveClusterTier) onExpandCveCluster(hit.cveClusterTier);
        else onSelectNode(hit.id);
      }}
    />
  );
}
