/**
 * Shared set-up for the component tests (jsdom). Kept explicit instead of
 * relying on Vitest globals, so every test file states what it uses.
 */
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

import { changeLocale } from '../../src/i18n';

/** A controllable `prefers-color-scheme: dark` media query (jsdom has none). */
export function installColorScheme(initiallyDark: boolean): { setDark(dark: boolean): void } {
  let dark = initiallyDark;
  const listeners = new Set<() => void>();
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      media: query,
      get matches() {
        return dark;
      },
      onchange: null,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    }) as unknown as MediaQueryList;
  return {
    setDark(next) {
      dark = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

export function installFreshBrowserState(): void {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    await changeLocale('tr');
  });
  afterEach(() => {
    cleanup();
  });
}
