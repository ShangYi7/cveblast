import { useI18n } from '../../i18n';
import { FitIcon, MinusIcon, PlusIcon, RefreshIcon } from '../icons/BlueprintIcons';

interface TopologyControlsProps {
  scale: number;
  hasFocus: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onResetFocus: () => void;
}

/**
 * 右下角畫布縮放、置中與焦點重設控制列
 */
export function TopologyControls({
  scale,
  hasFocus,
  onZoomIn,
  onZoomOut,
  onFitView,
  onResetFocus,
}: TopologyControlsProps) {
  const { t } = useI18n();

  return (
    <div className="cb-canvas-controls">
      <button
        type="button"
        className="cb-btn cb-btn-ghost cb-btn-sm"
        onClick={onZoomOut}
        aria-label={t.topology.zoomOut}
        title={t.topology.zoomOut}
      >
        <MinusIcon size={13} />
      </button>
      <span className="cb-zoom-label">{Math.round(scale * 100)}%</span>
      <button
        type="button"
        className="cb-btn cb-btn-ghost cb-btn-sm"
        onClick={onZoomIn}
        aria-label={t.topology.zoomIn}
        title={t.topology.zoomIn}
      >
        <PlusIcon size={13} />
      </button>
      <button
        type="button"
        className="cb-btn cb-btn-ghost cb-btn-sm"
        onClick={onFitView}
        aria-label={t.topology.fitView}
        title={t.topology.fitView}
      >
        <FitIcon size={13} />
      </button>
      {hasFocus && (
        <button
          type="button"
          className="cb-btn cb-btn-sm"
          onClick={onResetFocus}
          aria-label={t.topology.resetFocus}
        >
          <RefreshIcon size={12} />
          <span>{t.topology.resetFocus}</span>
        </button>
      )}
    </div>
  );
}
