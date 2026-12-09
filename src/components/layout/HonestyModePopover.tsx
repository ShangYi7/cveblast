import { useEffect, useRef } from 'react';
import type { SupplyChainGraph } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { CloseIcon } from '../icons/BlueprintIcons';

interface HonestyModePopoverProps {
  graph: SupplyChainGraph;
  open: boolean;
  onClose: () => void;
}

function shortHash(hash: string | null): string {
  if (!hash) return '—';
  if (hash.length <= 18) return hash;
  return `${hash.slice(0, 12)}…${hash.slice(-6)}`;
}

/**
 * 誠實模式驗證彈層：清楚揭露離線 0 外連或即時 OSV.dev 查詢回執、SHA-256 與快照覆蓋邊界
 */
export function HonestyModePopover({ graph, open, onClose }: HonestyModePopoverProps) {
  const { t, format } = useI18n();
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const { receipt, snapshotCoverage, unresolved } = graph;
  const isOffline = receipt.mode === 'offline_snapshot';

  return (
    <div ref={popoverRef} className="cb-popover" role="dialog" aria-label={t.honesty.title}>
      <div className="cb-popover-title">
        <span>{t.honesty.title}</span>
        <button
          type="button"
          className="cb-btn cb-btn-ghost cb-btn-sm"
          onClick={onClose}
          aria-label={t.honesty.close}
        >
          <CloseIcon size={13} />
        </button>
      </div>

      <div className="cb-note-box" data-tone={isOffline ? 'green' : 'blue'}>
        <strong>{t.honesty.modeLabel}:</strong>{' '}
        {isOffline ? t.honesty.modeOffline : t.honesty.modeLive}
      </div>

      <div className="cb-receipt-grid">
        <div className="cb-receipt-cell">
          <div className="cb-receipt-label">{t.honesty.requestsLabel}</div>
          <div className="cb-receipt-val cb-tabular">{receipt.requestsSent}</div>
        </div>
        <div className="cb-receipt-cell">
          <div className="cb-receipt-label">{t.honesty.queriesLabel}</div>
          <div className="cb-receipt-val cb-tabular">{receipt.queriesSent}</div>
        </div>
        <div className="cb-receipt-cell">
          <div className="cb-receipt-label">{t.honesty.coverageLabel}</div>
          <div className="cb-receipt-val cb-tabular">
            {format(t.honesty.coverageValue, {
              matched: snapshotCoverage.matched,
              unmatched: snapshotCoverage.unmatched,
            })}
          </div>
        </div>
        <div className="cb-receipt-cell">
          <div className="cb-receipt-label">{t.honesty.payloadHashLabel}</div>
          <div className="cb-receipt-val" title={receipt.payloadSha256 ?? ''}>
            {shortHash(receipt.payloadSha256)}
          </div>
        </div>
      </div>

      <div className="cb-note-box" data-tone={isOffline && snapshotCoverage.unmatched > 0 ? 'amber' : undefined}>
        {isOffline ? t.honesty.unmatchedWarning : t.honesty.livePrivacyNote}
      </div>

      <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--cb-ink-secondary)' }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.honesty.sourcesTitle}</div>
        {receipt.sources.length === 0 ? (
          <div style={{ color: 'var(--cb-ink-faint)' }}>{t.honesty.noSources}</div>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {receipt.sources.map((src) => (
              <li key={`${src.url}-${src.sha256}`} className="cb-mono" style={{ fontSize: 11 }}>
                <span>{src.url}</span>{' '}
                <span style={{ color: 'var(--cb-ink-faint)' }}>({shortHash(src.sha256)})</span>
              </li>
            ))}
          </ul>
        )}
        <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', color: 'var(--cb-ink-faint)' }}>
          <span>{t.honesty.fetchedAtLabel}</span>
          <span className="cb-mono">{receipt.fetchedAt}</span>
        </div>
        {unresolved.length > 0 && (
          <div style={{ marginTop: 6, color: 'var(--cb-amber-ink)', fontWeight: 500 }}>
            {format(t.honesty.unresolvedTitle, { count: unresolved.length })}
          </div>
        )}
      </div>
    </div>
  );
}
