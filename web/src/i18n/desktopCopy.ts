import { useIntl } from 'react-intl'
import translations from './desktopTranslations.json'
import { normalizeLocale, type AppLocale } from './messages'

export function desktopCopy(source: string, locale: AppLocale): string {
  if (locale === 'zh') return source
  const dictionary: Record<string, string> = translations[locale]
  return dictionary[source] ?? source
}

/** App-owned desktop text; filenames, links and external artwork remain unchanged. */
export function useDesktopCopy(): (source: string) => string {
  const { locale } = useIntl()
  return source => desktopCopy(source, normalizeLocale(locale) ?? 'en')
}
