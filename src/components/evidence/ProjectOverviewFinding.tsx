import type { MinimalFixResult, SupplyChainGraph, SupplyChainSummary } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { PathReportNotice } from '../insights/shared/PathReportNotice';

interface ProjectOverviewFindingProps {
  graph: SupplyChainGraph;
  summary: SupplyChainSummary | null;
  minimalFixResult: MinimalFixResult | null;
  onSimulateTop: (count: number) => void;
  onViewGhostTab: () => void;
}

/**
 * 未選取節點時的預設「本專案核心安全發現卡」，永遠不呈現空白提示
 */
export function ProjectOverviewFinding({
  graph,
  summary,
  minimalFixResult,
  onSimulateTop,
  onViewGhostTab,
}: ProjectOverviewFindingProps) {
  const { t, format } = useI18n();
  const totalVulns = summary?.vulnerabilities ?? graph.vulnerabilities.length;
  const ghostVulns = summary?.ghostVulnerabilities ?? 0;
  const fixCount = minimalFixResult?.candidates.length ?? 0;
  const coveragePct = Math.round(minimalFixResult?.coveragePercent ?? 0);
  const modeName =
    graph.receipt.mode === 'offline_snapshot'
      ? t.honesty.modeOffline
      : t.honesty.modeLive;

  return (
    <>
      <div className="cb-section-block">
        <h2 className="cb-section-title">{t.overview.heading}</h2>

        <PathReportNotice report={summary?.report} />

        {totalVulns === 0 ? (
          <div className="cb-note-box" data-tone="green">
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.overview.cleanTitle}</div>
            <div>
              {format(t.overview.cleanDesc, {
                mode: modeName,
                packages: graph.packages.length,
              })}
            </div>
            {graph.receipt.mode === 'offline_snapshot' && graph.snapshotCoverage.unmatched > 0 && (
              <div style={{ marginTop: 6, color: 'var(--cb-amber-ink)' }}>
                {format(t.overview.cleanCaveat, { unmatched: graph.snapshotCoverage.unmatched })}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.38 }}>
              {format(t.overview.findingHeadline, {
                ghost: ghostVulns,
                total: totalVulns,
              })}
            </div>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--cb-ink-secondary)' }}>
              {format(t.overview.findingBody, {
                fixes: fixCount,
                percent: coveragePct,
              })}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {fixCount > 0 && (
                <button
                  type="button"
                  className="cb-btn cb-btn-primary cb-btn-sm"
                  onClick={() => onSimulateTop(Math.min(2, fixCount))}
                >
                  {format(t.overview.simulateTopBtn, { count: Math.min(2, fixCount) })}
                </button>
              )}
              <button type="button" className="cb-btn cb-btn-sm" onClick={onViewGhostTab}>
                {t.overview.viewGhostBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">{t.overview.coverageSection}</h3>
        <dl className="cb-kv-list">
          <dt>{t.honesty.modeLabel}</dt>
          <dd>{modeName}</dd>
          <dt>{t.honesty.requestsLabel}</dt>
          <dd className="cb-mono cb-tabular">{graph.receipt.requestsSent}</dd>
          <dt>{t.honesty.coverageLabel}</dt>
          <dd className="cb-mono cb-tabular">
            {format(t.honesty.coverageValue, {
              matched: graph.snapshotCoverage.matched,
              unmatched: graph.snapshotCoverage.unmatched,
            })}
          </dd>
          <dt>{t.honesty.fetchedAtLabel}</dt>
          <dd className="cb-mono">{graph.receipt.fetchedAt}</dd>
        </dl>
        {graph.receipt.mode === 'offline_snapshot' && graph.snapshotCoverage.unmatched > 0 && (
          <div className="cb-note-box" data-tone="amber">
            {t.honesty.unmatchedWarning}
          </div>
        )}
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">
          {format(t.overview.unresolvedSection, { count: graph.unresolved.length })}
        </h3>
        {graph.unresolved.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--cb-ink-faint)' }}>{t.overview.noUnresolved}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {graph.unresolved.slice(0, 12).map((u, idx) => (
              <div
                key={`${u.from}-${u.name}-${idx}`}
                className="cb-mono"
                style={{ fontSize: 11, color: 'var(--cb-ink-secondary)' }}
              >
                {u.from} → {u.name}@{u.range}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
