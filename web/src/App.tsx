import { useDesktopCopy } from "./i18n/desktopCopy";
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';
import './App.css';
import './desktopAppearance.css';
import './studioAppearance.css';
import './previewRefinement.css';
import { PreviewMark } from './components/PreviewIdentity';
import { PreviewSettings } from './components/PreviewSettings';
import { SelectionTrack } from './components/SelectionTrack';
import { GUIDE_SECTIONS, type TabKey } from './agents/appAgents';
import { TAB_DETAILS } from './appShellCatalog';
import { OnboardingTour } from './components/OnboardingTour';
import { RuntimeFailureDialog } from './components/RuntimeFailureDialog';
import { CreationPanel, type CreationMode } from './components/panels/CreationPanel';
import { GuidesPanel } from './components/panels/GuidesPanel';
import { LibraryPanel } from './components/panels/LibraryPanel';
import { DesktopLibraryPanel } from './components/panels/DesktopLibraryPanel';
import { SteamHelpersPanel, type UploadDestination } from './components/panels/SteamHelpersPanel';
import { ResourcesPanel } from './components/panels/ResourcesPanel';
import { ConvertProvider } from './contexts/convertContext';
import { SteamHelpersProvider, useSteamHelpersContext } from './contexts/steamHelpersContext';
import { SUPPORTED_LOCALES, localeLabels, type AppLocale } from './i18n/messages';
import { hasUnseenChangelog, storeChangelogSeen } from './changelogStorage';
const IS_DESKTOP = import.meta.env.VITE_DESKTOP === 'true';
const APP_VERSION = IS_DESKTOP ? __DESKTOP_APP_VERSION__ : __APP_VERSION__;

