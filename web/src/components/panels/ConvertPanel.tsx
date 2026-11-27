import {diskLibrary} from '../../lib/desktopLibrary';
import { SelectionTrack } from '../SelectionTrack';
import { useDesktopCopy } from "../../i18n/desktopCopy";
import { useRef, useState, type CSSProperties } from 'react';
import { useIntl } from 'react-intl';
import type { BackgroundMode, ConversionConfig, OptimizationMode, ShadowDarkening } from '../../lib/types';
import { countAdvancedConfigOverrides } from '../../lib/defaults';
import { MAX_SAFE_WASM_WORKERS } from '../../lib/presetPlan';
import { SHADOW_DARKENING_LEVELS } from '../../lib/shadowDarkening';
import { parseHexByte } from '../../lib/validation';
import { formatElapsed } from '../../agents/appAgents';
import { useConvertContext } from '../../contexts/convertContext';
import { SwitchCard } from '../SwitchCard';
import { CutPreview } from '../CutPreview';
import { FeedbackPrompt } from '../FeedbackPrompt';
import { chineseError, formatChineseProgress, translateRuntimeText } from '../../lib/runtimeChinese';
import { englishRuntimeText } from '../../lib/runtimeEnglish';

/** A 6-second clip made for this app (a disc crossing a dusk sky, with a running clock to trim against). */
const SAMPLE_SOURCE_URL = '/samples/sample-clip.mp4';
const SAMPLE_SOURCE_NAME = 'sample-clip.mp4';
import { Button } from '../ui/Button';
import { MAX_OUTPUT_HEIGHT, clampOutputHeight } from '../../lib/frameFit';
import type { UploadDestination } from './SteamHelpersPanel';
import { STEAM_GUIDE_UPLOAD_URL } from '../../lib/steamSnippets';
import { BACKGROUND_MODES } from '../../lib/transparency';
interface ConvertPanelProps {
  active?: boolean;
  onboardingTarget?: string;
  /** True while the onboarding tour runs; Use sample clip is only offered then. */
  sampleAvailable?: boolean;
  /** Switches to the Library tab. */
  onOpenLibrary?: () => void;
  onOpenUpload?: (type: UploadDestination) => void;
}
export function ConvertPanel(props: ConvertPanelProps) {
  const t = useDesktopCopy();
  const intl = useIntl();
  const [fileActionError,setFileActionError]=useState('');
  async function openSaved(id:string,index?:number){try{const failure=await(index===undefined?diskLibrary()!.openFolder(id):diskLibrary()!.openFile(id,index));setFileActionError(failure||'')}catch(e){setFileActionError(e instanceof Error?e.message:String(e))}}
  const {
    active = true,
    onboardingTarget,
    onOpenLibrary,
    onOpenUpload,
    sampleAvailable = false
  } = props;
  const {
    state,
    actions,
    meta
  } = useConvertContext();
  const {
    config,
    sourceFile,
    sourceEdit,
    busy,
    finishingCurrent,
    estimatingFps,
    fpsEstimateInfo,
    progressPercent,
    progressLabel,
    elapsedMs,
    lastElapsedMs,
    warnings,
    progress,
    error,
    artifactViews,
    resultPreset,
    feedbackPromptOpen,
    profilePreviewError,
    librarySave,
    fpsHeadroom
  } = state;
  const {
    setConfig,
    onUpdatePreset,
    onSourceFileChange,
    onSourceEditChange,
    onEstimateAndApplyFps,
    onRunConversion,
    onConvertAtSuggestedFps,
    onCancelConversion,
    onFinishCurrentConversion,
    onDownloadZip,
    onResetConvertState,
    onUpdateWorkshopParts,
    onUpdateWorkshopRows,
    onDismissFeedbackPrompt,
    onOpenProfilePreview
  } = actions;
  const {
    convertDisabled,
    optimizationDisabled,
    standardRetriesEffective,
    retryControlsDisabled,
    precheckEffective,
    retryFpsEffective,
    retryQualityEffective,
    lossyEffective,
    isCompactStrip,
    resultsGridClassName,
    getQualityReductionPercent,
    downloadBlob: onDownloadBlob,
    presetPlan,
    showLongMp4Memo,
    showWorkshopMemoryMemo,
    browserSupport,
    profilePreviewAvailable
  } = meta;
  const sharedBatch = import.meta.env.VITE_DESKTOP === 'true' && (config.preset === 'workshop' || config.preset === 'showcase') && Boolean(sourceFile && !/\.(png|jpe?g|bmp|webp)$/i.test(sourceFile.name));
  const desktopChinese = import.meta.env.VITE_DESKTOP === 'true' && intl.locale === 'zh';
  const readableLabel = desktopChinese ? error ? chineseError(error) : busy && progress.length ? formatChineseProgress(progress[progress.length - 1]) : translateRuntimeText(progressLabel) : englishRuntimeText(progressLabel);
  const diagnosticText = browserSupport.diagnosticLog.join('\n');
  const resultsGridStyle = resultsGridClassName.includes('workshop-grid') ? {
    '--workshop-columns': config.parts
  } as CSSProperties : undefined;
  const advancedOverrideCount = countAdvancedConfigOverrides(config);
  // Reset Results clears the last run's output, log, warnings and errors (not the source or settings).
  const hasResults = artifactViews.length > 0 || progress.length > 0 || warnings.length > 0 || error !== '' || profilePreviewError !== '' || fpsEstimateInfo !== '' || lastElapsedMs !== null;
  const autoSourceRef = useRef<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [recommendation, setRecommendation] = useState('');
  function detectLayout(file: File, width: number, height: number): void {
    if (autoSourceRef.current !== file) return;
    autoSourceRef.current = null;
    if (width / height < 0.9) {
      onUpdatePreset('featured');
      setRecommendation("竖图 · 已选单幅，可自行切换");
    } else if (width / height > 1.1) {
      onUpdatePreset('workshop');
      onUpdateWorkshopRows(1);
      onUpdateWorkshopParts(5);
      setRecommendation("横图 · 已选单排 5 张，可自行切换");
    } else {
      setRecommendation("接近正方形 · 按需要选择展柜");
    }
  }
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const [sampleState, setSampleState] = useState<'idle' | 'loading' | 'error'>('idle');

  /**
   * Puts the bundled sample into the real file input and fires its change event, so it takes exactly
   * the path a picked file does and the input shows its name.
   */
  async function loadSampleSource(): Promise<void> {
    const input = sourceInputRef.current;
    if (!input) {
      return;
    }
    setSampleState('loading');
    try {
      const response = await fetch(SAMPLE_SOURCE_URL);
      if (!response.ok) {
        throw new Error(`Sample request failed with ${response.status}`);
      }
      const blob = await response.blob();
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], SAMPLE_SOURCE_NAME, {
        type: 'video/mp4'
      }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', {
        bubbles: true
      }));
      setSampleState('idle');
    } catch {
      setSampleState('error');
    }
  }
  return <section className="panel panel-convert" data-onboarding-target={onboardingTarget}>
      <h2>{intl.formatMessage({
        id: 'convert.title'
      })}</h2>
      <p className="panel-intro">{intl.formatMessage({
        id: 'convert.intro'
      })}</p>

      {!browserSupport.supported && <section className="browser-support-warning" aria-live="polite">
          <div className="browser-support-head">
            <div>
              <p className="browser-support-kicker">
                {intl.formatMessage({
              id: 'convert.browserSupport.kicker'
            })}
              </p>
              <h3>{intl.formatMessage({
              id: 'convert.browserSupport.title'
            })}</h3>
            </div>
          </div>
          <p>{desktopChinese ? '本机运行环境缺少转换所需的接口。请重新启动程序；若仍异常，请完整解压发行包后重试。' : browserSupport.summary}</p>
          <ul>
            {browserSupport.reasons.map(reason => <li key={reason.code}>
                <strong>{desktopChinese ? '运行环境异常' : reason.label}</strong>
                <span>{desktopChinese ? `诊断编号：${reason.code}（详细信息见下方）` : reason.detail}</span>
              </li>)}
          </ul>
          <details className="browser-support-details">
            <summary>{intl.formatMessage({
            id: 'convert.browserSupport.details'
          })}</summary>
            <pre>{diagnosticText}</pre>
          </details>
        </section>}

      <div className="studio-workspace">
        <div className={`studio-source${dragging ? ' is-dragging' : ''}`} onDragOver={event => {
        event.preventDefault();
        if (!busy) setDragging(true);
      }} onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }} onDrop={event => {
        event.preventDefault();
        setDragging(false);
        const input = sourceInputRef.current;
        if (busy || !input || !event.dataTransfer.files.length) return;
        input.files = event.dataTransfer.files;
        input.dispatchEvent(new Event('change', {
          bubbles: true
        }));
      }}>
            <label className="field-source" data-onboarding-target="source">
              {intl.formatMessage({
            id: 'convert.sourceFile'
          })}
              <div className="field-input-row source-input-row">
                <span className="localized-file-picker">
                  <span className="localized-file-button">{t('选择文件')}</span>
                  <span className="localized-file-name" title={sourceFile?.name}>{sourceFile?.name ?? t('未选择文件')}</span>
                  <input ref={sourceInputRef} type="file" disabled={busy}
            // The label also wraps the sample button; keep its text out of the input's name.
            aria-label={intl.formatMessage({
              id: 'convert.sourceFile'
            })} accept="video/*,.gif,image/gif,.png,image/png,.webp,image/webp,.jpg,.jpeg,image/jpeg,.bmp,image/bmp" onChange={event => {
              setSampleState('idle');
              autoSourceRef.current = import.meta.env.VITE_DESKTOP === 'true' ? event.target.files?.[0] ?? null : null;
              setRecommendation('');
              onSourceFileChange(event);
            }} />
                </span>
                {sampleAvailable && !sourceFile && <Button size="small" disabled={busy || sampleState === 'loading'} onClick={() => void loadSampleSource()}>
                    {intl.formatMessage({
                id: sampleState === 'loading' ? 'convert.sample.loading' : 'convert.sample.use'
              })}
                  </Button>}
              </div>
              {sampleAvailable && sampleState === 'error' && <small className="field-note" role="alert">
                  {intl.formatMessage({
              id: 'convert.sample.error'
            })}
                </small>}
            </label>

            {sourceFile && <CutPreview active={active} file={sourceFile} config={config} edit={sourceEdit} onEditChange={onSourceEditChange} onDimensions={detectLayout} disabled={busy} />}


        </div>
        <div className="studio-settings">
      <div className="config-groups studio-config">
        <section className="config-group">
          <h3>{intl.formatMessage({
                id: 'convert.sourceLayout'
              })}</h3>
          <div className="form-grid form-grid-source">
            <label className="field-preset" data-onboarding-target="preset">
              {intl.formatMessage({
                  id: 'convert.preset'
                })}
              <select aria-hidden="true" tabIndex={-1} value={config.preset} onChange={event => {
                  autoSourceRef.current = null;
                  setRecommendation('');
                  onUpdatePreset(event.target.value as ConversionConfig['preset']);
                }}>
                <option value="workshop">{intl.formatMessage({
                      id: 'convert.option.workshop'
                    })}</option>
                <option value="showcase">{intl.formatMessage({
                      id: 'convert.option.showcase'
                    })}</option>
                <option value="featured">{intl.formatMessage({
                      id: 'convert.option.featured'
                    })}</option>
                <option value="guide">{intl.formatMessage({
                      id: 'convert.option.guide'
                    })}</option>
              </select>
            </label>

            <div className="preview-preset-cards" role="group" aria-label={t('展柜样式')}>{([['workshop','创意工坊','五张切片'],['showcase','艺术作品','主图与侧图'],['featured','单幅作品','完整画面'],['guide','指南方图','方形封面']] as const).map(([id,title,desc])=><button key={id} type="button" aria-pressed={config.preset===id} disabled={busy} onClick={()=>{autoSourceRef.current=null;setRecommendation('');onUpdatePreset(id)}}><span className={'preview-preset-diagram '+id}>{Array.from({length:id==='workshop'?5:id==='showcase'?2:1},(_,i)=><i key={i}/>)}</span><strong>{t(title)}</strong><small>{t(desc)}</small></button>)}<SelectionTrack value={config.preset} kind="outline"/></div>
            {recommendation && <p className="studio-recommendation" role="status">{t(recommendation)}</p>}

            {presetPlan.preset === 'workshop' && <div className="workshop-fields">
                <div className="studio-rows" style={{
                  '--selected-row': config.workshopRows - 1
                } as CSSProperties} role="group" aria-label={intl.formatMessage({
                  id: 'convert.workshopRows'
                })}>
                  {([1, 2, 3] as const).map(rows => <button type="button" key={rows} aria-pressed={config.workshopRows === rows} onClick={() => {
                    autoSourceRef.current = null;
                    onUpdateWorkshopRows(rows);
                  }}>
                    {rows} {t("排")}<small>{config.parts * rows} {t("张")}</small>
                  </button>)}
                </div>
                <details className="studio-slice-options"><summary>{t("自定义切片尺寸")}</summary>                <label className="field-layout">
                  {intl.formatMessage({
                      id: 'convert.parts'
                    })}
                  <input type="number" min={1} max={12} value={config.parts} onChange={event => onUpdateWorkshopParts(Number.parseInt(event.target.value, 10) || 1)} />
                </label>
                <label className="field-layout">
                  {intl.formatMessage({
                      id: 'convert.partWidth'
                    })}
                  <input type="number" min={1} value={config.partWidth} onChange={event => setConfig(prev => ({
                      ...prev,
                      partWidth: Number.parseInt(event.target.value, 10) || 1
                    }))} />
                </label>
                </details>
                <label className="field-layout">
                  {intl.formatMessage({
                    id: 'convert.workshopRows'
                  })}
                  <select value={config.workshopRows} onChange={event => onUpdateWorkshopRows(Number.parseInt(event.target.value, 10) as ConversionConfig['workshopRows'])}>
                    <option value={1}>{intl.formatMessage({
                        id: 'convert.option.rows1'
                      })}</option>
                    <option value={2}>{intl.formatMessage({
                        id: 'convert.option.rows2'
                      })}</option>
                    <option value={3}>{intl.formatMessage({
                        id: 'convert.option.rows3'
                      })}</option>
                  </select>
                </label>
              </div>}

            {showWorkshopMemoryMemo && <div className="advisory-memo memory high-memory-advisory">
                <strong>{intl.formatMessage({
                    id: 'convert.memoryMemo.title'
                  })}</strong>
                <p>{intl.formatMessage({
                    id: 'convert.memoryMemo.body'
                  })}</p>
              </div>}

            <details className="studio-size-options"><summary>{t("尺寸与背景")}</summary>
            {presetPlan.preset === 'featured' && <label className="field-layout">
                {intl.formatMessage({
                    id: 'convert.featuredWidth'
                  })}
                <input type="number" min={1} value={config.featuredWidth} onChange={event => setConfig(prev => ({
                    ...prev,
                    featuredWidth: Number.parseInt(event.target.value, 10) || 1
                  }))} />
              </label>}

            {presetPlan.preset === 'guide' && <label className="field-layout">
                {intl.formatMessage({
                    id: 'convert.guideSize'
                  })}
                <input value={intl.formatMessage({
                    id: 'convert.fixed.guideSize'
                  })} disabled />
              </label>}

            {presetPlan.preset === 'showcase' && <>
                <label className="field-layout-wide">
                  {intl.formatMessage({
                      id: 'convert.showcaseSplit'
                    })}
                  <input value={intl.formatMessage({
                      id: 'convert.fixed.showcaseSplit'
                    })} disabled />
                </label>
                <label className="field-layout-wide">
                  {intl.formatMessage({
                      id: 'convert.showcaseTotalWidth'
                    })}
                  <input value={intl.formatMessage({
                      id: 'convert.fixed.showcaseWidth'
                    })} disabled />
                </label>
              </>}

            <div className="height-background-fields">
              {presetPlan.preset !== 'guide' && <>
                <label className="field-layout">
                  {intl.formatMessage({
                        id: 'convert.outputHeight'
                      })}
                  <input type="number" min={1} max={MAX_OUTPUT_HEIGHT} inputMode="numeric" placeholder={intl.formatMessage({
                        id: 'convert.outputHeight.auto'
                      })} value={config.outputHeight > 0 ? config.outputHeight : ''} aria-describedby="output-height-note" onChange={event => setConfig(prev => ({
                        ...prev,
                        outputHeight: clampOutputHeight(Number.parseInt(event.target.value, 10))
                      }))} />
                </label>
                <label className="field-layout">
                  {intl.formatMessage({
                        id: 'convert.heightFit'
                      })}
                  <select value={config.heightFit} disabled={config.outputHeight <= 0} onChange={event => setConfig(prev => ({
                        ...prev,
                        heightFit: event.target.value as ConversionConfig['heightFit']
                      }))}>
                    <option value="crop">{intl.formatMessage({
                            id: 'convert.option.fitCrop'
                          })}</option>
                    <option value="letterbox">{intl.formatMessage({
                            id: 'convert.option.fitLetterbox'
                          })}</option>
                  </select>
                </label>
              </>}
              <label className="field-layout">
                {intl.formatMessage({
                      id: 'convert.background'
                    })}
                <select value={config.background} aria-describedby="background-note" onChange={event => setConfig(prev => ({
                      ...prev,
                      background: event.target.value as BackgroundMode
                    }))}>
                  {BACKGROUND_MODES.map(mode => <option key={mode} value={mode}>
                      {intl.formatMessage({
                          id: `convert.background.${mode}`
                        })}
                    </option>)}
                </select>
              </label>
              <div className="field-help-row">
                {presetPlan.preset !== 'guide' && <details className="field-help">
                  <summary>{t("高度与适配说明")}</summary>
                  <p id="output-height-note" className="field-note">{intl.formatMessage({
                          id: 'convert.outputHeight.note'
                        })}</p>
                </details>}
                <details className="field-help">
                  <summary>{t("背景说明")}</summary>
                  <p id="background-note" className="field-note">
                    {intl.formatMessage({
                          id: 'convert.background.note'
                        })}
                    {presetPlan.preset === 'guide' && config.background !== 'black' && <> {intl.formatMessage({
                            id: 'convert.background.guideNote'
                          })}</>}
                  </p>
                </details>
              </div>
            </div>

            </details>
            {showLongMp4Memo && <div className="advisory-memo source-advisory">
                <strong>{intl.formatMessage({
                    id: 'convert.longMp4Memo.title'
                  })}</strong>
                <p>{intl.formatMessage({
                    id: 'convert.longMp4Memo.body'
                  })}</p>
              </div>}
          </div>
        </section>

        <section className="config-group">
          <p className="preview-output-limit">{t("每片 GIF ≤5 MB · 整组同步")}</p><details className="preview-output-settings"><summary>{t("输出设置")}<span>{config.gifFps} FPS</span></summary>
          <div className="form-grid form-grid-budget">





            <label className="field-fps">
              {intl.formatMessage({
                  id: 'convert.gifFps'
                })}
              <div className="field-input-row">
                <input type="number" min={1} value={config.gifFps} onChange={event => setConfig(prev => ({
                    ...prev,
                    gifFps: Number.parseInt(event.target.value, 10) || 1
                  }))} />
                {!sharedBatch && <Button size="small" disabled={!sourceFile || busy || estimatingFps} onClick={onEstimateAndApplyFps}>
                  {intl.formatMessage({
                      id: estimatingFps ? 'convert.estimating' : 'convert.estimate'
                    })}
                </Button>}
              </div>
              {fpsEstimateInfo && <small className="field-note">{intl.locale === 'zh' ? translateRuntimeText(fpsEstimateInfo) : fpsEstimateInfo}</small>}
            </label>

            {!sharedBatch && <label>
              {intl.formatMessage({
                  id: 'convert.optimizationMode'
                })}
              <select disabled={optimizationDisabled} value={config.optimizationMode} onChange={event => setConfig(prev => ({
                  ...prev,
                  optimizationMode: event.target.value as OptimizationMode
                }))}>
                <option value="hybrid">{intl.formatMessage({
                      id: 'convert.optimizationMode.hybrid'
                    })}</option>
                <option value="quality-first">{intl.formatMessage({
                      id: 'convert.optimizationMode.qualityFirst'
                    })}</option>
                <option value="fast-fit">{intl.formatMessage({
                      id: 'convert.optimizationMode.fastFit'
                    })}</option>
              </select>
            </label>}

            {optimizationDisabled && <p className="config-note budget-note">
                {intl.formatMessage({
                  id: 'convert.rawModeActive'
                })}
              </p>}
          </div>
        </details></section>
      </div>

      {(busy || progressPercent > 0) && <div className="progress-panel">
          <div className="progress-head">
            <span>{intl.formatMessage({
            id: busy ? 'convert.converting' : 'convert.lastConversion'
          })}</span>
            <strong>{Math.round(progressPercent)}%</strong>
          </div>
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPercent)}>
            <div className="progress-fill" style={{
          width: `${progressPercent}%`
        }} />
          </div>
          {progressLabel && <p className="progress-label">{readableLabel}</p>}
          {(busy || lastElapsedMs !== null) && <p className="progress-time">
              {intl.formatMessage({
          id: 'convert.time'
        })} {busy ? formatElapsed(elapsedMs) : formatElapsed(lastElapsedMs ?? 0)}
            </p>}
        </div>}



        <div className="conversion-actions">
        <div className="actions">
          <Button variant="primary" disabled={convertDisabled} data-onboarding-target="run" onClick={onRunConversion}>
            {intl.formatMessage({
                id: 'convert.run'
              })}
          </Button>
          <Button hidden={!busy} disabled={!busy} onClick={onCancelConversion}>
            {intl.formatMessage({
                id: 'convert.cancel'
              })}
          </Button>
          {!sharedBatch && <Button hidden={!busy} disabled={!busy || finishingCurrent} onClick={onFinishCurrentConversion}>
            {intl.formatMessage({
                id: finishingCurrent ? 'convert.finishingCurrent' : 'convert.finishCurrent'
              })}
          </Button>}
          <Button hidden={!hasResults} disabled={busy || !hasResults} onClick={onResetConvertState}>
            {intl.formatMessage({
                id: 'convert.reset'
              })}
          </Button>
        </div>

        {!sourceFile && <span className="conversion-action-note">{t("先选择源文件，再开始制作")}</span>}
        </div>

        </div>
      </div>

        <details className="advanced-options" data-testid="advanced-options">
          <summary data-testid="advanced-options-summary">
            <span className="advanced-options-heading">
              <strong>{intl.formatMessage({
              id: 'convert.advancedOptions'
            })}</strong>
              <small>{intl.formatMessage({
              id: 'convert.advancedOptions.description'
            })}</small>
            </span>
            <span className="advanced-options-status">
              {advancedOverrideCount === 0 ? intl.formatMessage({
            id: 'convert.advancedOptions.defaults'
          }) : intl.formatMessage({
            id: 'convert.advancedOptions.custom'
          }, {
            count: advancedOverrideCount
          })}
            </span>
          </summary>

          <div className="config-groups advanced-options-groups">
        <section className="config-group">
          <h3>{intl.formatMessage({
              id: 'convert.performance'
            })}</h3>
          <div className="form-grid form-grid-performance">
            <label>
              {intl.formatMessage({
                id: 'convert.minGifFps'
              })}
              <input type="number" min={1} value={config.minGifFps} onChange={event => setConfig(prev => ({
                ...prev,
                minGifFps: Number.parseInt(event.target.value, 10) || 1
              }))} />
            </label>

            <label>
              {intl.formatMessage({
                id: 'convert.shadowDarkening'
              })}
              <select value={config.shadowDarkening} onChange={event => setConfig(prev => ({
                ...prev,
                shadowDarkening: event.target.value as ShadowDarkening
              }))}>
                {SHADOW_DARKENING_LEVELS.map(level => <option key={level} value={level}>
                    {intl.formatMessage({
                    id: `convert.shadowDarkening.${level}`
                  })}
                  </option>)}
              </select>
              <small className="field-note">{intl.formatMessage({
                  id: 'convert.shadowDarkening.note'
                })}</small>
            </label>

            {!sharedBatch && <SwitchCard checked={precheckEffective} disabled={optimizationDisabled} label={intl.formatMessage({
              id: 'convert.enablePrecheck'
            })} onChange={checked => setConfig(prev => ({
              ...prev,
              precheckEnabled: checked
            }))} />}

            {!sharedBatch && <div className="raw-mode-card">
              <button type="button" className={optimizationDisabled ? 'raw-mode-btn active' : 'raw-mode-btn'} onClick={() => setConfig(prev => ({
                ...prev,
                disableOptimizations: !prev.disableOptimizations
              }))}>
                {intl.formatMessage({
                  id: optimizationDisabled ? 'convert.enableOptimizations' : 'convert.disableOptimizations'
                })}
              </button>
              <small className="field-note">
                {intl.formatMessage({
                  id: optimizationDisabled ? 'convert.rawModeActive' : 'convert.rawModeInactive'
                })}
              </small>
            </div>}

            {!sharedBatch && <label>
              {intl.formatMessage({
                id: 'convert.workerCount'
              })}
              <input type="number" min={1} max={MAX_SAFE_WASM_WORKERS} value={config.workerCount} onChange={event => {
                const requestedWorkerCount = Number.parseInt(event.target.value, 10) || 1;
                const workerCount = Math.max(1, Math.min(MAX_SAFE_WASM_WORKERS, requestedWorkerCount));
                setConfig(prev => ({
                  ...prev,
                  workerCount
                }));
              }} />
            </label>}

            {!sharedBatch && <div className="form-cluster retry-controls">
              <SwitchCard checked={standardRetriesEffective} disabled={optimizationDisabled} label={intl.formatMessage({
                id: 'convert.standardRetries'
              })} onChange={checked => setConfig(prev => ({
                ...prev,
                standardRetriesEnabled: checked
              }))} />

              <SwitchCard checked={retryFpsEffective} disabled={retryControlsDisabled} label={intl.formatMessage({
                id: 'convert.fpsReduction'
              })} onChange={checked => setConfig(prev => ({
                ...prev,
                retryAllowFpsDrop: checked
              }))} />

              <SwitchCard checked={retryQualityEffective} disabled={retryControlsDisabled} label={intl.formatMessage({
                id: 'convert.qualityReduction'
              })} onChange={checked => setConfig(prev => ({
                ...prev,
                retryAllowQualityDrop: checked
              }))} />

              {optimizationDisabled && <p className="config-note">
                  {intl.formatMessage({
                  id: 'convert.optimizationInactive'
                })}
                </p>}
              {!optimizationDisabled && !config.standardRetriesEnabled && <p className="config-note">
                  {intl.formatMessage({
                  id: 'convert.retriesNeedStandard'
                })}
                </p>}
            </div>}

            <div className="lossy-group">
              <SwitchCard className="lossy-group-toggle" checked={lossyEffective} disabled={optimizationDisabled} label={intl.formatMessage({
                id: 'convert.lossyFallback'
              })} onChange={checked => setConfig(prev => ({
                ...prev,
                lossyOversize: checked
              }))} />
              <small className="field-note lossy-group-note">
                {intl.formatMessage({
                  id: lossyEffective ? 'convert.lossyOn' : 'convert.lossyOff'
                })}
              </small>
              <div className="lossy-group-fields">
                <label>
                  {intl.formatMessage({
                    id: 'convert.lossyLevel'
                  })}
                  <input type="number" min={1} max={3} disabled={optimizationDisabled || !lossyEffective} value={config.lossyLevel} onChange={event => setConfig(prev => ({
                    ...prev,
                    lossyLevel: Number.parseInt(event.target.value, 10) || 1
                  }))} />
                </label>

                <label>
                    {intl.formatMessage({
                    id: 'convert.lossyAttempts'
                  })}
                  <input type="number" min={1} disabled={optimizationDisabled || !lossyEffective} value={config.lossyMaxAttempts} onChange={event => setConfig(prev => ({
                    ...prev,
                    lossyMaxAttempts: Number.parseInt(event.target.value, 10) || 1
                  }))} />
                </label>
              </div>
            </div>
          </div>
        </section>

        <section className="config-group">
          <h3>{intl.formatMessage({
              id: 'convert.outputPatching'
            })}</h3>
          <div className="form-grid">
            <label>
              {intl.formatMessage({
                id: 'convert.eofByte'
              })}
              <input value={config.eofByte.toString(16).toUpperCase()} onChange={event => {
                try {
                  const byte = parseHexByte(event.target.value);
                  setConfig(prev => ({
                    ...prev,
                    eofByte: byte
                  }));
                } catch {
                  // ignore transient invalid text
                }
              }} />
            </label>

            <SwitchCard checked={config.eofPatchEnabled} label={intl.formatMessage({
              id: 'convert.patchOutputEof'
            })} onChange={checked => setConfig(prev => ({
              ...prev,
              eofPatchEnabled: checked
            }))} />

            <SwitchCard checked={config.headerPatchEnabled} label={intl.formatMessage({
              id: 'convert.patchHeader'
            })} onChange={checked => setConfig(prev => ({
              ...prev,
              headerPatchEnabled: checked
            }))} />

            {config.headerPatchEnabled && <>
                <label>
                  {intl.formatMessage({
                  id: 'convert.headerWidth'
                })}
                  <input type="number" min={1} max={65535} value={config.headerWidth} onChange={event => setConfig(prev => ({
                  ...prev,
                  headerWidth: Number.parseInt(event.target.value, 10) || 1
                }))} />
                </label>
                <label>
                  {intl.formatMessage({
                  id: 'convert.headerHeight'
                })}
                  <input type="number" min={1} max={65535} value={config.headerHeight} onChange={event => setConfig(prev => ({
                  ...prev,
                  headerHeight: Number.parseInt(event.target.value, 10) || 1
                }))} />
                </label>
              </>}
          </div>
        </section>
      </div>

      </details>


      {error && <p className="error" role="alert">{desktopChinese ? chineseError(error) : englishRuntimeText(error)}</p>}

      {warnings.length > 0 && <div className="warn-box">
          <h3>{intl.formatMessage({
          id: 'convert.warnings'
        })}</h3>
          <ul>
            {warnings.map(warning => <li key={warning}>{desktopChinese ? /[\u3400-\u9fff]/.test(translateRuntimeText(warning)) ? translateRuntimeText(warning) : '请检查输出是否符合预期；本项提示的详细信息见原始诊断日志。' : englishRuntimeText(warning)}</li>)}
          </ul>
        </div>}


      {artifactViews.length > 0 && <>
          {lastElapsedMs !== null && <p className="result-timing">
              {intl.formatMessage({
          id: 'convert.outputReady'
        }, {
          time: formatElapsed(lastElapsedMs)
        })}
            </p>}
          {(librarySave.status === 'saving' || librarySave.status === 'saved') && <div className="library-saved-callout" role="status">
              <span className="library-saved-icon" aria-hidden="true">
                {librarySave.status === 'saved' ? '✓' : '…'}
              </span>
              <div className="library-saved-text">
                <p>
                  {diskLibrary()?t(librarySave.status==='saved'?'作品已自动保存。':'正在保存作品…'):intl.formatMessage({
              id: librarySave.status === 'saved' ? 'convert.library.saved' : 'convert.library.saving'
            })}{' '}
                  {librarySave.status === 'saved' && onOpenLibrary && <button type="button" className="inline-link" onClick={onOpenLibrary}>
                      {intl.formatMessage({
                id: 'convert.library.open'
              })}
                    </button>}
                </p>
                {librarySave.status === 'saved' && librarySave.evictedCount > 0 && <p className="library-saved-note">
                    {intl.formatMessage({
              id: 'convert.library.evicted'
            }, {
              count: librarySave.evictedCount
            })}
                  </p>}
              </div>
            </div>}
          {fileActionError&&<p role="alert" className="error">{fileActionError}</p>}
          {librarySave.status === 'saved' && librarySave.folder && (
            <p className="saved-work-location" title={librarySave.folder}>{t('已保存到')} · {librarySave.folder}</p>
          )}
          <div className="results-actions-row">
            {diskLibrary()&&librarySave.status==='saved'&&<button type="button" onClick={()=>{if(librarySave.status==='saved')void openSaved(librarySave.id)}}>{t('打开作品文件夹')}</button>}
            {resultPreset === 'guide' && (
              <a className="btn" href={STEAM_GUIDE_UPLOAD_URL} target="_blank" rel="noopener noreferrer">{t('打开指南上传页 ↗')}</a>
            )}
            {resultPreset && onOpenUpload && (resultPreset !== 'guide' || import.meta.env.VITE_DESKTOP === 'true') && (
              <button type="button" onClick={() => onOpenUpload(resultPreset === 'showcase' ? 'featured' : resultPreset)}>{t('查看对应上传方式')}</button>
            )}
            {diskLibrary()?<details className="disk-export-more"><summary>{t('另存或打包')}</summary><button type="button" onClick={onDownloadZip}>{t('打包 ZIP')}</button></details>:<button onClick={onDownloadZip}>
              {intl.formatMessage({
            id: 'convert.downloadZip'
          })}
            </button>}
            {profilePreviewAvailable && <button type="button" title={intl.formatMessage({
          id: 'convert.profilePreview.hint'
        })} onClick={onOpenProfilePreview}>
                {intl.formatMessage({
            id: 'convert.profilePreview.open'
          })}
              </button>}
          </div>
          {librarySave.status === 'failed' && <p className="library-save-status is-failed" role="alert">
              {intl.formatMessage({
          id: 'convert.library.saveFailed'
        }, {
          detail: desktopChinese ? chineseError(librarySave.detail) : englishRuntimeText(librarySave.detail)
        })}
            </p>}
          {profilePreviewError && <p className="profile-preview-error" role="alert">{profilePreviewError}</p>}
          {fpsHeadroom && <div className="fps-headroom">
              <p>
                {intl.formatMessage({
            id: 'convert.fpsHeadroom.message'
          }, {
            largestKb: Math.round(fpsHeadroom.largestKb),
            targetKb: fpsHeadroom.targetKb,
            currentFps: fpsHeadroom.currentFps,
            suggestedFps: fpsHeadroom.suggestedFps
          })}
              </p>
              <Button size="small" onClick={onConvertAtSuggestedFps}>
                {intl.formatMessage({
            id: 'convert.fpsHeadroom.action'
          }, {
            fps: fpsHeadroom.suggestedFps
          })}
              </Button>
            </div>}
          <section className={resultsGridClassName} style={resultsGridStyle}>
            {artifactViews.map((item,index) => <article className="result-card" key={item.artifact.name} style={isCompactStrip ? {
          width: `${item.artifact.width}px`
        } : undefined}>
                {!isCompactStrip && <>
                    <h3>{item.artifact.name}</h3>
                    <p>
                      {item.artifact.width}×{item.artifact.height} | {t({ original: '原始画质', recompressed: '已压缩', lossy: '有损压缩' }[item.artifact.status])}
                    </p>
                  </>}
                {isCompactStrip && <p className="compact-caption">
                    {item.artifact.name} | {item.artifact.width}x{item.artifact.height}
                  </p>}
                <img src={item.url} alt={item.artifact.name} className={item.artifact.transparent ? 'is-transparent' : undefined} loading="lazy" style={isCompactStrip ? {
            width: `${item.artifact.width}px`,
            height: `${item.artifact.height}px`
          } : {
            // Show the GIF at its real output size (e.g. 195x195 for guides)
            // instead of stretching it to the card width.
            width: `${item.artifact.width}px`,
            maxWidth: '100%',
            height: 'auto'
          }} />
                <div className={isCompactStrip ? 'gif-meta compact' : 'gif-meta'}>
                  {item.artifact.finalFps > 0 && <span>{intl.formatMessage({
                id: 'convert.fpsMeta'
              }, {
                fps: item.artifact.finalFps
              })}</span>}
                  <span>
                    {item.artifact.paletteColors ? `${item.artifact.paletteColors} ${t('色')}` : intl.formatMessage({
                id: 'convert.qualityReductionMeta'
              }, {
                percent: getQualityReductionPercent(item.artifact.finalQuality)
              })}
                  </span>
                </div>
                <div className={isCompactStrip ? 'download-row compact' : 'download-row'}>
                  <span className="gif-size">{item.artifact.blob.type==='image/gif'?(item.artifact.blob.size>=1_000_000?`${(item.artifact.blob.size/1_000_000).toFixed(2)} MB`:`${(item.artifact.blob.size/1000).toFixed(1)} KB`):`${item.artifact.sizeKb.toFixed(1)}KB`}</span>
                  <button className={isCompactStrip ? 'compact-download' : ''} onClick={() => {if(diskLibrary()&&librarySave.status==='saved')void openSaved(librarySave.id,index);else onDownloadBlob(item.artifact.name, item.artifact.blob)}}>
                    {diskLibrary()&&librarySave.status==='saved'?t('打开文件'):intl.formatMessage({
                id: isCompactStrip ? 'convert.downloadShort' : 'convert.download'
              })}
                  </button>
                </div>
              </article>)}
          </section>
        </>}

      {import.meta.env.VITE_DESKTOP !== 'true' && <FeedbackPrompt open={feedbackPromptOpen} onDismiss={onDismissFeedbackPrompt} />}
    </section>;
}
