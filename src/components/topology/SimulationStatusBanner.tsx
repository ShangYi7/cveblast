import type { SimulationResult } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { RefreshIcon, ShieldIcon } from '../icons/BlueprintIcons';

interface SimulationStatusBannerProps {
  simulation: SimulationResult | null;
  totalCves: number;
  loading: boolean;
  onReset: () => void;
}

/**
 * 疊加於畫布頂部的松綠模擬修補橫幅（不推移畫布座標）
 */
export function SimulationStatusBanner({
  simulation,
  totalCves,
  loading,
  onReset,
}: SimulationStatusBannerProps) {
  const { t, format } = useI18n();

  if (!simulation && !loading) return null;

  return (
    <div className="cb-sim-banner" role="status" aria-live="polite">
      <div className="cb-sim-banner-text">
        <ShieldIcon size={15} />
        {loading || !simulation ? (
          <span>{t.simulateTab.calculating}</span>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className="cb-tabular">
              {format(t.topology.simBannerText, {
                removedChains: simulation.removedChainIds.length,
                totalChains:
                  simulation.removedChainIds.length + simulation.remainingChainIds.length,
                percent: simulation.reductionPercent.toFixed(2),
                neutralized: simulation.neutralizedCveIds.length,
                totalCves,
              })}
            </span>
            <span className="cb-sim-banner-sub cb-tabular">
              · {format(t.topology.simBannerRemain, { remaining: simulation.remainingCveIds.length })}
            </span>
          </div>
        )}
      </div>

      <button type="button" className="cb-btn cb-btn-sm" onClick={onReset}>
        <RefreshIcon size={12} />
        <span>{t.topology.simBannerReset}</span>
      </button>
    </div>
  );
}
