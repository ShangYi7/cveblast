import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { en, type LocaleMessages } from './en';
import { zhTW } from './zh-TW';

export type Locale = 'en' | 'zh-TW';

type Dictionary = LocaleMessages | typeof zhTW;

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: Dictionary;
  format: (template: string, vars: Record<string, string | number>) => string;
  formatErrorCode: (rawError: unknown) => { code: string; localized: string; detail: string | null };
}

const I18nContext = createContext<I18nContextValue | null>(null);

function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const val = vars[key];
    return val === undefined ? `{${key}}` : String(val);
  });
}

function parseApiError(rawError: unknown): { code: string; detail: string | null } {
  if (rawError instanceof Error) {
    try {
      const parsed: unknown = JSON.parse(rawError.message);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'error' in parsed &&
        typeof (parsed as { error?: unknown }).error === 'object' &&
        (parsed as { error: unknown }).error !== null
      ) {
        const inner = (parsed as { error: { code?: unknown; message?: unknown } }).error;
        const code = typeof inner.code === 'string' ? inner.code : 'UNKNOWN';
        const detail = typeof inner.message === 'string' ? inner.message : null;
        return { code, detail };
      }
    } catch {
      if (rawError.name === 'TypeError' || /fetch|network|failed to fetch/i.test(rawError.message)) {
        return { code: 'NETWORK_ERROR', detail: rawError.message };
      }
      return { code: 'UNKNOWN', detail: rawError.message };
    }
  }
  return { code: 'UNKNOWN', detail: typeof rawError === 'string' ? rawError : null };
}

/**
 * 全域語系提供者：預設英文（EN），可隨時切換繁中且不清空工作台操作狀態
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    document.documentElement.lang = next === 'zh-TW' ? 'zh-Hant-TW' : 'en';
  }, []);

  const t: Dictionary = locale === 'zh-TW' ? zhTW : en;

  const formatErrorCode = useCallback(
    (rawError: unknown) => {
      const { code, detail } = parseApiError(rawError);
      const errMap = t.errors as Record<string, string>;
      const localized = errMap[code] ?? t.errors.UNKNOWN;
      return { code, localized, detail };
    },
    [t],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      format: interpolate,
      formatErrorCode,
    }),
    [locale, setLocale, t, formatErrorCode],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
