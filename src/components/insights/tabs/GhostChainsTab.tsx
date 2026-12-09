import { useMemo, useState } from 'react';
import type { GhostChainItem, GhostChainsResult, Severity } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';
import { compareSeverityDesc } from '../../topology/layeredDagLayout';
import { PanelStateView } from '../shared/PanelStateView';
import { PathReportNotice } from '../shared/PathReportNotice';
import { SeverityBadge } from '../shared/SeverityBadge';

interface GhostChainsTabProps {
  result: GhostChainsResult | null;
  activeChainId: string | null;
  neutralizedChainIds: Set<string>;
  onSelectChain: (chain: GhostChainItem) => void;
  onHoverChain: (chainId: string | null) => void;
}

const FILTER_OPTIONS: Array<Severity | 'ALL'> = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'];

/**
 * 幽靈漏洞傳導鏈頁籤（depth >= 2），點擊鎖定畫布高亮該條多跳紅鏈
 */
export function GhostChainsTab({
  result,
  activeChainId,
  neutralizedChainIds,
  onSelectChain,
  onHoverChain,
}: GhostChainsTabProps) {
  const { t, format } = useI18n();
  const [severityFilter, setSeverityFilter] = useState<Severity | 'ALL'>('ALL');

  const filteredChains = useMemo(() => {
    const chains = result?.chains ?? [];
    const list =
      severityFilter === 'ALL' ? [...chains] : chains.filter((c) => c.severity === severityFilter);
    // 依嚴重度由高到低、再依 CVSS 分數與跳數排序，讓最致命的幽靈鏈永遠排在最上方
    list.sort((a, b) => {
      const sevDiff = compareSeverityDesc(a.severity, b.severity);
      if (sevDiff !== 0) return sevDiff;
      const cvssDiff = (b.cvssScore ?? -1) - (a.cvssScore ?? -1);
      if (cvssDiff !== 0) return cvssDiff;
      return b.hops - a.hops;
    });
    return list;
  }, [result, severityFilter]);

  return (
    <div>
      <PathReportNotice report={result?.report} />

      <div className="cb-filter-row" role="group" aria-label={t.tabs.ghost}>
        {FILTER_OPTIONS.map((sev) => (
          <button
            key={sev}
            type="button"
            className="cb-filter-pill"
            aria-pressed={severityFilter === sev}
            onClick={() => setSeverityFilter(sev)}
          >
            {t.severity[sev]}
          </button>
        ))}
      </div>

      {filteredChains.length === 0 ? (
        <PanelStateView
          kind="empty"
          title={t.ghostTab.emptyCleanTitle}
          description={t.ghostTab.emptyCleanDesc}
        />
      ) : (
        <div className="cb-list">
          {filteredChains.map((chain) => {
            const isSelected = activeChainId === chain.id;
            const isCut = neutralizedChainIds.has(chain.id);
            const title = chain.cveId ?? chain.vulnerabilityId;

            return (
              <button
                key={chain.id}
                type="button"
                className="cb-row-card"
                data-selected={isSelected ? 'true' : 'false'}
                data-simulated={isCut ? 'true' : 'false'}
                onClick={() => onSelectChain(chain)}
                onMouseEnter={() => onHoverChain(chain.id)}
                onMouseLeave={() => onHoverChain(null)}
              >
                <div className="cb-row-head">
                  <span
                    className="cb-row-title"
                    style={isCut ? { textDecoration: 'line-through', color: 'var(--cb-green-ink)' } : undefined}
                  >
                    {title}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    {isCut && (
                      <span className="cb-chip" data-tone="green">
                        {t.topology.nodeFixed}
                      </span>
                    )}
                    <SeverityBadge severity={chain.severity} />
                  </div>
                </div>

                <div className="cb-path-preview">{chain.packagePathLabels.join(' → ')}</div>

                <div className="cb-row-meta">
                  <span className="cb-chip">{format(t.ghostTab.hops, { count: chain.hops })}</span>
                  <span className="cb-chip">{format(t.ghostTab.depthTag, { depth: chain.packageDepth })}</span>
                  {chain.cvssScore !== null && (
                    <span className="cb-chip cb-tabular">CVSS {chain.cvssScore.toFixed(1)}</span>
                  )}
                  {chain.fixedIn && (
                    <span style={{ color: 'var(--cb-ink-faint)' }}>
                      {format(t.ghostTab.fixedInRef, { version: chain.fixedIn })}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
