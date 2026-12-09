import { useEffect, useMemo, useState } from 'react';
import type { SimulationResult } from '../../../shared/contracts';
import type { FocusHighlight } from '../../hooks/useCveBlastStore';
import type { ViewportTransform } from '../../hooks/useCanvasViewport';
import { useI18n } from '../../i18n';
import type {
  ColumnKey,
  CveClusterTier,
  LayeredLayoutResult,
  TopologyVisibilityMode,
} from './layeredDagLayout';
import { ColumnHeaderStrip } from './ColumnHeaderStrip';
import { LayeredCanvasRenderer } from './LayeredCanvasRenderer';
import { LayeredSvgRenderer } from './LayeredSvgRenderer';
import { NodeHoverTooltip, type HoverTooltipState } from './NodeHoverTooltip';
import { SimulationStatusBanner } from './SimulationStatusBanner';
import { TopologyControls } from './TopologyControls';
import { TopologyLegendBar } from './TopologyLegendBar';

const SVG_NODE_THRESHOLD = 260;

interface TopologyAtlasStageProps {
  layout: LayeredLayoutResult | null;
  totalCves: number;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  visibilityMode: TopologyVisibilityMode;
  onChangeVisibility: (mode: TopologyVisibilityMode) => void;
  focus: FocusHighlight;
  selectedNodeId: string | null;
  simulatedPackageIds: string[];
  simulationResult: SimulationResult | null;
  simulationLoading: boolean;
  onResetSimulation: () => void;
  onSelectNode: (nodeId: string | null) => void;
  onExpandCluster: (colKey: ColumnKey) => void;
  onExpandCveCluster: (tier: CveClusterTier) => void;
  onClearFocus: () => void;
  viewport: {
    containerRef: React.RefObject<HTMLDivElement | null>;
    transform: ViewportTransform;
    dragging: boolean;
    fitToBounds: (bounds: { width: number; height: number }) => void;
    zoomBy: (factor: number) => void;
    onWheel: React.WheelEventHandler<HTMLDivElement>;
    onPointerDown: React.PointerEventHandler<HTMLDivElement>;
    onPointerMove: React.PointerEventHandler<HTMLDivElement>;
    onPointerUp: React.PointerEventHandler<HTMLDivElement>;
  };
}

/**
 * 中央分層貝茲拓樸舞台：自動於 SVG (<= 260 節點) 與 High-DPI Canvas (> 260) 間切換
 */
