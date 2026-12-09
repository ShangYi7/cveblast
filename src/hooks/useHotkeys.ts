import { useEffect } from 'react';

interface HotkeyHandlers {
  onOpenSearch: () => void;
  onEscape: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
}

/**
 * 全域工作台快捷鍵（含輸入框與 IME 組字守衛，避免誤觸）
 */
export function useHotkeys(handlers: HotkeyHandlers) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;

      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'k') {
        event.preventDefault();
        handlers.onOpenSearch();
        return;
      }

      if (key === 'escape') {
        handlers.onEscape();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing) return;

      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        handlers.onZoomIn();
      } else if (event.key === '-') {
        event.preventDefault();
        handlers.onZoomOut();
      } else if (event.key === '0') {
        event.preventDefault();
        handlers.onFitView();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
}
