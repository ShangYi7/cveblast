import { useMemo } from 'react';
import type { CveBlastStore } from '../../hooks/useCveBlastStore';
import { useI18n } from '../../i18n';
import { AiAdvisorPanel } from '../ai/AiAdvisorPanel';
import { CloseIcon } from '../icons/BlueprintIcons';
import { CveEvidenceView } from './CveEvidenceView';
import { PackageEvidenceView } from './PackageEvidenceView';
import { ProjectOverviewFinding } from './ProjectOverviewFinding';

interface RightEvidenceDrawerProps {
  store: CveBlastStore;
  onFocusNodeOnCanvas: (nodeId: string) => void;
}

/**
 * 右側 392px 證據與去敏 Payload 抽屜：可切換 Evidence / AI Advisor 並支援收合
 */
export function RightEvidenceDrawer({ store, onFocusNodeOnCanvas }: RightEvidenceDrawerProps) {
  const { t } = useI18n();

  const neutralizedCveSet = useMemo(
    () => new Set(store.simulationResult?.neutralizedCveIds ?? []),
    [store.simulationResult],
  );
  const simulatedSet = useMemo(() => new Set(store.simulatedPackageIds), [store.simulatedPackageIds]);

  const handleSelectNode = (nodeId: string) => {
    store.selectNode(nodeId);
    onFocusNodeOnCanvas(nodeId);
  };

  return (
    <>
      <div className="cb-drawer-header">
        <div className="cb-segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={store.drawerMode === 'evidence'}
            aria-pressed={store.drawerMode === 'evidence'}
            onClick={() => store.setDrawerMode('evidence')}
          >
            {t.drawer.tabEvidence}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={store.drawerMode === 'ai'}
            aria-pressed={store.drawerMode === 'ai'}
            onClick={() => store.setDrawerMode('ai')}
          >
            {t.drawer.tabAi}
          </button>
        </div>

        <button
          type="button"
          className="cb-btn cb-btn-ghost cb-btn-sm"
          onClick={() => store.setDrawerOpen(false)}
          aria-label={t.drawer.collapseAria}
        >
          <CloseIcon size={13} />
        </button>
      </div>

      <div className="cb-drawer-scroll">
        {!store.graph ? (
          <div style={{ fontSize: 12, color: 'var(--cb-ink-faint)' }}>{t.states.loadingGraph}</div>
        ) : store.drawerMode === 'ai' ? (
          <AiAdvisorPanel
            graph={store.graph}
            summary={store.summary}
            minimalFixResult={store.minimalFixResult}
            selectedPackage={store.selectedPackage}
            selectedVulnerability={store.selectedVulnerability}
          />
        ) : store.selectedPackage ? (
          <PackageEvidenceView
            pkg={store.selectedPackage}
            graph={store.graph}
            packageRisk={store.packageRisk}
            loading={store.packageRiskLoading}
            error={store.packageRiskError}
            isSimulated={simulatedSet.has(store.selectedPackage.id)}
            onToggleSimulate={store.toggleSimulatedPackage}
            onSelectNode={handleSelectNode}
            onHoverChain={store.setHoveredChainId}
          />
        ) : store.selectedVulnerability ? (
          <CveEvidenceView
            vuln={store.selectedVulnerability}
            graph={store.graph}
            pkgById={store.pkgById}
            chains={store.ghostResult?.chains ?? []}
            isNeutralized={neutralizedCveSet.has(store.selectedVulnerability.id)}
            onSelectNode={handleSelectNode}
            onHoverChain={store.setHoveredChainId}
          />
        ) : (
          <ProjectOverviewFinding
            graph={store.graph}
            summary={store.summary}
            minimalFixResult={store.minimalFixResult}
            onSimulateTop={(count) => {
              store.applyTopMinimalFixes(count);
              store.setActiveTab('simulate');
            }}
            onViewGhostTab={() => store.setActiveTab('ghost')}
          />
        )}
      </div>
    </>
  );
}
