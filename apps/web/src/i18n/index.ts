import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_TAGS,
  isLocale,
  negotiateLocale,
  type Locale,
} from '@krokos/shared';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { el } from './locales/el';
import { en } from './locales/en';
import { tr } from './locales/tr';

export const LOCALE_STORAGE_KEY = 'krokos.locale';

function readStoredLocale(): Locale | null {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Saved choice first, then the browser's languages, then Turkish. */
export function detectInitialLocale(): Locale {
  return readStoredLocale() ?? negotiateLocale(navigator.languages.join(','), DEFAULT_LOCALE);
}

export function currentLocale(): Locale {
  return isLocale(i18n.resolvedLanguage) ? i18n.resolvedLanguage : DEFAULT_LOCALE;
}

export async function changeLocale(locale: Locale): Promise<void> {
  await i18n.changeLanguage(locale);
}

i18n.on('languageChanged', (language) => {
  if (!isLocale(language)) {
    return;
  }
  document.documentElement.lang = language;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, language);
  } catch {
    // Storage unavailable: the choice lasts for this visit only.
  }
});

void i18n.use(initReactI18next).init({
  resources: {
    tr: { translation: tr },
    en: { translation: en },
    el: { translation: el },
  },
  lng: detectInitialLocale(),
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: [...LOCALES],
  interpolation: { escapeValue: false }, // React already escapes.
  showSupportNotice: false, // no advertising line in the visitor's console
  returnNull: false,
});
document.documentElement.lang = currentLocale();

/** BCP 47 tag of the active language, for Intl formatting. */
export function currentLocaleTag(): string {
  return LOCALE_TAGS[currentLocale()];
}

export { i18n };
