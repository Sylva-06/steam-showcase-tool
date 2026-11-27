import en from './en.json'
import zh from './zh.json'

export const SUPPORTED_LOCALES = ['zh', 'en'] as const
export const DEFAULT_LOCALE = 'en'
export const LOCALE_STORAGE_KEY = 'steam-artwork-studio:locale'

export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

export const localeLabels: Record<AppLocale, string> = {
  en: 'English',
  zh: '\u7b80\u4f53\u4e2d\u6587',
}

export const messagesByLocale: Record<AppLocale, typeof en> = {
  en,
  zh,
}

export const messages = messagesByLocale[DEFAULT_LOCALE]
export type MessageId = keyof typeof messages

export function isAppLocale(value: string): value is AppLocale {
  return SUPPORTED_LOCALES.includes(value as AppLocale)
}

export function normalizeLocale(value: string): AppLocale | null {
  const base = value.trim().toLowerCase().split('-')[0]
  return isAppLocale(base) ? base : null
}

export function detectSystemLocale(languages: readonly string[] = []): AppLocale | null {
  for (const language of languages) {
    const locale = normalizeLocale(language)
    if (locale) {
      return locale
    }
  }

  return null
}

export function getRouteLocale(pathname: string): AppLocale | null {
  const [maybeLocale] = pathname.replace(/^\/+/, '').split('/')
  return maybeLocale && isAppLocale(maybeLocale) ? maybeLocale : null
}

function stripLocalePrefix(pathname: string): string {
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`
  const parts = normalized.split('/')

  if (parts.length > 1 && isAppLocale(parts[1])) {
    const rest = parts.slice(2).join('/')
    return rest ? `/${rest}` : ''
  }

  return normalized === '/' ? '' : normalized
}

export function buildLocalePath(
  locale: AppLocale,
  locationLike: Pick<Location, 'pathname' | 'search' | 'hash'>,
): string {
  const suffix = stripLocalePrefix(locationLike.pathname)
  return `/${locale}${suffix}${locationLike.search}${locationLike.hash}`
}