// The changelog and its text load only when someone opens it.
const ChangelogDialog = lazy(() => import('./components/ChangelogDialog'));
interface AppProps {
  locale: AppLocale;
  onLocaleChange: (locale: AppLocale) => void;
}
function App({
  locale,
  onLocaleChange
}: AppProps) {
  const t = useDesktopCopy();
  const intl = useIntl();
  const { actions: steamActions } = useSteamHelpersContext();
  const [tab, setTab] = useState<TabKey>('convert');
  const [creationMode, setCreationMode] = useState<CreationMode>('cut');
  const [guideUpload, setGuideUpload] = useState(false);
  const [desktopActionError, setDesktopActionError] = useState('');
  const [quickHelp,setQuickHelp]=useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingRun, setOnboardingRun] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [changelogUnseen, setChangelogUnseen] = useState(hasUnseenChangelog);
  const headerRef = useRef<HTMLElement | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const activeTab = TAB_DETAILS[tab];
  const desktopTitles: Record<TabKey, string> = {
    convert: '制作你的 Steam 展柜', library: '素材库',
    steam: '脚本与上传', resources: '美化资源', guides: '使用指南'
  };

  // The narrow-screen menu closes on Escape or on a tap anywhere outside the header.
  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        // Focus was inside the panel that is about to hide; hand it back to the button.
        if (document.getElementById('global-nav-menu')?.contains(document.activeElement)) {
          menuToggleRef.current?.focus();
        }
        setMenuOpen(false);
      }
    };
    const closeOnOutsidePointer = (event: PointerEvent): void => {
      if (!headerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
    };
  }, [menuOpen]);
  function selectTab(next: TabKey): void {
    if (IS_DESKTOP && next === 'steam') {
      setCreationMode('upload');
      setTab('convert');
    } else {
      setTab(next);
    }
    setMenuOpen(false);
    if (IS_DESKTOP) window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function reopenOnboarding(): void {
    setMenuOpen(false);
    setOnboardingRun(current => current + 1);
    setQuickHelp(true);
  }
  function openConvertWorkspace(): void {
    if (IS_DESKTOP) {
      selectTab('convert');
      return;
    }
    setMenuOpen(false);
    setTab('convert');
    document.getElementById('workspace')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }
  function openLibrary(): void {
    if (IS_DESKTOP) {
      selectTab('library');
      return;
    }
    setTab('library');
    document.getElementById('workspace')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }
  const trademarkDisclaimer = <footer className="app-disclaimer" role="contentinfo">
      <p>{intl.formatMessage({
        id: 'app.footer.trademark1'
      })}</p>
      <p>{intl.formatMessage({
        id: 'app.footer.trademark2'
      })}</p>
      <p>
        {intl.formatMessage({
        id: 'app.footer.sourceCode'
      })}{' '}
        <a href="https://github.com/lannahirave/steam-artwork-simplifier">
          {intl.formatMessage({
          id: 'app.nav.github'
        })}
        </a>{' '}
        | {intl.formatMessage({
        id: 'app.footer.license'
      })}{' '}
        <a href="/LICENSE.txt">AGPL-3.0-or-later</a> | {intl.formatMessage({
        id: 'app.footer.notices'
      })}{' '}
        <a href="/THIRD_PARTY_NOTICES.txt">{intl.formatMessage({
          id: 'app.footer.view'
        })}</a>
      </p>
    </footer>;
  function openUpload(type: UploadDestination): void {
    setGuideUpload(type === 'guide');
    if (type !== 'guide') steamActions.onSelectUploadType(type);
    selectTab('steam');
    if (IS_DESKTOP) {
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.creation-tabs [data-onboarding-target="nav-steam"]')?.focus());
    } else {
      window.scrollTo(0, 0);
    }
  }
  const tabPanels: Record<Exclude<TabKey, 'convert'>, ReactNode> = {
    library: (window.artworkDesktop?.library||(IS_DESKTOP&&location.protocol==='steam-artwork:'))?<DesktopLibraryPanel onboardingTarget="library"/>:<LibraryPanel onboardingTarget="library" />,
    steam: <SteamHelpersPanel onboardingTarget="steam" />,
    guides: <GuidesPanel guides={GUIDE_SECTIONS} onboardingTarget="guides" />,
    resources: <ResourcesPanel/>
  };
  const embeddedUploadPanel = useMemo(() => IS_DESKTOP ? (
    <SteamHelpersPanel onboardingTarget="steam" embedded guideSelected={guideUpload} onSelectGuide={setGuideUpload} />
  ) : undefined, [guideUpload]);

  async function openExportFolder(): Promise<void> {
    const desktop = window.artworkDesktop;
    if (!desktop) return;
    setDesktopActionError('');
    try {
      const error = await desktop.openFolder('exports');
      if (error) setDesktopActionError(error);
    } catch (error) {
      setDesktopActionError(error instanceof Error ? error.message : String(error));
    }
  }
  const settings = <PreviewSettings label={t('设置')}>
              <span className="nav-version">V{APP_VERSION}</span>
              <select className="nav-language" aria-label={intl.formatMessage({
              id: 'app.nav.language'
            })} value={locale} onChange={event => onLocaleChange(event.target.value as AppLocale)}>
                {SUPPORTED_LOCALES.map(item => <option key={item} value={item}>
                    {localeLabels[item]}
                  </option>)}
              </select>
              <button type="button" className="nav-help" onClick={reopenOnboarding}>
                {intl.formatMessage({
                id: 'app.nav.help'
              })}
              </button>
              {IS_DESKTOP && window.artworkDesktop && (
                <button type="button" className="nav-help" onClick={() => void openExportFolder()}>{t('打开最近导出文件夹')}</button>
              )}
              <button type="button" className="nav-help nav-changelog" aria-haspopup="dialog" onClick={() => {
              setMenuOpen(false);
              setChangelogOpen(true);
              storeChangelogSeen();
              setChangelogUnseen(false);
            }}>
                {intl.formatMessage({
                id: 'app.nav.changelog'
              })}
                {changelogUnseen && <>
                    <span className="nav-changelog-dot" aria-hidden="true" />
                    <span className="visually-hidden">{intl.formatMessage({
                    id: 'app.nav.changelogNew'
                  })}</span>
                  </>}
              </button>
              <a className="nav-source" href="https://github.com/lannahirave/steam-artwork-simplifier">
                {intl.formatMessage({
                id: 'app.nav.github'
              })}
              </a>
          </PreviewSettings>;
  return <div className={IS_DESKTOP ? 'apple-app desktop-app' : 'apple-app'}>
      <header ref={headerRef} className="global-nav">
        <div className="global-nav-inner">
          <button type="button" className="global-nav-brand" data-onboarding-target={IS_DESKTOP ? "nav-convert" : undefined} onClick={openConvertWorkspace}><span className="preview-brand-mark"><PreviewMark/></span>
            {intl.formatMessage({
            id: 'app.brand'
          })}
          </button>
          {IS_DESKTOP ? <div className="studio-utilities">
            <button type="button" aria-pressed={tab === 'library'} data-onboarding-target="nav-library" onClick={() => selectTab('library')}>{t('素材库')}</button>
            <button type="button" aria-pressed={tab === 'resources'} data-onboarding-target="nav-resources" onClick={() => selectTab('resources')}>{t('美化资源')}</button>
            {settings}
          </div> : <>
          <button ref={menuToggleRef} type="button" className="nav-menu-toggle" aria-expanded={menuOpen} aria-controls="global-nav-menu" aria-label={intl.formatMessage({
          id: menuOpen ? 'app.nav.menuClose' : 'app.nav.menu'
        })} data-onboarding-target="nav-menu" onClick={() => setMenuOpen(open => !open)}>
            <span className="nav-menu-current">{intl.formatMessage({
              id: activeTab.label
            })}</span>
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
              {menuOpen ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 6h14M3 10h14M3 14h14" />}
            </svg>
          </button>
          <div id="global-nav-menu" className={menuOpen ? 'global-nav-menu open' : 'global-nav-menu'}>
            <nav className="global-nav-links" aria-label={intl.formatMessage({
            id: 'app.nav.primary'
          })}>
              {Object.entries(TAB_DETAILS).filter(([key]) => key !== 'guides' && key !== 'resources').map(([key, item]) => <button key={key} type="button" className={tab === key ? 'global-nav-link active' : 'global-nav-link'} aria-pressed={tab === key} data-onboarding-target={`nav-${key}`} onClick={() => selectTab(key as TabKey)}>
                  {key==='steam'?t('脚本与上传'):intl.formatMessage({id:item.label})}
                </button>)}
              <SelectionTrack value={tab} kind="underline"/>
            </nav>
            <div className="global-nav-actions">{settings}</div>
          </div></>}
        </div>
      </header>

      {quickHelp&&<dialog className="preview-help" ref={el=>{if(el&&!el.open)el.showModal()}} onClose={()=>setQuickHelp(false)}><div className="preview-dialog-heading"><h2>{t('使用帮助')}</h2><button type="button" onClick={()=>setQuickHelp(false)} aria-label={t('关闭')}>×</button></div><ol><li>{t('添加素材，选择展柜样式。')}</li><li>{t('在预览中调整范围，生成后保存整组。')}</li><li>{t('制作音乐展柜时，可导入图片或带封面的音乐文件。')}</li><li>{t(IS_DESKTOP ? '在制作区切换到「脚本与上传」即可查看上传网址和脚本。' : '上传说明与脚本在“脚本与上传”中。')}</li></ol><button type="button" className="btn btn-primary" onClick={()=>{setQuickHelp(false);selectTab('steam')}}>{t('打开脚本与上传')}</button></dialog>}
      <RuntimeFailureDialog />
      {changelogOpen && <Suspense fallback={null}>
          <ChangelogDialog onClose={() => setChangelogOpen(false)} />
        </Suspense>}

      <main className="shell">
        {/* First in <main> so the tour card is the next Tab stop after the header. */}
        <OnboardingTour key={onboardingRun} open={showOnboarding} onOpenChange={setShowOnboarding} onSelectTab={selectTab} />

        {IS_DESKTOP ? tab !== 'convert' && (
          <div className="studio-page-heading">
            <button type="button" onClick={openConvertWorkspace}>{t('← 返回制作')}</button>
            <h1>{t(desktopTitles[tab])}</h1>
          </div>
        ) : <section className="hero"><div className="hero-copy">
          <h1>{intl.formatMessage({ id: 'app.brand' })}</h1>
        </div></section>}


        {desktopActionError && <p role="alert" className="error">{desktopActionError}</p>}
        <section id="workspace" className="workspace-frame">
          <ConvertProvider>
            <div className="persistent-workspace" hidden={tab !== 'convert'}>
              <CreationPanel active={tab === 'convert'} mode={creationMode} onChangeMode={setCreationMode}
                onOpenLibrary={openLibrary} onOpenUpload={openUpload} sampleAvailable
                uploadPanel={embeddedUploadPanel} />
            </div>
            {tab !== 'convert' && tabPanels[tab]}
          </ConvertProvider>
        </section>

        {IS_DESKTOP ? <details className="legal-details"><summary>{t("关于与开源许可")}</summary>{trademarkDisclaimer}</details> : trademarkDisclaimer}
      </main>
    </div>;
}
export default function AppWithSteamHelpers(props: AppProps) {
  return <SteamHelpersProvider><App {...props} /></SteamHelpersProvider>;
}
