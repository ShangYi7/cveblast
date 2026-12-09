import { useMemo } from 'react';
import type { GhostChainItem, PackageNode, SupplyChainGraph, VulnerabilityNode } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { ExternalLinkIcon, ShieldIcon } from '../icons/BlueprintIcons';
import { SeverityBadge } from '../insights/shared/SeverityBadge';
import { PathBreadcrumbList } from './PathBreadcrumbList';

interface CveEvidenceViewProps {
  vuln: VulnerabilityNode;
  graph: SupplyChainGraph;
  pkgById: Map<string, PackageNode>;
  chains: GhostChainItem[];
  isNeutralized: boolean;
  onSelectNode: (nodeId: string) => void;
  onHoverChain: (chainId: string | null) => void;
}

/**
 * 漏洞證據卡：誠實呈現 CVSS（含 null 與 cvssVectors）、別名、受影響實例邊的 fixedIn、OSV/NVD 外連與觸發鏈
 */
export function CveEvidenceView({
  vuln,
  graph,
  pkgById,
  chains,
  isNeutralized,
  onSelectNode,
  onHoverChain,
}: CveEvidenceViewProps) {
  const { t, format } = useI18n();

  const affectedInstances = useMemo(() => {
    return graph.edges
      .filter((e) => e.kind === 'AFFECTED_BY' && e.targetId === vuln.id)
      .map((edge) => ({
        edge,
        pkg: pkgById.get(edge.sourceId) ?? null,
      }));
  }, [graph.edges, pkgById, vuln.id]);

  const relatedChains = useMemo(
    () => chains.filter((c) => c.vulnerabilityId === vuln.id),
    [chains, vuln.id],
  );

  const primaryTitle = vuln.cveId ?? vuln.ghsaId ?? vuln.id;
  const nvdUrl = vuln.cveId ? `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(vuln.cveId)}` : null;

  return (
    <>
      <div className="cb-section-block">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div
            className="cb-mono"
            style={{
              fontSize: 15,
              fontWeight: 700,
              textDecoration: isNeutralized ? 'line-through' : undefined,
              color: isNeutralized ? 'var(--cb-green-ink)' : 'var(--cb-ink)',
            }}
          >
            {primaryTitle}
          </div>
          <SeverityBadge severity={vuln.severity} />
        </div>

        {isNeutralized && (
          <div className="cb-note-box" data-tone="green" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldIcon size={14} />
            <span>{t.cveEvidence.statusNeutralized}</span>
          </div>
        )}

        <dl className="cb-kv-list">
          <dt>{t.cveEvidence.cvssLabel}</dt>
          <dd className="cb-mono cb-tabular">
            {vuln.cvssScore !== null ? vuln.cvssScore.toFixed(1) : t.cveEvidence.cvssUnavailable}
          </dd>

          {vuln.cvssVectors.length > 0 && (
            <>
              <dt>{t.cveEvidence.vectorsLabel}</dt>
              <dd className="cb-mono" style={{ fontSize: 11 }}>
                {vuln.cvssVectors.join(', ')}
              </dd>
            </>
          )}

          {vuln.publishedAt && (
            <>
              <dt>{t.cveEvidence.publishedLabel}</dt>
              <dd className="cb-mono" style={{ fontSize: 11.5 }}>
                {vuln.publishedAt}
              </dd>
            </>
          )}

          {vuln.aliases.length > 0 && (
            <>
              <dt>{t.cveEvidence.aliasesLabel}</dt>
              <dd className="cb-mono" style={{ fontSize: 11.5 }}>
                {vuln.aliases.join(', ')}
              </dd>
            </>
          )}

          <dt>{t.cveEvidence.fixedInLabel}</dt>
          <dd>
            <div className="cb-mono" style={{ fontWeight: 600 }}>
              {vuln.fixedIn ?? t.cveEvidence.fixedInUnknown}
            </div>
            <div style={{ fontSize: 11, color: 'var(--cb-ink-faint)', marginTop: 2 }}>
              {t.cveEvidence.fixedInNote}
            </div>
          </dd>
        </dl>
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">{t.cveEvidence.summaryHeading}</h3>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--cb-ink-secondary)', lineHeight: 1.55 }}>
          {vuln.summary}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 4 }}>
          {vuln.sourceUrl && (
            <a
              href={vuln.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cb-external-link"
            >
              <span>{t.cveEvidence.openOsv}</span>
              <ExternalLinkIcon size={12} />
            </a>
          )}
          {nvdUrl && (
            <a href={nvdUrl} target="_blank" rel="noopener noreferrer" className="cb-external-link">
              <span>{t.cveEvidence.openNvd}</span>
              <ExternalLinkIcon size={12} />
            </a>
          )}
        </div>
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">
          {format(t.cveEvidence.affectedEdgesHeading, { count: affectedInstances.length })}
        </h3>
        <div className="cb-list">
          {affectedInstances.map(({ edge, pkg }) => (
            <button
              key={edge.id}
              type="button"
              className="cb-row-card"
              onClick={() => onSelectNode(edge.sourceId)}
            >
              <div className="cb-row-head">
                <span className="cb-row-title">
                  {pkg ? `${pkg.name}@${pkg.version}` : edge.sourceId}
                </span>
                {edge.fixedIn && (
                  <span className="cb-chip" data-tone="green">
                    fixedIn {edge.fixedIn}
                  </span>
                )}
              </div>
              {pkg && (
                <div className="cb-mono" style={{ fontSize: 11, color: 'var(--cb-ink-faint)' }}>
                  {pkg.installPath || '(root)'}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">
          {format(t.cveEvidence.pathsHeading, { count: relatedChains.length })}
        </h3>
        {relatedChains.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--cb-ink-faint)' }}>{t.cveEvidence.noPaths}</div>
        ) : (
          <PathBreadcrumbList
            chains={relatedChains}
            onSelectNode={onSelectNode}
            onHoverChain={onHoverChain}
          />
        )}
      </div>
    </>
  );
}