export function TopologyAtlasStage({
  layout,
  totalCves,
  loading,
  error,
  onRetry,
  visibilityMode,
  onChangeVisibility,
  focus,
  selectedNodeId,
  simulatedPackageIds,
  simulationResult,
  simulationLoading,
  onResetSimulation,
  onSelectNode,
  onExpandCluster,
  onExpandCveCluster,
  onClearFocus,
  viewport,
}: TopologyAtlasStageProps) {
  const { t, formatErrorCode } = useI18n();
  const [hover, setHover] = useState<HoverTooltipState | null>(null);

  const simulatedSet = useMemo(() => new Set(simulatedPackageIds), [simulatedPackageIds]);
  const neutralizedCveSet = useMemo(
    () => new Set(simulationResult?.neutralizedCveIds ?? []),
    [simulationResult],
  );
  const neutralizedEdgeSet = useMemo(
    () => new Set(simulationResult?.neutralizedEdgeIds ?? []),
    [simulationResult],
  );
  const remainingVulnEdgeSet = useMemo(
    () => new Set(simulationResult?.remainingVulnEdgeIds ?? []),
    [simulationResult],
  );

  const simulationActive = simulatedPackageIds.length > 0 && simulationResult !== null;

  const { fitToBounds } = viewport;

  // 新圖或佈局大幅改變時自動 Fit-to-View
  const boundsKey = layout ? `${layout.bounds.width}x${layout.bounds.height}-${layout.columns.length}` : '';
  useEffect(() => {
    if (!layout) return;
    const raf = requestAnimationFrame(() => {
      fitToBounds(layout.bounds);
    });
    return () => cancelAnimationFrame(raf);
  }, [boundsKey, fitToBounds, layout]);

  if (loading && !layout) {
    return (
      <div style={{ padding: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
        <div className="cb-state-box" style={{ maxWidth: 420, width: '100%' }}>
          <div className="cb-state-title">{t.states.loadingGraph}</div>
          <div className="cb-skeleton-line" style={{ width: '82%' }} />
          <div className="cb-skeleton-line" style={{ width: '64%' }} />
        </div>
      </div>
    );
  }

  if (error && !layout) {
    const parsed = formatErrorCode(error);
    return (
      <div style={{ padding: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
        <div className="cb-state-box" style={{ maxWidth: 460, width: '100%' }}>
          <div className="cb-state-title">{t.states.errorTitle}</div>
          <p className="cb-state-desc">{parsed.localized}</p>
          {parsed.detail && (
            <pre className="cb-code-block" style={{ maxHeight: 110 }}>
              {parsed.detail}
            </pre>
          )}
          <div>
            <button type="button" className="cb-btn cb-btn-primary" onClick={onRetry}>
              {t.states.retryBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!layout) {
    return (
      <div style={{ padding: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
        <div className="cb-state-box" style={{ maxWidth: 420 }}>
          <div className="cb-state-title">{t.topology.emptyGraphTitle}</div>
          <p className="cb-state-desc">{t.topology.emptyGraphDesc}</p>
          <div>
            <button type="button" className="cb-btn" onClick={onRetry}>
              {t.topology.retryLoad}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const rendererMode: 'svg' | 'canvas' =
    layout.nodes.length <= SVG_NODE_THRESHOLD ? 'svg' : 'canvas';

  return (
    <>
      <ColumnHeaderStrip columns={layout.columns} transform={viewport.transform} />

      <SimulationStatusBanner
        simulation={simulationResult}
        totalCves={totalCves}
        loading={simulationLoading}
        onReset={onResetSimulation}
      />

      <div
        ref={viewport.containerRef}
        className="cb-canvas-viewport"
        data-dragging={viewport.dragging ? 'true' : 'false'}
        onWheel={viewport.onWheel}
        onPointerDown={viewport.onPointerDown}
        onPointerMove={viewport.onPointerMove}
        onPointerUp={viewport.onPointerUp}
        onPointerCancel={viewport.onPointerUp}
        onDoubleClick={() => onClearFocus()}
      >
        {rendererMode === 'svg' ? (
          <LayeredSvgRenderer
            layout={layout}
            transform={viewport.transform}
            focus={focus}
            selectedNodeId={selectedNodeId}
            simulatedPackageIds={simulatedSet}
            neutralizedCveIds={neutralizedCveSet}
            neutralizedEdgeIds={neutralizedEdgeSet}
            remainingVulnEdgeIds={remainingVulnEdgeSet}
            simulationActive={simulationActive}
            onSelectNode={(id) => onSelectNode(id)}
            onExpandCluster={onExpandCluster}
            onExpandCveCluster={onExpandCveCluster}
            onHoverNode={setHover}
          />
        ) : (
          <LayeredCanvasRenderer
            layout={layout}
            transform={viewport.transform}
            focus={focus}
            selectedNodeId={selectedNodeId}
            simulatedPackageIds={simulatedSet}
            neutralizedCveIds={neutralizedCveSet}
            neutralizedEdgeIds={neutralizedEdgeSet}
            remainingVulnEdgeIds={remainingVulnEdgeSet}
            simulationActive={simulationActive}
            onSelectNode={(id) => onSelectNode(id)}
            onExpandCluster={onExpandCluster}
            onExpandCveCluster={onExpandCveCluster}
            onHoverNode={setHover}
          />
        )}

        <div className="cb-stage-footer">
          <TopologyLegendBar
            visibilityMode={visibilityMode}
            onChangeVisibility={onChangeVisibility}
            rendererMode={rendererMode}
            cycleBackEdgeCount={layout.cycleBackEdgeCount}
          />

          <TopologyControls
            scale={viewport.transform.scale}
            hasFocus={focus.isActive}
            onZoomIn={() => viewport.zoomBy(1.22)}
            onZoomOut={() => viewport.zoomBy(0.82)}
            onFitView={() => viewport.fitToBounds(layout.bounds)}
            onResetFocus={onClearFocus}
          />
        </div>
      </div>

      <NodeHoverTooltip hover={hover} />
    </>
  );
}
