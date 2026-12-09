import { useMemo, useState } from 'react';
import type {
  GraphEdge,
  PackageNode,
  PackageRisk,
  SupplyChainGraph,
  VulnerabilityNode,
} from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { CheckIcon, CopyIcon } from '../icons/BlueprintIcons';
import { PanelStateView } from '../insights/shared/PanelStateView';
import { PathReportNotice } from '../insights/shared/PathReportNotice';
import { SeverityBadge } from '../insights/shared/SeverityBadge';
import { PathBreadcrumbList } from './PathBreadcrumbList';

interface PackageEvidenceViewProps {
  pkg: PackageNode;
  graph: SupplyChainGraph;
  packageRisk: PackageRisk | null;
  loading: boolean;
  error: unknown;
  isSimulated: boolean;
  onToggleSimulate: (packageId: string) => void;
  onSelectNode: (nodeId: string) => void;
  onHoverChain: (chainId: string | null) => void;
}

/**
 * 套件證據卡：完整呈現 installPath、purl、深度（含 null）、fanIn、上游引入鏈與邊層級 fixedIn
 */
export function PackageEvidenceView({
  pkg,
  graph,
  packageRisk,
  loading,
  error,
  isSimulated,
  onToggleSimulate,
  onSelectNode,
  onHoverChain,
}: PackageEvidenceViewProps) {
  const { t, format, formatErrorCode } = useI18n();
  const [copied, setCopied] = useState(false);

  const affectedEdgesByVulnId = useMemo(() => {
    const map = new Map<string, GraphEdge>();
    for (const edge of graph.edges) {
      if (edge.kind === 'AFFECTED_BY' && edge.sourceId === pkg.id) {
        map.set(edge.targetId, edge);
      }
    }
    return map;
  }, [graph.edges, pkg.id]);

  const sameNameCount = useMemo(
    () => graph.packages.filter((p) => p.name === pkg.name).length,
    [graph.packages, pkg.name],
  );

  const directVulns = useMemo(() => {
    if (packageRisk) return packageRisk.vulnerabilities;
    const list: VulnerabilityNode[] = [];
    const vulnMap = new Map(graph.vulnerabilities.map((v) => [v.id, v]));
    for (const edge of graph.edges) {
      if (edge.kind === 'AFFECTED_BY' && edge.sourceId === pkg.id) {
        const v = vulnMap.get(edge.targetId);
        if (v) list.push(v);
      }
    }
    return list;
  }, [graph.edges, graph.vulnerabilities, packageRisk, pkg.id]);

  const handleCopySpec = async () => {
    try {
      await navigator.clipboard.writeText(`${pkg.name}@${pkg.version}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // 忽略瀏覽器剪貼簿拒絕
    }
  };

  const depthText =
    pkg.depth === null
      ? t.topology.nodeUnreachable
      : pkg.isDirect
        ? `${t.topology.nodeDirect} (L1)`
        : format(t.topology.nodeDepth, { depth: pkg.depth });

  return (
    <>
      <div className="cb-section-block">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div className="cb-mono" style={{ fontSize: 14.5, fontWeight: 700, wordBreak: 'break-all' }}>
              {pkg.name}@{pkg.version}
            </div>
            {sameNameCount > 1 && (
              <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--cb-amber-ink)' }}>
                {format(t.packageEvidence.sameNameInstances, { count: sameNameCount })}
              </div>
            )}
          </div>
          <button type="button" className="cb-btn cb-btn-sm" onClick={() => void handleCopySpec()}>
            {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
            <span>{copied ? t.drawer.copiedBtn : t.drawer.copyBtn}</span>
          </button>
        </div>

        <dl className="cb-kv-list" style={{ marginTop: 4 }}>
          <dt>{t.packageEvidence.installPath}</dt>
          <dd className="cb-mono" style={{ fontSize: 11.5 }}>
            {pkg.installPath || '(root)'}
          </dd>
          <dt>{t.packageEvidence.purl}</dt>
          <dd className="cb-mono" style={{ fontSize: 11.5 }}>
            {pkg.purl}
          </dd>
          <dt>{t.packageEvidence.depth}</dt>
          <dd>{depthText}</dd>
          <dt>{t.packageEvidence.fanIn}</dt>
          <dd className="cb-mono cb-tabular">{pkg.fanIn}</dd>
          <dt>{t.packageEvidence.scope}</dt>
          <dd>
            {pkg.isDirect ? t.packageEvidence.scopeDirect : t.packageEvidence.scopeTransitive} ·{' '}
            {pkg.isDev ? t.packageEvidence.scopeDev : t.packageEvidence.scopeProd}
          </dd>
        </dl>

        {pkg.isDirect ? (
          <div style={{ marginTop: 6 }}>
            <button
              type="button"
              className={isSimulated ? 'cb-btn cb-btn-sm' : 'cb-btn cb-btn-primary cb-btn-sm'}
              onClick={() => onToggleSimulate(pkg.id)}
            >
              {isSimulated ? t.packageEvidence.removeSimBtn : t.packageEvidence.simulateBtn}
            </button>
          </div>
        ) : (
          <div style={{ fontSize: 11.5, color: 'var(--cb-ink-faint)' }}>
            {t.packageEvidence.simulateOnlyDirect}
          </div>
        )}
      </div>

      {loading && <PanelStateView kind="loading" title={t.packageEvidence.loadingRisk} />}

      {Boolean(error) && (
        <PanelStateView
          kind="error"
          title={t.states.errorTitle}
          description={formatErrorCode(error).localized}
          detail={formatErrorCode(error).detail}
        />
      )}

      {packageRisk?.report && <PathReportNotice report={packageRisk.report} />}

      <div className="cb-section-block">
        <h3 className="cb-section-title">
          {format(t.packageEvidence.vulnsHeading, { count: directVulns.length })}
        </h3>
        {directVulns.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--cb-ink-faint)' }}>{t.packageEvidence.noVulns}</div>
        ) : (
          <div className="cb-list">
            {directVulns.map((v) => {
              const edge = affectedEdgesByVulnId.get(v.id);
              const edgeFixed = edge?.fixedIn ?? null;
              return (
                <button
                  key={v.id}
                  type="button"
                  className="cb-row-card"
                  onClick={() => onSelectNode(v.id)}
                >
                  <div className="cb-row-head">
                    <span className="cb-row-title">{v.cveId ?? v.ghsaId ?? v.id}</span>
                    <SeverityBadge severity={v.severity} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--cb-ink-secondary)' }}>
                    {v.summary.slice(0, 120)}
                    {v.summary.length > 120 ? '…' : ''}
                  </div>
                  {edgeFixed && (
                    <div className="cb-mono" style={{ fontSize: 11, color: 'var(--cb-green-ink)' }}>
                      {format(t.packageEvidence.edgeFixedIn, { version: edgeFixed })}
                    </div>
                  )}
                  {!edgeFixed && v.fixedIn && (
                    <div className="cb-mono" style={{ fontSize: 11, color: 'var(--cb-ink-faint)' }}>
                      {format(t.packageEvidence.vulnFixedInRef, { version: v.fixedIn })}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="cb-section-block">
        <h3 className="cb-section-title">
          {format(t.packageEvidence.upstreamChains, { count: packageRisk?.chains.length ?? 0 })}
        </h3>
        {!packageRisk || packageRisk.chains.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--cb-ink-faint)' }}>{t.packageEvidence.noChains}</div>
        ) : (
          <PathBreadcrumbList
            chains={packageRisk.chains}
            onSelectNode={onSelectNode}
            onHoverChain={onHoverChain}
          />
        )}
      </div>
    </>
  );
}
