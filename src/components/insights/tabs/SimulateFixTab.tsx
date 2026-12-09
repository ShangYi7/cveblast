import type { PackageNode, SimulationResult, VulnerabilityNode } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';
import { PanelStateView } from '../shared/PanelStateView';
import { PathReportNotice } from '../shared/PathReportNotice';

interface SimulateFixTabProps {
  simulatedPackageIds: string[];
  simulationResult: SimulationResult | null;
  loading: boolean;
  error: unknown;
  pkgById: Map<string, PackageNode>;
  vulnById: Map<string, VulnerabilityNode>;
  onTogglePackage: (packageId: string) => void;
  onReset: () => void;
  onSelectNode: (nodeId: string) => void;
}

/**
 * What-If 路徑切斷模擬儀表板：誠實呈現 disclaimer 與 suggestedOverridesJson: null 設計
 */
export function SimulateFixTab({
  simulatedPackageIds,
  simulationResult,
  loading,
  error,
  pkgById,
  vulnById,
  onTogglePackage,
  onReset,
  onSelectNode,
}: SimulateFixTabProps) {
  const { t, format, formatErrorCode } = useI18n();

  if (simulatedPackageIds.length === 0) {
    return (
      <PanelStateView
        kind="empty"
        title={t.simulateTab.emptyTitle}
        description={t.simulateTab.emptyDesc}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <PathReportNotice report={simulationResult?.report} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <strong style={{ fontSize: 12.5 }}>
          {format(t.simulateTab.selectedHeading, { count: simulatedPackageIds.length })}
        </strong>
        <button type="button" className="cb-btn cb-btn-sm" onClick={onReset}>
          {t.simulateTab.resetAllBtn}
        </button>
      </div>

      <div className="cb-list">
        {simulatedPackageIds.map((pkgId) => {
          const pkg = pkgById.get(pkgId);
          return (
            <div key={pkgId} className="cb-row-card" data-simulated="true">
              <div className="cb-row-head">
                <button
                  type="button"
                  className="cb-row-title"
                  style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left' }}
                  onClick={() => onSelectNode(pkgId)}
                >
                  {pkg ? `${pkg.name}@${pkg.version}` : pkgId}
                </button>
                <button
                  type="button"
                  className="cb-btn cb-btn-sm"
                  onClick={() => onTogglePackage(pkgId)}
                >
                  {t.simulateTab.removeBtn}
                </button>
              </div>
              {pkg && (
                <div className="cb-mono" style={{ fontSize: 11, color: 'var(--cb-ink-faint)' }}>
                  {pkg.installPath || '(root)'}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {loading && <PanelStateView kind="loading" title={t.simulateTab.calculating} />}

      {Boolean(error) && (
        <PanelStateView
          kind="error"
          title={t.states.errorTitle}
          description={formatErrorCode(error).localized}
          detail={formatErrorCode(error).detail}
        />
      )}

      {simulationResult && !loading && (
        <>
          <div className="cb-receipt-grid">
            <div className="cb-receipt-cell">
              <div className="cb-receipt-label">{t.simulateTab.summaryCut}</div>
              <div className="cb-receipt-val cb-tabular" style={{ color: 'var(--cb-green)' }}>
                {simulationResult.neutralizedCveIds.length}
              </div>
            </div>
            <div className="cb-receipt-cell">
              <div className="cb-receipt-label">{t.simulateTab.summaryRemain}</div>
              <div className="cb-receipt-val cb-tabular" style={{ color: 'var(--cb-red)' }}>
                {simulationResult.remainingCveIds.length}
              </div>
            </div>
            <div className="cb-receipt-cell">
              <div className="cb-receipt-label">{t.simulateTab.summaryChains}</div>
              <div className="cb-receipt-val cb-tabular">
                {simulationResult.removedChainIds.length}/
                {simulationResult.removedChainIds.length +
                  simulationResult.remainingChainIds.length}
              </div>
            </div>
            <div className="cb-receipt-cell">
              <div className="cb-receipt-label">{t.simulateTab.summaryReduction}</div>
              <div className="cb-receipt-val cb-tabular">
                {simulationResult.reductionPercent.toFixed(2)}%
              </div>
            </div>
          </div>

          {simulationResult.disclaimer && (
            <div className="cb-note-box" data-tone="amber">
              {t.simulationNotice}
            </div>
          )}

          {simulationResult.neutralizedCveIds.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <strong style={{ fontSize: 12 }}>
                {format(t.simulateTab.neutralizedHeading, {
                  count: simulationResult.neutralizedCveIds.length,
                })}
              </strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {simulationResult.neutralizedCveIds.map((vid) => {
                  const v = vulnById.get(vid);
                  return (
                    <button
                      key={vid}
                      type="button"
                      className="cb-chip"
                      data-tone="green"
                      style={{ border: 0, textDecoration: 'line-through' }}
                      onClick={() => onSelectNode(vid)}
                    >
                      {v?.cveId ?? v?.ghsaId ?? vid}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {simulationResult.remainingCveIds.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <strong style={{ fontSize: 12 }}>
                {format(t.simulateTab.remainingHeading, {
                  count: simulationResult.remainingCveIds.length,
                })}
              </strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {simulationResult.remainingCveIds.map((vid) => {
                  const v = vulnById.get(vid);
                  return (
                    <button
                      key={vid}
                      type="button"
                      className="cb-chip"
                      data-tone="red"
                      style={{ border: 0 }}
                      onClick={() => onSelectNode(vid)}
                    >
                      {v?.cveId ?? v?.ghsaId ?? vid}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="cb-note-box">
            <div style={{ fontWeight: 600, marginBottom: 3 }}>{t.simulateTab.noOverridesTitle}</div>
            <div>{t.simulateTab.noOverridesDesc}</div>
          </div>
        </>
      )}
    </div>
  );
}
