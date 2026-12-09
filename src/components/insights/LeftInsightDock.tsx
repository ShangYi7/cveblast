import { useMemo } from 'react';
import type { CveBlastStore, InsightTabId } from '../../hooks/useCveBlastStore';
import { useI18n } from '../../i18n';
import { FactSummaryStrip } from './FactSummaryStrip';
import { BottlenecksTab } from './tabs/BottlenecksTab';
import { GhostChainsTab } from './tabs/GhostChainsTab';
import { MinimalFixTab } from './tabs/MinimalFixTab';
import { ReadOnlyCypherTab } from './tabs/ReadOnlyCypherTab';
import { SeverityMatrixTab } from './tabs/SeverityMatrixTab';
import { SimulateFixTab } from './tabs/SimulateFixTab';

interface LeftInsightDockProps {
  store: CveBlastStore;
  onFocusNodeOnCanvas: (nodeId: string) => void;
}

/**
 * 左側 344px 洞察欄：頂部 4 指標事實條 ＋ 6 大分析頁籤 ＋ 獨立捲動內容區
 */
export function LeftInsightDock({ store, onFocusNodeOnCanvas }: LeftInsightDockProps) {
  const { t } = useI18n();

  const neutralizedChainIds = useMemo(
    () => new Set(store.simulationResult?.removedChainIds ?? []),
    [store.simulationResult],
  );

  const tabs: Array<{ id: InsightTabId; label: string; count?: number; highlight?: boolean }> = [
    { id: 'ghost', label: t.tabs.ghost, count: store.ghostResult?.chains.length ?? 0 },
    {
      id: 'minimal_fix',
      label: t.tabs.minimalFix,
      count: store.minimalFixResult?.candidates.length ?? 0,
    },
    { id: 'bottlenecks', label: t.tabs.bottlenecks, count: store.bottlenecks.length },
    { id: 'matrix', label: t.tabs.matrix },
    {
      id: 'simulate',
      label: t.tabs.simulate,
      count: store.simulatedPackageIds.length > 0 ? store.simulatedPackageIds.length : undefined,
      highlight: store.simulatedPackageIds.length > 0,
    },
    { id: 'cypher', label: t.tabs.cypher },
  ];

  const handleSelectNode = (nodeId: string) => {
    store.selectNode(nodeId);
    onFocusNodeOnCanvas(nodeId);
  };

  return (
    <>
      <FactSummaryStrip
        graph={store.graph}
        summary={store.summary}
        minimalFixResult={store.minimalFixResult}
      />

      <div className="cb-tabs-grid" role="tablist" aria-label={t.tabs.tabListAria}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={store.activeTab === tab.id}
            className="cb-tab-btn"
            onClick={() => store.setActiveTab(tab.id)}
          >
            <span className="cb-tab-label">{tab.label}</span>
            {tab.count !== undefined && (
              <span className="cb-tab-count" data-highlight={tab.highlight ? 'true' : 'false'}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="cb-dock-scroll" role="tabpanel">
        {store.activeTab === 'ghost' && (
          <GhostChainsTab
            result={store.ghostResult}
            activeChainId={store.activeChainId}
            neutralizedChainIds={neutralizedChainIds}
            onSelectChain={(chain) => {
              store.selectGhostChain(chain);
              onFocusNodeOnCanvas(chain.vulnerabilityId);
            }}
            onHoverChain={store.setHoveredChainId}
          />
        )}

        {store.activeTab === 'minimal_fix' && (
          <MinimalFixTab
            result={store.minimalFixResult}
            simulatedPackageIds={store.simulatedPackageIds}
            onToggleSimulate={store.toggleSimulatedPackage}
            onSimulateTop={store.applyTopMinimalFixes}
            onResetSimulation={store.resetSimulation}
            onSelectNode={handleSelectNode}
          />
        )}

        {store.activeTab === 'bottlenecks' && (
          <BottlenecksTab
            packages={store.bottlenecks}
            report={store.bottlenecksReport}
            selectedNodeId={store.selectedNodeId}
            onSelectNode={handleSelectNode}
          />
        )}

        {store.activeTab === 'matrix' && (
          <SeverityMatrixTab
            cells={store.matrixCells}
            activeCell={store.activeMatrixCell}
            onSelectCell={store.selectMatrixCell}
          />
        )}

        {store.activeTab === 'simulate' && (
          <SimulateFixTab
            simulatedPackageIds={store.simulatedPackageIds}
            simulationResult={store.simulationResult}
            loading={store.simulationLoading}
            error={store.simulationError}
            pkgById={store.pkgById}
            vulnById={store.vulnById}
            onTogglePackage={store.toggleSimulatedPackage}
            onReset={store.resetSimulation}
            onSelectNode={handleSelectNode}
          />
        )}

        {store.activeTab === 'cypher' && (
          <ReadOnlyCypherTab
            selectedIndex={store.selectedCypherIndex}
            result={store.cypherResult}
            loading={store.cypherLoading}
            error={store.cypherError}
            onRunQuery={(idx) => void store.runReadOnlyCypher(idx)}
          />
        )}
      </div>
    </>
  );
}
