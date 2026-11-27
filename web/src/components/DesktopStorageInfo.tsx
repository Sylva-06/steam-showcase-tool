import { useDesktopCopy } from "../i18n/desktopCopy";
import { useEffect, useState } from 'react';
import type { DesktopStorageInfo as StorageInfo } from '../lib/desktop';
export function DesktopStorageInfo() {
  const t = useDesktopCopy();
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    window.artworkDesktop?.getStorageInfo().then(value => {
      if (active) setInfo(value);
      return value;
    }).catch(() => {
      if (active) setError('暂时无法显示保存位置。');
    });
    return () => {
      active = false;
    };
  }, []);
  async function open(kind: 'data' | 'exports' | 'legacy') {
    try {
      const failure = await window.artworkDesktop?.openFolder(kind);
      setError(failure ? '无法打开文件夹，请复制路径后手动打开。' : '');
    } catch {
      setError('无法打开文件夹，请复制路径后手动打开。');
    }
  }
  return <aside className="desktop-storage" aria-label={t("本机存储位置")}>
      <h3>{t("保存位置")}</h3>
      <div className="desktop-storage-row">
        <div><strong>{t("素材库")}</strong><code>{info?.dataDirectory ?? t('正在读取…')}</code></div>
        <button type="button" aria-label={t("打开素材库文件夹")} disabled={!info} onClick={() => void open('data')}>{t("打开文件夹")}</button>
      </div>
      <div className="desktop-storage-row">
        <div><strong>{info?.hasExported ? '上次保存位置' : '默认保存位置'}</strong><code>{info?.exportDirectory ?? t('正在读取…')}</code></div>
        <button type="button" aria-label={t("打开文件保存位置")} disabled={!info} onClick={() => void open('exports')}>{t("打开文件夹")}</button>
      </div>
      <p className="desktop-storage-note">{t("保存作品时，可以选择其他文件夹。")}</p>
      {info?.legacyDataDirectory && <button type="button" className="inline-link" onClick={() => void open('legacy')}>{t("打开旧版素材库文件夹")}</button>}
      {error && <p role="alert">{t(error)}</p>}
    </aside>;
}
