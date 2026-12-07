import { DEFAULT_LOCALE, LOCALE_TAGS, isLocale, type Locale } from '@krokos/shared';
import { useTranslation } from 'react-i18next';

/** Active locale plus its BCP 47 tag, re-rendering on language change. */
export function useLocale(): { locale: Locale; tag: string } {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const locale: Locale = isLocale(language) ? language : DEFAULT_LOCALE;
  return { locale, tag: LOCALE_TAGS[locale] };
}
