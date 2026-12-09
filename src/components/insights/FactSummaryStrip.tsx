import type { MinimalFixResult, SupplyChainGraph, SupplyChainSummary } from '../../../shared/contracts';
import { useI18n } from '../../i18n';

interface FactSummaryStripProps {
  graph: SupplyChainGraph | null;
  summary: SupplyChainSummary | null;
  minimalFixResult: MinimalFixResult | null;
}

/**
 * 純排版 4 指標真實事實條（無圓框圖示裝飾、所有數字源自同一合約資料並啟用 tabular-nums）
 */
export function FactSummaryStrip({ graph, summary, minimalFixResult }: FactSummaryStripProps) {
  const { t } = useI18n();

  const packagesCount = summary?.packages ?? graph?.project.totalPackages ?? 0;
  const ghostCvesCount = summary?.ghostVulnerabilities ?? 0;
  const critHighCount = summary?.criticalHigh ?? 0;
  const minFixesCount = minimalFixResult?.candidates.length ?? 0;

  return (
    <div className="cb-fact-strip" aria-label={t.overview.heading}>
      <div className="cb-fact-item">
        <div className="cb-fact-value">{packagesCount}</div>
        <div className="cb-fact-label">{t.facts.packages}</div>
      </div>
      <div className="cb-fact-item">
        <div className="cb-fact-value" data-tone={ghostCvesCount > 0 ? 'amber' : undefined}>
          {ghostCvesCount}
        </div>
        <div className="cb-fact-label">{t.facts.ghostCves}</div>
      </div>
      <div className="cb-fact-item">
        <div className="cb-fact-value" data-tone={critHighCount > 0 ? 'red' : 'green'}>
          {critHighCount}
        </div>
        <div className="cb-fact-label">{t.facts.critHigh}</div>
      </div>
      <div className="cb-fact-item">
        <div className="cb-fact-value" data-tone={minFixesCount > 0 ? 'amber' : undefined}>
          {minFixesCount}
        </div>
        <div className="cb-fact-label">{t.facts.minFixes}</div>
      </div>
    </div>
  );
}
