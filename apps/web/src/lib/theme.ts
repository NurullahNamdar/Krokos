/**
 * Theme preference: "light", "dark" or "system" (follows the OS). The initial
 * value is applied before first paint by /public/theme-init.js; this module
 * keeps it in sync afterwards.
 */
export type ThemePreference = 'light' | 'dark' | 'system';
export const THEME_STORAGE_KEY = 'krokos.theme';

const darkQuery = (): MediaQueryList | null =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference !== 'system') {
    return preference;
  }
  return darkQuery()?.matches ? 'dark' : 'light';
}

export function applyTheme(preference: ThemePreference): void {
  document.documentElement.dataset['theme'] = resolveTheme(preference);
  try {
    if (preference === 'system') {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // Storage unavailable: the choice lasts for this visit only.
  }
}

/** Re-applies "system" when the OS switches between light and dark. */
export function watchSystemTheme(getPreference: () => ThemePreference): () => void {
  const query = darkQuery();
  if (!query) {
    return () => undefined;
  }
  const onChange = (): void => {
    if (getPreference() === 'system') {
      document.documentElement.dataset['theme'] = query.matches ? 'dark' : 'light';
    }
  };
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
