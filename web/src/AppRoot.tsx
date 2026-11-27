import {migrateDesktopLibrary} from './lib/artworkLibrary'
import { useEffect, useState } from 'react'
import { IntlProvider } from 'react-intl'
import App from './App'
import { desktopZh as DESKTOP_ZH } from './i18n/desktopZh'
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  buildLocalePath,
  detectSystemLocale,
  getRouteLocale,
  messagesByLocale,
  normalizeLocale,
  type AppLocale,
} from './i18n/messages'
import {applyTheme,storeTheme} from './theme'

function getNavigatorLanguages(): string[] {
  return Array.from(navigator.languages?.length ? navigator.languages : [navigator.language])
}

function readStoredLocale(): AppLocale | null {
  const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
  return stored ? normalizeLocale(stored) : null
}

function resolveFallbackLocale(): AppLocale {
  return readStoredLocale() ?? (import.meta.env.VITE_DESKTOP === 'true'
    ? 'zh'
    : detectSystemLocale(getNavigatorLanguages()) ?? DEFAULT_LOCALE)
}

function resolveInitialLocale(): AppLocale {
  return getRouteLocale(window.location.pathname) ?? resolveFallbackLocale()
}

function currentRoute(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

function updateLocaleRoute(locale: AppLocale, mode: 'push' | 'replace'): void {
  const nextPath = buildLocalePath(locale, window.location)
  if (currentRoute() === nextPath) {
    return
  }

  if (mode === 'replace') {
    window.history.replaceState(null, '', nextPath)
    return
  }

  window.history.pushState(null, '', nextPath)
}

export function AppRoot() {
  const [locale, setLocale] = useState<AppLocale>(resolveInitialLocale)
  useEffect(() => {
    void migrateDesktopLibrary()
    applyTheme('dark')
    storeTheme('dark')
    if (import.meta.env.VITE_DESKTOP === 'true') {
      void window.artworkDesktop?.setTheme('dark').catch(() => {})
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
    if (import.meta.env.VITE_DESKTOP === 'true') {
      void window.artworkDesktop?.setLocale(locale).catch(() => {})
    }
  }, [locale])

  useEffect(() => {
    if (!getRouteLocale(window.location.pathname)) {
      updateLocaleRoute(locale, 'replace')
    }
  }, [locale])

  useEffect(() => {
    const handlePopState = (): void => {
      const routeLocale = getRouteLocale(window.location.pathname)
      if (routeLocale) {
        setLocale(routeLocale)
        return
      }

      const fallbackLocale = resolveFallbackLocale()
      setLocale(fallbackLocale)
      updateLocaleRoute(fallbackLocale, 'replace')
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function handleLocaleChange(nextLocale: AppLocale): void {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale)
    setLocale(nextLocale)
    updateLocaleRoute(nextLocale, 'push')
  }

  return (
    <IntlProvider locale={locale} messages={
      import.meta.env.VITE_DESKTOP === 'true' && locale === 'zh'
        ? { ...messagesByLocale[locale], ...DESKTOP_ZH }
        : messagesByLocale[locale]
    }>
      <App
        locale={locale}
        onLocaleChange={handleLocaleChange}
      />
    </IntlProvider>
  )
}
