import { useI18n } from '../../../i18n';

interface PanelStateViewProps {
  kind: 'loading' | 'empty' | 'error';
  title: string;
  description?: string;
  detail?: string | null;
  onRetry?: () => void;
}

/**
 * 嚴格分離載入中 / 乾淨空狀態 / 錯誤重試三種面板狀態
 */
export function PanelStateView({ kind, title, description, detail, onRetry }: PanelStateViewProps) {
  const { t } = useI18n();

  if (kind === 'loading') {
    return (
      <div className="cb-state-box" aria-busy="true">
        <div className="cb-state-title">{title}</div>
        <div className="cb-skeleton-line" style={{ width: '85%' }} />
        <div className="cb-skeleton-line" style={{ width: '60%' }} />
      </div>
    );
  }

  return (
    <div className="cb-state-box">
      <div className="cb-state-title">{title}</div>
      {description && <p className="cb-state-desc">{description}</p>}
      {detail && (
        <pre className="cb-code-block" style={{ maxHeight: 100 }}>
          {detail}
        </pre>
      )}
      {kind === 'error' && onRetry && (
        <div>
          <button type="button" className="cb-btn cb-btn-sm" onClick={onRetry}>
            {t.states.retryBtn}
          </button>
        </div>
      )}
    </div>
  );
}
