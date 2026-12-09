import type { ReactNode } from 'react';

interface WorkbenchShellProps {
  topBar: ReactNode;
  leftDock: ReactNode;
  stage: ReactNode;
  rightDrawer: ReactNode;
  mobileInsightsOpen: boolean;
  drawerOpen: boolean;
}

/**
 * 100dvh 零主捲動三欄工作台骨架，左右欄各自獨立捲動、中央為無邊界分層拓樸舞台
 */
export function WorkbenchShell({
  topBar,
  leftDock,
  stage,
  rightDrawer,
  mobileInsightsOpen,
  drawerOpen,
}: WorkbenchShellProps) {
  return (
    <div className="cb-shell">
      {topBar}
      <div className="cb-body">
        <aside className="cb-left-dock" data-mobile-open={mobileInsightsOpen ? 'true' : 'false'}>
          {leftDock}
        </aside>
        <main className="cb-stage-wrap">{stage}</main>
        <aside className="cb-right-drawer" data-collapsed={drawerOpen ? 'false' : 'true'}>
          {rightDrawer}
        </aside>
      </div>
    </div>
  );
}
