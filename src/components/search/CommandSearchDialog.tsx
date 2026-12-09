import { useEffect, useMemo, useRef, useState } from 'react';
import type { PackageNode, SupplyChainGraph, VulnerabilityNode } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { CloseIcon } from '../icons/BlueprintIcons';
import { SeverityBadge } from '../insights/shared/SeverityBadge';

interface CommandSearchDialogProps {
  open: boolean;
  graph: SupplyChainGraph | null;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
}

/**
 * 原生 <dialog> ⌘K 快速搜尋：支援套件名稱、安裝路徑（installPath）、CVE、GHSA 與別名
 */
export function CommandSearchDialog({
  open,
  graph,
  onClose,
  onSelectNode,
}: CommandSearchDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (!el.open) el.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (el.open) {
      el.close();
    }
  }, [open]);

  const { matchedPackages, matchedVulns } = useMemo(() => {
    if (!graph) {
      return { matchedPackages: [] as PackageNode[], matchedVulns: [] as VulnerabilityNode[] };
    }
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        matchedPackages: graph.packages.filter((p) => p.isVulnerable || p.isDirect).slice(0, 8),
        matchedVulns: graph.vulnerabilities.slice(0, 8),
      };
    }

    const pkgs = graph.packages
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.version.toLowerCase().includes(q) ||
          p.installPath.toLowerCase().includes(q),
      )
      .slice(0, 12);

    const vulns = graph.vulnerabilities
      .filter(
        (v) =>
          v.id.toLowerCase().includes(q) ||
          (v.cveId?.toLowerCase().includes(q) ?? false) ||
          (v.ghsaId?.toLowerCase().includes(q) ?? false) ||
          v.aliases.some((a) => a.toLowerCase().includes(q)) ||
          v.summary.toLowerCase().includes(q),
      )
      .slice(0, 12);

    return { matchedPackages: pkgs, matchedVulns: vulns };
  }, [graph, query]);

  const pickNode = (nodeId: string) => {
    onSelectNode(nodeId);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="cb-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="cb-dialog-header">
        <h2 className="cb-dialog-title">{t.searchDialog.title}</h2>
        <button
          type="button"
          className="cb-btn cb-btn-ghost cb-btn-sm"
          onClick={onClose}
          aria-label={t.honesty.close}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      <div className="cb-dialog-body">
        <input
          ref={inputRef}
          type="search"
          className="cb-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchDialog.placeholder}
          aria-label={t.searchDialog.placeholder}
        />

        {matchedPackages.length === 0 && matchedVulns.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--cb-ink-faint)', padding: '8px 0' }}>
            {query.trim() ? t.searchDialog.noMatches : t.searchDialog.emptyPrompt}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {matchedVulns.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 12, color: 'var(--cb-ink-secondary)' }}>
                  {t.searchDialog.sectionVulns} ({matchedVulns.length})
                </strong>
                <div className="cb-list">
                  {matchedVulns.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className="cb-row-card"
                      onClick={() => pickNode(v.id)}
                    >
                      <div className="cb-row-head">
                        <span className="cb-row-title">{v.cveId ?? v.ghsaId ?? v.id}</span>
                        <SeverityBadge severity={v.severity} />
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--cb-ink-secondary)' }}>
                        {v.summary.slice(0, 110)}
                        {v.summary.length > 110 ? '…' : ''}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matchedPackages.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 12, color: 'var(--cb-ink-secondary)' }}>
                  {t.searchDialog.sectionPackages} ({matchedPackages.length})
                </strong>
                <div className="cb-list">
                  {matchedPackages.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="cb-row-card"
                      onClick={() => pickNode(p.id)}
                    >
                      <div className="cb-row-head">
                        <span className="cb-row-title">
                          {p.name}@{p.version}
                        </span>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                          <span className="cb-chip">
                            {p.depth === null ? 'UNREACHABLE' : `L${p.depth}`}
                          </span>
                          {p.maxSeverity && <SeverityBadge severity={p.maxSeverity} />}
                        </div>
                      </div>
                      <div className="cb-mono" style={{ fontSize: 11, color: 'var(--cb-ink-faint)' }}>
                        {p.installPath || '(root)'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="cb-dialog-footer">
        <span style={{ fontSize: 11.5, color: 'var(--cb-ink-faint)', marginRight: 'auto' }}>
          {t.searchDialog.closeHint}
        </span>
        <button type="button" className="cb-btn cb-btn-sm" onClick={onClose}>
          {t.honesty.close}
        </button>
      </div>
    </dialog>
  );
}
