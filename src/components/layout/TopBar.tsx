import { useState } from 'react';
import type { SupplyChainGraph } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import {
  BrandMarkIcon,
  PanelLeftIcon,
  PanelRightIcon,
  SearchIcon,
  UploadIcon,
} from '../icons/BlueprintIcons';
import { HonestyModePopover } from './HonestyModePopover';

interface TopBarProps {
  graph: SupplyChainGraph | null;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onToggleMobileInsights: () => void;
  onOpenSearch: () => void;
  onOpenImport: () => void;
}

/**
 * 48px 編輯部藍圖頂欄：品牌識別、目前專案、誠實外連回執徽章、搜尋、匯入與 EN/繁中切換
 */
export function TopBar({
  graph,
  drawerOpen,
  onToggleDrawer,
  onToggleMobileInsights,
  onOpenSearch,
  onOpenImport,
}: TopBarProps) {
  const { locale, setLocale, t, format } = useI18n();
  const [honestyOpen, setHonestyOpen] = useState(false);

  const isOffline = !graph || graph.receipt.mode === 'offline_snapshot';
  const badgeText = !graph
    ? t.topbar.offlineBadge
    : isOffline
      ? t.topbar.offlineBadge
      : format(t.topbar.liveBadge, { count: graph.receipt.queriesSent });

  return (
    <header className="cb-topbar">
      <div className="cb-topbar-left">
        <button
          type="button"
          className="cb-btn cb-btn-ghost cb-btn-sm cb-mobile-drawer-toggle"
          onClick={onToggleMobileInsights}
          aria-label={t.topbar.toggleInsights}
        >
          <PanelLeftIcon size={15} />
        </button>

        <div className="cb-brand">
          <BrandMarkIcon size={22} />
          <span className="cb-brand-name">{t.brand.name}</span>
        </div>

        {graph && (
          <div className="cb-project-pill" title={`${graph.project.name} (lockfile v${graph.project.lockfileVersion})`}>
            <span className="cb-project-pill-name">{graph.project.name}</span>
            <span className="cb-project-pill-ver">v{graph.project.lockfileVersion}</span>
          </div>
        )}

        <div className="cb-honesty-wrap">
          <button
            type="button"
            className="cb-honesty-trigger"
            data-mode={graph?.receipt.mode ?? 'offline_snapshot'}
            onClick={() => setHonestyOpen((prev) => !prev)}
            aria-expanded={honestyOpen}
            disabled={!graph}
          >
            <span className="cb-status-dot" data-tone={isOffline ? 'green' : 'blue'} />
            <span>{badgeText}</span>
          </button>
          {graph && (
            <HonestyModePopover
              graph={graph}
              open={honestyOpen}
              onClose={() => setHonestyOpen(false)}
            />
          )}
        </div>
      </div>

      <div className="cb-topbar-right">
        <button
          type="button"
          className="cb-btn"
          onClick={onOpenSearch}
          aria-label={t.topbar.searchAria}
          disabled={!graph}
        >
          <SearchIcon size={13} />
          <span>{t.topbar.searchBtn}</span>
          <span className="cb-kbd">⌘K</span>
        </button>

        <button type="button" className="cb-btn cb-btn-primary" onClick={onOpenImport}>
          <UploadIcon size={13} />
          <span>{t.topbar.importBtn}</span>
        </button>

        <button
          type="button"
          className="cb-btn cb-btn-ghost"
          onClick={onToggleDrawer}
          aria-pressed={drawerOpen}
          aria-label={drawerOpen ? t.drawer.collapseAria : t.drawer.expandAria}
          title={t.topbar.toggleDrawer}
        >
          <PanelRightIcon size={15} />
        </button>

        <div className="cb-lang-toggle" role="group" aria-label={t.topbar.langGroupAria}>
          <button
            type="button"
            className="cb-lang-btn"
            aria-pressed={locale === 'en'}
            onClick={() => setLocale('en')}
          >
            {t.topbar.langEn}
          </button>
          <button
            type="button"
            className="cb-lang-btn"
            aria-pressed={locale === 'zh-TW'}
            onClick={() => setLocale('zh-TW')}
          >
            {t.topbar.langZh}
          </button>
        </div>
      </div>
    </header>
  );
}
