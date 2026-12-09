import type { Severity } from '../../../../shared/contracts';
import { useI18n } from '../../../i18n';

interface SeverityBadgeProps {
  severity: Severity;
}

/**
 * 統一 5 階嚴重度徽章（完整支援 CRITICAL / HIGH / MEDIUM / LOW / UNKNOWN）
 */
export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const { t } = useI18n();
  return (
    <span className="cb-sev" data-severity={severity}>
      {t.severity[severity]}
    </span>
  );
}
