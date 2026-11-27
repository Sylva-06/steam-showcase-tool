import { describe, expect, it } from 'vitest'
import {
  buildLocalePath,
  detectSystemLocale,
  getRouteLocale,
  normalizeLocale,
} from './messages'

function locationLike(pathname: string, search = '', hash = ''): Pick<Location, 'pathname' | 'search' | 'hash'> {
  return { pathname, search, hash }
}

describe('locale routing helpers', () => {
  it('normalizes supported browser language tags', () => {
    expect(normalizeLocale('uk-UA')).toBeNull()
    expect(normalizeLocale('zh-CN')).toBe('zh')
    expect(normalizeLocale('en-US')).toBe('en')
    expect(normalizeLocale('de-DE')).toBeNull()
  })

  it('detects the first supported system locale', () => {
    expect(detectSystemLocale(['de-DE', 'cs-CZ', 'zh-CN'])).toBe('zh')
    expect(detectSystemLocale(['de-DE'])).toBeNull()
  })

  it('reads exact supported locale prefixes from paths', () => {
    expect(getRouteLocale('/zh')).toBe('zh')
    expect(getRouteLocale('/en/')).toBe('en')
    expect(getRouteLocale('/zh/foo?x#y')).toBe('zh')
    expect(getRouteLocale('/uk-UA')).toBeNull()
    expect(getRouteLocale('/foo')).toBeNull()
  })

  it('builds locale paths while preserving suffix, search, and hash', () => {
    expect(buildLocalePath('zh', locationLike('/en/foo', '?x=1', '#top'))).toBe('/zh/foo?x=1#top')
    expect(buildLocalePath('en', locationLike('/', '?noiso=1'))).toBe('/en?noiso=1')
    expect(buildLocalePath('zh', locationLike('/foo', '', '#a'))).toBe('/zh/foo#a')
  })
})
