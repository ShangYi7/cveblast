import type { Severity, SeverityDepthCell } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';

interface SeverityMatrixTabProps {
  cells: SeverityDepthCell[];
  activeCell: SeverityDepthCell | null;
  onSelectCell: (cell: SeverityDepthCell | null) => void;
}

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'];
const BUCKETS: Array<SeverityDepthCell['depthBucket']> = ['L1', 'L2', 'L3', 'L4+', 'UNREACHABLE'];

/**
 * 5×5 嚴重度 × 深度互動矩陣（完整涵蓋 UNKNOWN 與 UNREACHABLE 桶位）
 */
export function SeverityMatrixTab({ cells, activeCell, onSelectCell }: SeverityMatrixTabProps) {
  const { t, format } = useI18n();

  const cellMap = new Map<string, SeverityDepthCell>();
  for (const c of cells) {
    cellMap.set(`${c.severity}:${c.depthBucket}`, c);
  }

  const bucketLabel = (b: SeverityDepthCell['depthBucket']): string => {
    switch (b) {
      case 'L1':
        return t.matrixTab.colL1;
      case 'L2':
        return t.matrixTab.colL2;
      case 'L3':
        return t.matrixTab.colL3;
      case 'L4+':
        return t.matrixTab.colL4Plus;
      case 'UNREACHABLE':
        return t.matrixTab.colUnreachable;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--cb-ink-secondary)' }}>{t.matrixTab.hint}</p>

      {activeCell && (
        <div
          className="cb-note-box"
          data-tone="blue"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
        >
          <span className="cb-tabular">
            {format(t.matrixTab.activeFilter, {
              severity: activeCell.severity,
              bucket: activeCell.depthBucket,
              count: activeCell.count,
            })}
          </span>
          <button type="button" className="cb-btn cb-btn-sm" onClick={() => onSelectCell(null)}>
            {t.matrixTab.clearFilter}
          </button>
        </div>
      )}

      <table className="cb-matrix-table">
        <thead>
          <tr>
            <th className="cb-matrix-rowhead" />
            {BUCKETS.map((b) => (
              <th key={b}>{bucketLabel(b)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SEVERITIES.map((sev) => (
            <tr key={sev}>
              <th className="cb-matrix-rowhead">{sev}</th>
              {BUCKETS.map((bucket) => {
                const cell = cellMap.get(`${sev}:${bucket}`);
                const count = cell?.count ?? 0;
                const isActive =
                  activeCell?.severity === sev && activeCell?.depthBucket === bucket;
                return (
                  <td key={bucket}>
                    <button
                      type="button"
                      className="cb-matrix-cell-btn"
                      data-severity={sev}
                      data-nonzero={count > 0 ? 'true' : 'false'}
                      data-active={isActive ? 'true' : 'false'}
                      disabled={count === 0 || !cell}
                      onClick={() => cell && onSelectCell(cell)}
                      aria-label={`${sev} ${bucket}: ${count}`}
                    >
                      {count}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
