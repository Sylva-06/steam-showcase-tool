import type {DiskLibraryApi} from './desktopLibrary'
export interface DesktopStorageInfo {
  dataDirectory: string
  libraryDirectory: string
  exportDirectory: string
  hasExported: boolean
  version: string
  legacyDataDirectory: string | null
}

declare global {
  interface Window {
    artworkDesktop?: {
      library?: DiskLibraryApi
      getStorageInfo: () => Promise<DesktopStorageInfo>
      openFolder: (kind: 'data' | 'exports' | 'legacy') => Promise<string>
      setTheme: (theme: 'light' | 'dark' | 'system') => Promise<string>
      setLocale: (locale: 'en' | 'uk' | 'cs' | 'es' | 'zh') => Promise<string>
    }
  }
}
