import { useEffect, useState, type ReactNode } from 'react';
import { SelectionTrack } from '../SelectionTrack';
import { ConvertPanel } from './ConvertPanel';
import { MusicPanel } from '../../music/MusicPanel';
import { useDesktopCopy } from '../../i18n/desktopCopy';
import type { UploadDestination } from './SteamHelpersPanel';
import '../../music/music.css';

export type CreationMode = 'cut' | 'music' | 'upload';

interface CreationPanelProps {
  active: boolean;
  mode: CreationMode;
  onChangeMode: (mode: CreationMode) => void;
  onOpenLibrary: () => void;
  onOpenUpload: (type: UploadDestination) => void;
  sampleAvailable: boolean;
  uploadPanel?: ReactNode;
}

export function CreationPanel({ active, mode, onChangeMode, onOpenLibrary, onOpenUpload, sampleAvailable, uploadPanel }: CreationPanelProps) {
  const t = useDesktopCopy();
  const [preparedMusic, setPreparedMusic] = useState(false);
  const desktopWorkspace = Boolean(uploadPanel);

  useEffect(() => {
    if (!active || !desktopWorkspace || preparedMusic) return;
    const handle = window.requestIdleCallback(() => setPreparedMusic(true), { timeout: 1000 });
    return () => window.cancelIdleCallback(handle);
  }, [active, desktopWorkspace, preparedMusic]);

  return <div className={uploadPanel ? "studio-creation-frame" : undefined}>
    <div className={uploadPanel ? "studio-workspace-heading" : undefined}>
      {uploadPanel && <h1 className="visually-hidden">{t('制作')}</h1>}
      <div className="music-mode creation-tabs" role="group" aria-label={t('制作模式')}>
        <button type="button" aria-pressed={mode === 'cut'} onClick={() => onChangeMode('cut')}>{t('展柜切图')}</button>
        <button type="button" aria-pressed={mode === 'music'} onClick={() => { setPreparedMusic(true); onChangeMode('music'); }}>{t('音乐与文字')}</button>
        {uploadPanel && <button type="button" aria-pressed={mode === 'upload'} data-onboarding-target="nav-steam" onClick={() => onChangeMode('upload')}>{t('脚本与上传')}</button>}
        <SelectionTrack value={mode} kind={uploadPanel ? "underline" : "pill"} underlineWidth={32} />
      </div>
    </div>
    <div className="persistent-workspace" hidden={mode !== 'cut'}>
      <ConvertPanel active={active && mode === 'cut'} onboardingTarget="convert" onOpenLibrary={onOpenLibrary} onOpenUpload={onOpenUpload} sampleAvailable={sampleAvailable} />
    </div>
    {preparedMusic && <div className="persistent-workspace" hidden={mode !== 'music'}>
      <MusicPanel active={active && mode === 'music'} onOpenLibrary={onOpenLibrary} onOpenUpload={uploadPanel ? () => onOpenUpload('guide') : undefined} />
    </div>}
    {uploadPanel && <div className="persistent-workspace" hidden={mode !== 'upload'}>
      {uploadPanel}
    </div>}
  </div>;
}
