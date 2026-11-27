import {act,render,screen,waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {AppRoot} from './AppRoot'
import {LOCALE_STORAGE_KEY} from './i18n/messages'
import {THEME_STORAGE_KEY} from './theme'

function languages(values:string[]){Object.defineProperty(navigator,'languages',{configurable:true,value:values});Object.defineProperty(navigator,'language',{configurable:true,value:values[0]})}
beforeEach(()=>{
 localStorage.clear();localStorage.setItem('steam-artwork-studio:onboarding-complete','true');languages(['en-US']);history.replaceState(null,'','/')
 // jsdom has no layout observer; real resizing and sliding are covered by native UI checks.
 vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
describe('locale routing with Chinese and English',()=>{
 it('detects a supported system locale',async()=>{languages(['uk-UA','zh-CN']);render(<AppRoot/>);await waitFor(()=>expect(location.pathname).toBe('/zh'));expect(document.documentElement.lang).toBe('zh')})
 it('prefers a stored supported locale',async()=>{localStorage.setItem(LOCALE_STORAGE_KEY,'zh');languages(['en-US']);render(<AppRoot/>);await waitFor(()=>expect(location.pathname).toBe('/zh'))})
 it('prefers the explicit route over storage',async()=>{localStorage.setItem(LOCALE_STORAGE_KEY,'zh');history.replaceState(null,'','/en');render(<AppRoot/>);await waitFor(()=>expect(document.documentElement.lang).toBe('en'))})
 it('switches language and offers exactly two languages',async()=>{history.replaceState(null,'','/zh');const {container}=render(<AppRoot/>);const select=container.querySelector<HTMLSelectElement>('.nav-language')!;expect(Array.from(select.options,o=>o.value)).toEqual(['zh','en']);await userEvent.selectOptions(select,'en');expect(location.pathname).toBe('/en');expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');expect(document.documentElement.lang).toBe('en')})
 it('ignores unsupported language preferences',async()=>{localStorage.setItem(LOCALE_STORAGE_KEY,'cs');languages(['uk-UA','en-US']);render(<AppRoot/>);await waitFor(()=>expect(location.pathname).toBe('/en'))})
})
describe('fixed dark appearance',()=>{
 it.each(['light','dark'])('keeps dark appearance on a %s OS',scheme=>{Object.defineProperty(window,'matchMedia',{configurable:true,value:(query:string)=>({matches:query.includes('dark')&&scheme==='dark',media:query,addEventListener:vi.fn(),removeEventListener:vi.fn()})});render(<AppRoot/>);expect(document.documentElement.dataset.theme).toBe('dark');expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');expect(screen.queryByRole('button',{name:/Switch to .* theme/})).not.toBeInTheDocument()})
 it('overrides an older light preference and is stable after system change events',()=>{localStorage.setItem(THEME_STORAGE_KEY,'light');render(<AppRoot/>);act(()=>window.dispatchEvent(new Event('change')));expect(document.documentElement.dataset.theme).toBe('dark');expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')})
})

describe('available workspaces',()=>{
 it.each(['zh','en'])('removes repair tools in %s',locale=>{history.replaceState(null,'','/'+locale);const {container}=render(<AppRoot/>);expect(container.querySelector('[data-onboarding-target="nav-patch"]')).toBeNull();for(const key of ['convert','library','steam'])expect(container.querySelector('[data-onboarding-target="nav-'+key+'"]')).not.toBeNull()})
})
