import type { BottleneckPackage, PathReport } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';
import { PanelStateView } from '../shared/PanelStateView';
import { PathReportNotice } from '../shared/PathReportNotice';
import { SeverityBadge } from '../shared/SeverityBadge';

interface BottlenecksTabProps {
  packages: BottleneckPackage[];
  report: PathReport | null;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

/**
 * 脆弱瓶頸頁籤：依 fanIn × 暴露漏洞數 × blastRadiusScore 呈現單點風險
 */
export function BottlenecksTab({
  packages,
  report,
  selectedNodeId,
  onSelectNode,
}: BottlenecksTabProps) {
  const { t, format } = useI18n();
  const maxBlast = packages.reduce((m, p) => Math.max(m, p.blastRadiusScore), 1);

  return (
    <div>
      <PathReportNotice report={report} />

      {packages.length === 0 ? (
        <PanelStateView
          kind="empty"
          title={t.bottlenecksTab.emptyTitle}
          description={t.bottlenecksTab.emptyDesc}
        />
      ) : (
        <div className="cb-list">
          {packages.map((pkg) => {
            const pct = Math.min(100, Math.round((pkg.blastRadiusScore / maxBlast) * 100));
            return (
              <button
                key={pkg.packageId}
                type="button"
                className="cb-row-card"
                data-selected={selectedNodeId === pkg.packageId ? 'true' : 'false'}
                onClick={() => onSelectNode(pkg.packageId)}
              >
                <div className="cb-row-head">
                  <span className="cb-row-title">
                    {pkg.packageName}@{pkg.version}
                  </span>
                  {pkg.maxSeverity && <SeverityBadge severity={pkg.maxSeverity} />}
                </div>

                <div className="cb-meter-track">
                  <div
                    className="cb-meter-fill"
                    data-tone={pkg.maxSeverity === 'CRITICAL' || pkg.maxSeverity === 'HIGH' ? 'red' : undefined}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="cb-row-meta cb-tabular">
                  <span className="cb-chip">
                    {pkg.depth === null ? t.bottlenecksTab.unreachable : `L${pkg.depth}`}
                  </span>
                  <span className="cb-chip">{format(t.bottlenecksTab.fanIn, { count: pkg.fanIn })}</span>
                  <span className="cb-chip">
                    {format(t.bottlenecksTab.exposedCves, { count: pkg.exposedCveCount })}
                  </span>
                  <span style={{ color: 'var(--cb-ink-faint)' }}>
                    {format(t.bottlenecksTab.blastScore, { score: Math.round(pkg.blastRadiusScore) })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
