import { useI18n } from '../../i18n';
import type { TopologyVisibilityMode } from './layeredDagLayout';

interface TopologyLegendBarProps {
  visibilityMode: TopologyVisibilityMode;
  onChangeVisibility: (mode: TopologyVisibilityMode) => void;
  rendererMode: 'svg' | 'canvas';
  cycleBackEdgeCount: number;
}

/**
 * 左下角緊湊高對比圖例與 Vulnerable Paths / All Deps 兩段式降噪切換（絕不與右側縮放控制重疊）
 */
export function TopologyLegendBar({
  visibilityMode,
  onChangeVisibility,
  rendererMode,
  cycleBackEdgeCount,
}: TopologyLegendBarProps) {
  const { t, format } = useI18n();

  return (
    <div
      className="cb-legend-bar"
      title={
        cycleBackEdgeCount > 0
          ? format(t.topology.cycleHiddenNote, { count: cycleBackEdgeCount })
          : undefined
      }
    >
      <div className="cb-segmented" role="group" aria-label={t.topology.modeSpine}>
        <button
          type="button"
          aria-pressed={visibilityMode === 'vulnerable_spine'}
          onClick={() => onChangeVisibility('vulnerable_spine')}
        >
          {t.topology.modeSpine}
        </button>
        <button
          type="button"
          aria-pressed={visibilityMode === 'all_deps'}
          onClick={() => onChangeVisibility('all_deps')}
        >
          {t.topology.modeAll}
        </button>
      </div>

      <div className="cb-legend-items">
        <span className="cb-legend-item">
          <span className="cb-legend-swatch" data-kind="safe" />
          <span>{t.topology.legendSafe}</span>
        </span>
        <span className="cb-legend-item">
          <span className="cb-legend-swatch" data-kind="vuln" />
          <span>{t.topology.legendVuln}</span>
        </span>
        <span className="cb-legend-item">
          <span className="cb-legend-swatch" data-kind="fix" />
          <span>{t.topology.legendFix}</span>
        </span>
        <span className="cb-legend-item">
          <span className="cb-legend-swatch" data-kind="neutralized" />
          <span>{t.topology.legendNeutralized}</span>
        </span>
      </div>

      <span className="cb-chip cb-legend-renderer">
        {rendererMode === 'svg' ? t.topology.canvasBadgeSvg : t.topology.canvasBadgeCanvas}
      </span>
    </div>
  );
}
