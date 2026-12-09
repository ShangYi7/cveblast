import type { MinimalFixResult } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';
import { PanelStateView } from '../shared/PanelStateView';
import { PathReportNotice } from '../shared/PathReportNotice';

interface MinimalFixTabProps {
  result: MinimalFixResult | null;
  simulatedPackageIds: string[];
  onToggleSimulate: (packageId: string) => void;
  onSimulateTop: (count: number) => void;
  onResetSimulation: () => void;
  onSelectNode: (nodeId: string) => void;
}

/**
 * 最小修補集頁籤（Greedy Set Cover）：誠實標註非全域最優、支援 recommendedVersion: null 與一鍵勾選即時模擬
 */
export function MinimalFixTab({
  result,
  simulatedPackageIds,
  onToggleSimulate,
  onSimulateTop,
  onResetSimulation,
  onSelectNode,
}: MinimalFixTabProps) {
  const { t, format } = useI18n();
  const candidates = result?.candidates ?? [];
  const simSet = new Set(simulatedPackageIds);

  return (
    <div>
      <PathReportNotice report={result?.report} />

      <div className="cb-note-box" style={{ marginBottom: 8 }}>
        <div>{t.minFixTab.algorithmNote}</div>
        {result?.disclaimer && (
          <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--cb-ink-faint)' }}>{t.simulationNotice}</div>
        )}
      </div>

      {candidates.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <button
            type="button"
            className="cb-btn cb-btn-primary cb-btn-sm"
            onClick={() => onSimulateTop(Math.min(2, candidates.length))}
          >
            {format(t.minFixTab.selectAllTop, { count: Math.min(2, candidates.length) })}
          </button>
          {simulatedPackageIds.length > 0 && (
            <button type="button" className="cb-btn cb-btn-sm" onClick={onResetSimulation}>
              {t.minFixTab.clearSim}
            </button>
          )}
        </div>
      )}

      {candidates.length === 0 ? (
        <PanelStateView
          kind="empty"
          title={t.minFixTab.emptyTitle}
          description={t.minFixTab.emptyDesc}
        />
      ) : (
        <div className="cb-list">
          {candidates.map((item) => {
            const checked = simSet.has(item.packageId);
            const pct = Math.min(100, Math.max(0, Math.round(item.coveragePercent)));

            return (
              <div
                key={item.packageId}
                className="cb-row-card"
                data-simulated={checked ? 'true' : 'false'}
              >
                <div className="cb-fix-row">
                  <input
                    type="checkbox"
                    className="cb-checkbox"
                    checked={checked}
                    aria-label={format(t.minFixTab.checkboxAria, { name: item.packageName })}
                    onChange={() => onToggleSimulate(item.packageId)}
                  />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div className="cb-row-head">
                      <button
                        type="button"
                        className="cb-row-title"
                        style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left' }}
                        onClick={() => onSelectNode(item.packageId)}
                      >
                        {item.packageName}@{item.currentVersion}
                      </button>
                      <span className="cb-chip" data-tone={checked ? 'green' : 'amber'}>
                        {t.minFixTab.strategyCut}
                      </span>
                    </div>

                    <div style={{ fontSize: 11.5, color: 'var(--cb-ink-secondary)' }}>
                      {item.recommendedVersion !== null
                        ? format(t.minFixTab.versionLabel, { version: item.recommendedVersion })
                        : t.minFixTab.versionNull}
                    </div>

                    <div className="cb-meter-track">
                      <div
                        className="cb-meter-fill"
                        data-tone={checked ? 'green' : undefined}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="cb-row-meta cb-tabular">
                      <span>
                        {format(t.minFixTab.killsMeta, {
                          chains: item.eliminatesChainCount,
                          cves: item.eliminatesCveIds.length,
                          percent: pct,
                        })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
