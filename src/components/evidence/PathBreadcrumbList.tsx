import type { GhostChainItem } from '../../../shared/contracts';
import { ChevronRightIcon } from '../icons/BlueprintIcons';
import { SeverityBadge } from '../insights/shared/SeverityBadge';

interface PathBreadcrumbListProps {
  chains: GhostChainItem[];
  onSelectNode: (nodeId: string) => void;
  onHoverChain?: (chainId: string | null) => void;
}

/**
 * 可點擊跳轉且可懸停強調畫布單一鏈路的多跳路徑列表
 */
export function PathBreadcrumbList({ chains, onSelectNode, onHoverChain }: PathBreadcrumbListProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {chains.map((chain) => (
        <div
          key={chain.id}
          className="cb-breadcrumb-chain"
          onMouseEnter={() => onHoverChain?.(chain.id)}
          onMouseLeave={() => onHoverChain?.(null)}
        >
          <SeverityBadge severity={chain.severity} />
          {chain.nodeIds.map((nodeId, idx) => {
            const label = chain.packagePathLabels[idx] ?? nodeId;
            return (
              <span key={`${chain.id}-${nodeId}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                {idx > 0 && <ChevronRightIcon size={11} style={{ color: 'var(--cb-ink-faint)' }} />}
                <button
                  type="button"
                  className="cb-breadcrumb-node"
                  onClick={() => onSelectNode(nodeId)}
                >
                  {label}
                </button>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
