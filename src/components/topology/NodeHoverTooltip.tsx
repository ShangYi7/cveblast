import { useI18n } from '../../i18n';
import type { PositionedNode } from './layeredDagLayout';

export interface HoverTooltipState {
  node: PositionedNode;
  clientX: number;
  clientY: number;
}

interface NodeHoverTooltipProps {
  hover: HoverTooltipState | null;
}

/**
 * 避讓視窗邊界的等寬細節 Tooltip：清楚揭露完整套件名、installPath、深度（含 null）或 CVSS
 */
export function NodeHoverTooltip({ hover }: NodeHoverTooltipProps) {
  const { t, format } = useI18n();

  if (!hover) return null;

  const { node, clientX, clientY } = hover;
  const maxLeft = typeof window !== 'undefined' ? window.innerWidth - 336 : clientX;
  const maxTop = typeof window !== 'undefined' ? window.innerHeight - 132 : clientY;
  const left = Math.max(12, Math.min(clientX + 14, maxLeft));
  const top = Math.max(56, Math.min(clientY + 14, maxTop));

  return (
    <div className="cb-tooltip" style={{ left, top }} role="tooltip">
      {node.kind === 'package' && node.pkg && (
        <>
          <div className="cb-tooltip-title">
            {node.pkg.name}@{node.pkg.version}
          </div>
          <div className="cb-tooltip-sub">{node.pkg.installPath || '(root)'}</div>
          <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5 }}>
            <span className="cb-chip">
              {node.pkg.depth === null
                ? t.topology.nodeUnreachable
                : node.pkg.isDirect
                  ? t.topology.nodeDirect
                  : format(t.topology.nodeDepth, { depth: node.pkg.depth })}
            </span>
            <span className="cb-chip">{format(t.topology.nodeFanIn, { count: node.pkg.fanIn })}</span>
            {node.severity && <span className="cb-sev" data-severity={node.severity}>{node.severity}</span>}
          </div>
        </>
      )}

      {node.kind === 'vulnerability' && node.vuln && (
        <>
          <div className="cb-tooltip-title">{node.vuln.cveId ?? node.vuln.ghsaId ?? node.vuln.id}</div>
          {node.vuln.ghsaId && node.vuln.cveId && (
            <div className="cb-tooltip-sub">{node.vuln.ghsaId}</div>
          )}
          <div style={{ marginTop: 5, fontSize: 12, color: 'var(--cb-ink-secondary)' }}>
            {node.vuln.summary.slice(0, 140)}
            {node.vuln.summary.length > 140 ? '…' : ''}
          </div>
          <div style={{ marginTop: 6, display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="cb-sev" data-severity={node.vuln.severity}>
              {node.vuln.severity}
            </span>
            <span className="cb-chip">
              {node.vuln.cvssScore !== null ? `CVSS ${node.vuln.cvssScore.toFixed(1)}` : 'CVSS N/A'}
            </span>
          </div>
        </>
      )}

      {node.kind === 'safe_cluster' && (
        <>
          <div className="cb-tooltip-title">
            {format(t.topology.collapsedLabel, { count: node.collapsedCount ?? 0 })}
          </div>
          <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--cb-ink-secondary)' }}>
            {t.topology.collapsedHint}
          </div>
        </>
      )}

      {node.kind === 'cve_cluster' && (
        <>
          <div className="cb-tooltip-title">
            {format(t.topology.collapsedCveLabel, { count: node.collapsedCount ?? 0 })} ({node.sublabel})
          </div>
          <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--cb-ink-secondary)' }}>
            {t.topology.collapsedCveHint}
          </div>
        </>
      )}

      {node.kind === 'project' && (
        <>
          <div className="cb-tooltip-title">{node.label}</div>
          <div className="cb-tooltip-sub">{node.sublabel}</div>
        </>
      )}
    </div>
  );
}
