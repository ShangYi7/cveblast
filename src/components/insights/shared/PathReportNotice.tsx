import type { PathReport } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';
import { AlertTriangleIcon } from '../../icons/BlueprintIcons';

interface PathReportNoticeProps {
  report: PathReport | null | undefined;
}

/**
 * 當圖路徑列舉因上限截斷或略過循環時，誠實呈現邊界與原因
 */
export function PathReportNotice({ report }: PathReportNoticeProps) {
  const { t, format } = useI18n();
  if (!report || (!report.truncated && report.cyclesSkipped === 0)) {
    return null;
  }

  return (
    <div
      className="cb-note-box"
      data-tone={report.truncated ? 'amber' : undefined}
      style={{ marginBottom: 8, display: 'flex', flexDirection: 'column', gap: 4 }}
    >
      {report.truncated && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <AlertTriangleIcon size={13} />
            <span>{t.report.truncatedTitle}</span>
          </div>
          <div>
            {format(t.report.truncatedDesc, {
              maxDepth: report.limits.maxDepth,
              maxPaths: report.limits.maxPaths,
              maxExpansions: report.limits.maxExpansions,
            })}
          </div>
          {report.reasons.length > 0 && (
            <div className="cb-mono" style={{ fontSize: 11 }}>
              {report.reasons.join(' · ')}
            </div>
          )}
        </>
      )}
      {report.cyclesSkipped > 0 && (
        <div className="cb-mono" style={{ fontSize: 11 }}>
          {format(t.report.cyclesSkipped, { count: report.cyclesSkipped })}
        </div>
      )}
    </div>
  );
}
