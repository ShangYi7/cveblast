import { READONLY_QUERIES, type CypherQueryResult } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';
import { CheckIcon } from '../../icons/BlueprintIcons';
import { PanelStateView } from '../shared/PanelStateView';

interface ReadOnlyCypherTabProps {
  selectedIndex: number;
  result: CypherQueryResult | null;
  loading: boolean;
  error: unknown;
  onRunQuery: (templateIndex: number) => void;
}

function shortHash(hash: string): string {
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  return JSON.stringify(val);
}

/**
 * 嚴格白名單唯讀 Relate Cypher 查詢頁籤：僅允許 READONLY_QUERIES 精確範本，並顯示 .rl SHA-256 前後不變證明
 */
export function ReadOnlyCypherTab({
  selectedIndex,
  result,
  loading,
  error,
  onRunQuery,
}: ReadOnlyCypherTabProps) {
  const { t, format, formatErrorCode } = useI18n();
  const activeQuery = READONLY_QUERIES[selectedIndex] ?? READONLY_QUERIES[0];
  const hashUnchanged = result ? result.dbHashBefore === result.dbHashAfter : false;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="cb-note-box">{t.cypherTab.policyNote}</div>

      <div style={{ fontSize: 12, fontWeight: 600 }}>{t.cypherTab.templatesHeading}</div>

      <div className="cb-list">
        {READONLY_QUERIES.map((query, idx) => (
          <button
            key={query}
            type="button"
            className="cb-cypher-template"
            data-active={selectedIndex === idx ? 'true' : 'false'}
            onClick={() => onRunQuery(idx)}
            disabled={loading}
          >
            <div style={{ fontSize: 12, fontWeight: 600 }}>
              {t.cypherTab.templateNames[idx] ?? `Query #${idx + 1}`}
            </div>
            <div className="cb-mono" style={{ fontSize: 11, color: 'var(--cb-ink-secondary)' }}>
              {query}
            </div>
          </button>
        ))}
      </div>

      <pre className="cb-code-block" aria-label="Selected read-only Cypher query">
        {activeQuery}
      </pre>

      <div>
        <button
          type="button"
          className="cb-btn cb-btn-primary cb-btn-sm"
          onClick={() => onRunQuery(selectedIndex)}
          disabled={loading}
        >
          {loading ? t.cypherTab.runningBtn : t.cypherTab.runBtn}
        </button>
      </div>

      {Boolean(error) && (
        <PanelStateView
          kind="error"
          title={t.states.errorTitle}
          description={formatErrorCode(error).localized}
          detail={formatErrorCode(error).detail}
          onRetry={() => onRunQuery(selectedIndex)}
        />
      )}

      {result && !loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="cb-note-box" data-tone={hashUnchanged ? 'green' : 'red'}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                {hashUnchanged && <CheckIcon size={13} />}
                <span>{hashUnchanged ? t.cypherTab.hashVerified : t.cypherTab.hashMismatch}</span>
              </span>
              <span className="cb-mono cb-tabular" style={{ fontSize: 11 }}>
                {format(t.cypherTab.execMeta, {
                  rows: result.rowCount,
                  ms: Number(result.executionMs.toFixed(1)),
                })}
              </span>
            </div>
            <div className="cb-mono" style={{ fontSize: 10.5, marginTop: 4, opacity: 0.9 }}>
              before {shortHash(result.dbHashBefore)} · after {shortHash(result.dbHashAfter)}
            </div>
          </div>

          {result.rows.length === 0 ? (
            <div className="cb-note-box">{t.cypherTab.emptyResult}</div>
          ) : (
            <div className="cb-data-table-wrap">
              <table className="cb-data-table">
                <thead>
                  <tr>
                    {result.columns.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {result.columns.map((col) => (
                        <td key={col}>{formatCell(row[col])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
