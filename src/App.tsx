import { useCallback, useMemo, useState } from 'react';
import { RightEvidenceDrawer } from './components/evidence/RightEvidenceDrawer';
import { LockfileImportDialog } from './components/import/LockfileImportDialog';
import { LeftInsightDock } from './components/insights/LeftInsightDock';
import { TopBar } from './components/layout/TopBar';
import { WorkbenchShell } from './components/layout/WorkbenchShell';
import { CommandSearchDialog } from './components/search/CommandSearchDialog';
import { TopologyAtlasStage } from './components/topology/TopologyAtlasStage';
import { useCanvasViewport } from './hooks/useCanvasViewport';
import { useCveBlastStore } from './hooks/useCveBlastStore';
import { useHotkeys } from './hooks/useHotkeys';
import { I18nProvider } from './i18n';

function CveBlastWorkbench() {
  const store = useCveBlastStore();
  const viewport = useCanvasViewport();

  const [importOpen, setImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileInsightsOpen, setMobileInsightsOpen] = useState(false);

  const focusNodeOnCanvas = useCallback(
    (nodeId: string) => {
      const positioned = store.layout?.nodeById.get(nodeId);
      if (positioned) {
        viewport.focusPoint(positioned.x + positioned.width / 2, positioned.y + positioned.height / 2);
      }
      setMobileInsightsOpen(false);
    },
    [store.layout, viewport],
  );

  const hotkeyHandlers = useMemo(
    () => ({
      onOpenSearch: () => setSearchOpen(true),
      onEscape: () => {
        if (searchOpen) {
          setSearchOpen(false);
        } else if (importOpen) {
          setImportOpen(false);
        } else {
          store.clearFocus();
        }
      },
      onZoomIn: () => viewport.zoomBy(1.2),
      onZoomOut: () => viewport.zoomBy(0.84),
      onFitView: () => {
        if (store.layout) viewport.fitToBounds(store.layout.bounds);
      },
    }),
    [importOpen, searchOpen, store, viewport],
  );

  useHotkeys(hotkeyHandlers);

  return (
    <>
      <WorkbenchShell
        mobileInsightsOpen={mobileInsightsOpen}
        drawerOpen={store.drawerOpen}
        topBar={
          <TopBar
            graph={store.graph}
            drawerOpen={store.drawerOpen}
            onToggleDrawer={() => store.setDrawerOpen((prev) => !prev)}
            onToggleMobileInsights={() => setMobileInsightsOpen((prev) => !prev)}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenImport={() => setImportOpen(true)}
          />
        }
        leftDock={<LeftInsightDock store={store} onFocusNodeOnCanvas={focusNodeOnCanvas} />}
        stage={
          <TopologyAtlasStage
            layout={store.layout}
            totalCves={store.graph?.vulnerabilities.length ?? 0}
            loading={store.loading}
            error={store.loadError}
            onRetry={() => void store.reload()}
            visibilityMode={store.visibilityMode}
            onChangeVisibility={store.setVisibilityMode}
            focus={store.focusHighlight}
            selectedNodeId={store.selectedNodeId}
            simulatedPackageIds={store.simulatedPackageIds}
            simulationResult={store.simulationResult}
            simulationLoading={store.simulationLoading}
            onResetSimulation={store.resetSimulation}
            onSelectNode={store.selectNode}
            onExpandCluster={store.toggleClusterColumn}
            onExpandCveCluster={store.toggleCveCluster}
            onClearFocus={store.clearFocus}
            viewport={viewport}
          />
        }
        rightDrawer={<RightEvidenceDrawer store={store} onFocusNodeOnCanvas={focusNodeOnCanvas} />}
      />

      <LockfileImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={store.importLockfile}
      />

      <CommandSearchDialog
        open={searchOpen}
        graph={store.graph}
        onClose={() => setSearchOpen(false)}
        onSelectNode={(nodeId) => {
          store.selectNode(nodeId);
          focusNodeOnCanvas(nodeId);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <CveBlastWorkbench />
    </I18nProvider>
  );
}
