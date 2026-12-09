import { useMemo, useState } from 'react';
import type {
  MinimalFixResult,
  PackageNode,
  SupplyChainGraph,
  SupplyChainSummary,
  VulnerabilityNode,
} from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { CheckIcon, CopyIcon, ShieldIcon } from '../icons/BlueprintIcons';

interface AiAdvisorPanelProps {
  graph: SupplyChainGraph;
  summary: SupplyChainSummary | null;
  minimalFixResult: MinimalFixResult | null;
  selectedPackage: PackageNode | null;
  selectedVulnerability: VulnerabilityNode | null;
}

/**
 * 嚴格遵守 api-contract.md 的誠實原則：
 * AI advisor 尚未實作，UI 絕不顯示已支援供應商（不提供假 OpenAI/Gemini/Ollama 切換）。
 * 僅提供真正有用的「零原始碼去敏 JSON Payload 預覽與一鍵複製」工具，供使用者自行貼給偏好的 AI。
 */
export function AiAdvisorPanel({
  graph,
  summary,
  minimalFixResult,
  selectedPackage,
  selectedVulnerability,
}: AiAdvisorPanelProps) {
  const { t, format } = useI18n();
  const [copied, setCopied] = useState(false);

  const sanitizedPayload = useMemo(() => {
    const base = {
      schema: 'cveblast-sanitized-advisory-context/v1',
      privacyGuarantee: {
        sourceCodeIncluded: false,
        localFilePathsIncluded: false,
        onlyPublicPackageVersionsAndAdvisoryIds: true,
      },
      scanReceipt: {
        mode: graph.receipt.mode,
        lockfileVersion: graph.project.lockfileVersion,
        totalPackages: summary?.packages ?? graph.project.totalPackages,
        totalVulnerabilities: summary?.vulnerabilities ?? graph.vulnerabilities.length,
        ghostVulnerabilities: summary?.ghostVulnerabilities ?? 0,
        criticalHigh: summary?.criticalHigh ?? 0,
        snapshotCoverage: graph.snapshotCoverage,
      },
      greedyDirectPathCuts: (minimalFixResult?.candidates ?? []).slice(0, 8).map((c) => ({
        packageName: c.packageName,
        currentVersion: c.currentVersion,
        recommendedVersion: c.recommendedVersion,
        strategy: c.strategy,
        eliminatesCveIds: c.eliminatesCveIds,
        eliminatesChainCount: c.eliminatesChainCount,
      })),
    };

    if (selectedPackage) {
      return {
        ...base,
        focusedNode: {
          kind: 'package',
          name: selectedPackage.name,
          version: selectedPackage.version,
          depth: selectedPackage.depth,
          isDirect: selectedPackage.isDirect,
          fanIn: selectedPackage.fanIn,
          directCveCount: selectedPackage.directCveCount,
          transitiveCveCount: selectedPackage.transitiveCveCount,
          maxSeverity: selectedPackage.maxSeverity,
        },
      };
    }

    if (selectedVulnerability) {
      return {
        ...base,
        focusedNode: {
          kind: 'vulnerability',
          id: selectedVulnerability.id,
          cveId: selectedVulnerability.cveId,
          ghsaId: selectedVulnerability.ghsaId,
          severity: selectedVulnerability.severity,
          cvssScore: selectedVulnerability.cvssScore,
          fixedInReference: selectedVulnerability.fixedIn,
        },
      };
    }

    return base;
  }, [graph, summary, minimalFixResult, selectedPackage, selectedVulnerability]);

  const jsonString = useMemo(() => JSON.stringify(sanitizedPayload, null, 2), [sanitizedPayload]);

  const scopeLabel = selectedPackage
    ? format(t.aiPanel.scopeSelected, { label: `${selectedPackage.name}@${selectedPackage.version}` })
    : selectedVulnerability
      ? format(t.aiPanel.scopeSelected, {
          label: selectedVulnerability.cveId ?? selectedVulnerability.ghsaId ?? selectedVulnerability.id,
        })
      : t.aiPanel.scopeProject;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 忽略剪貼簿拒絕
    }
  };

  return (
    <>
      <div className="cb-section-block">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="cb-chip" data-tone="amber">
            {t.aiPanel.statusBadge}
          </span>
        </div>
        <h2 className="cb-section-title">{t.aiPanel.heading}</h2>
        <div className="cb-note-box" data-tone="amber">
          {t.aiPanel.honestNotice}
        </div>
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">{t.aiPanel.previewHeading}</h3>
        <div
          className="cb-note-box"
          data-tone="green"
          style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}
        >
          <ShieldIcon size={14} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{t.aiPanel.previewGuarantee}</span>
        </div>

        <div style={{ fontSize: 12, color: 'var(--cb-ink-secondary)' }}>
          <strong>{t.aiPanel.scopeLabel}:</strong> {scopeLabel}
        </div>

        <pre className="cb-code-block" style={{ maxHeight: 320 }}>
          {jsonString}
        </pre>

        <div>
          <button
            type="button"
            className="cb-btn cb-btn-primary cb-btn-sm"
            onClick={() => void handleCopy()}
          >
            {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
            <span>{copied ? t.aiPanel.copiedPayloadBtn : t.aiPanel.copyPayloadBtn}</span>
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 12, color: 'var(--cb-ink-faint)' }}>{t.aiPanel.helperTip}</p>
      </div>
    </>
  );
}
