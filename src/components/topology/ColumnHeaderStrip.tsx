import { useI18n } from '../../i18n';
import type { ViewportTransform } from '../../hooks/useCanvasViewport';
import type { ColumnKey, LayoutColumn } from './layeredDagLayout';

interface ColumnHeaderStripProps {
  columns: LayoutColumn[];
  transform: ViewportTransform;
}

/**
 * 固定於畫布頂端的分層標尺，與中央畫布 X 平移與縮放精準同步且不截斷擠壓
 */
export function ColumnHeaderStrip({ columns, transform }: ColumnHeaderStripProps) {
  const { t } = useI18n();

  const labelFor = (key: ColumnKey): string => t.columns[key];

  return (
    <div className="cb-col-strip" aria-hidden="true">
      <div
        className="cb-col-strip-track"
        style={{
          transform: `translate3d(${transform.x}px, 0, 0)`,
        }}
      >
        {columns.map((col) => {
          const left = col.x * transform.scale;
          const width = Math.max(82, col.width * transform.scale);
          return (
            <div
              key={col.key}
              className="cb-col-header-label"
              data-kind={col.key}
              style={{ left, width }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{labelFor(col.key)}</span>
              <span className="cb-tabular" style={{ color: 'var(--cb-ink-faint)', flexShrink: 0 }}>
                {col.totalCount}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
