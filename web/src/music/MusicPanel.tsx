import {diskLibrary} from '../lib/desktopLibrary';
import { SelectionTrack } from '../components/SelectionTrack';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDesktopCopy } from '../i18n/desktopCopy';
import { templates, buildPlayer, validate, type PlayerFields } from './player.js';
import { defaultDisc, paintDisc, sampleCover, validDisc, type DiscSettings } from './disc';
import { SteamText } from './SteamText';
import { defaultPlayer } from './model';
import { downloadBlob } from '../agents/appAgents';
import { buildLibraryEntry, createLibraryId, saveLibraryEntry, type LibraryEntry } from '../lib/artworkLibrary';
import { patchLastByteBytes } from '../lib/patch';
import type { ConversionArtifact } from '../lib/types';
import { STEAM_GUIDE_UPLOAD_URL } from '../lib/steamSnippets';
import { extractCover } from './audioCover.js';
import './music.css';
function durationOf(file:File):Promise<number>{return new Promise((resolve,reject)=>{const audio=new Audio(),url=URL.createObjectURL(file);let done=false;const finish=(value:number)=>{if(done)return;done=true;clearTimeout(timer);audio.pause();audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);if(Number.isFinite(value)&&value>0)resolve(value);else reject(Error('duration'));};const timer=setTimeout(()=>finish(NaN),10000);audio.preload='metadata';audio.onloadedmetadata=()=>finish(audio.duration);audio.onerror=()=>finish(NaN);audio.src=url;});}
function readData(blob:Blob):Promise<string>{return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});}
const COVER_PREVIEW_SIZE = 384;
const COVER_PREVIEW_FRAME_MS = 1000 / 30;

function animateCover(element: HTMLCanvasElement | null, image: CanvasImageSource, width: number, height: number,
                      disc: DiscSettings, paused: boolean, angle: { current: number }) {
 const context = element?.getContext('2d');
 if (!context) return;
 let frame = 0, last = 0, painted = -Infinity;
 const draw = (now: number) => {
  if (last && !paused) angle.current = (angle.current + (now - last) / 1000 * Math.PI * 2 / disc.period * disc.direction) % (Math.PI * 2);
  last = now;
  if (now - painted >= COVER_PREVIEW_FRAME_MS - 1) {
   paintDisc(context, COVER_PREVIEW_SIZE, image, width, height, angle.current, disc);
   painted = now;
  }
  if (!paused && !document.hidden) frame = requestAnimationFrame(draw);
 };
 const restart = () => {
  cancelAnimationFrame(frame);
  last = 0;
  painted = -Infinity;
  if (!document.hidden) frame = requestAnimationFrame(draw);
 };
 restart();
 document.addEventListener('visibilitychange', restart);
 return () => {
  cancelAnimationFrame(frame);
  document.removeEventListener('visibilitychange', restart);
 };
}
function MusicTextPreview({ output, alignment, interactive = true }: {
 output: ReturnType<typeof buildPlayer>;
 alignment: PlayerFields['alignment'];
 interactive?: boolean;
}) {
 if (!output.rows.length) return <SteamText text={output.previewText} interactive={interactive} />;
 const textAlign = alignment === 'left' || alignment === 'right' ? alignment : 'center';
 return <div className="guide-player-preview" style={{ textAlign }}>
  {output.rows.map((row, index) => (
   <div key={index} className={row.width === 24 ? 'guide-lyrics-row' : 'guide-controls-row'}>
    <SteamText text={row.markup || '\u00a0'} interactive={interactive} />
   </div>
  ))}
 </div>;
}

export function MusicPanel({active,onOpenLibrary,onOpenUpload}:{active:boolean;onOpenLibrary:()=>void;onOpenUpload?:()=>void}){
 const t=useDesktopCopy();
 const [storedFields,setFields]=useState<PlayerFields>(defaultPlayer);
 const [editedText,setEditedText]=useState({lyrics:false,customContent:false});
 const fields={
  ...storedFields,
  lyrics:editedText.lyrics?storedFields.lyrics:t(defaultPlayer.lyrics),
  customContent:editedText.customContent?storedFields.customContent:t(defaultPlayer.customContent),
 };
 const listenLabel=t('点我听歌');
 const [disc,setDisc]=useState(defaultDisc),[bitmap,setBitmap]=useState<ImageBitmap|null>(null),[source,setSource]=useState<Blob|null>(null),[sourceName,setSourceName]=useState('music-cover');
 const [paused,setPaused]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),[dialogOpen,setDialogOpen]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [saved,setSaved]=useState<{id:string;folder?:string}|null>(null);
 const [saving,setSaving]=useState(false);
 const [copyFeedback,setCopyFeedback]=useState('');
 const [result,setResult]=useState<{artifact:ConversionArtifact;fields:PlayerFields;disc:DiscSettings;text:{title:string;description:string}|null}|null>(null),[resultUrl,setResultUrl]=useState(''),[pending,setPending]=useState<LibraryEntry|null>(null);
 const previewAngle=useRef(0);
 const canvas=useRef<HTMLCanvasElement>(null),dialog=useRef<HTMLDialogElement>(null),worker=useRef<Worker|null>(null),revision=useRef(0),readRevision=useRef(0),lastTemplate=useRef('taiji');
 const sample=useMemo(()=>sampleCover(),[]),profile=fields.destination==='profile',custom=fields.template==='custom',output=buildPlayer(fields,listenLabel),errors=validate(fields);
 function update<K extends keyof PlayerFields>(key:K,value:PlayerFields[K]){
  if(key==='lyrics'||key==='customContent')setEditedText(edited=>({...edited,[key]:true}));
  setFields(f=>({...f,[key]:value}));
 }
 function option<K extends keyof DiscSettings>(key:K,value:DiscSettings[K]){setDisc(o=>({...o,[key]:value}));}
 useEffect(()=>()=>{revision.current++;readRevision.current++;worker.current?.terminate();},[]);
 useEffect(()=>()=>bitmap?.close(),[bitmap]);
 useEffect(()=>()=>{if(resultUrl)URL.revokeObjectURL(resultUrl);},[resultUrl]);
 useEffect(()=>{if(dialogOpen)dialog.current?.showModal();else dialog.current?.close();},[dialogOpen]);
 useEffect(()=>{
  if (active && !profile) {
   const image=bitmap??sample;
   return animateCover(canvas.current,image,image.width,image.height,disc,paused,previewAngle);
  }
 },[active,bitmap,sample,disc,paused,profile]);
 async function copy(value:string){
  try{await navigator.clipboard.writeText(value);setCopyFeedback(t('已复制'));}
  catch{setCopyFeedback(t('复制失败，请手动选择文字复制。'));}
 }
 async function decode(blob:Blob){if(blob.size>12*1024*1024)throw Error(t('封面图片不能超过 12 MB。'));const next=await createImageBitmap(blob);if(next.width>8192||next.height>8192||next.width*next.height>32_000_000){next.close();throw Error(t('封面尺寸过大，请缩小后重试。'));}return next;}
 async function load(file:File){const id=++readRevision.current;setError('');setStatus(t('正在读取素材…'));try{let image:Blob=file,metadata:{title:string;artist:string}|null=null,duration=NaN;
  if(/\.(mp3|flac|m4a)$/i.test(file.name)){if(file.size>100*1024*1024)throw Error(t('音乐文件不能超过 100 MB。'));const cover=await extractCover(file).catch(()=>{throw Error(t('未能读取音乐封面，请改用封面图片。'));});image=cover.blob;metadata=cover;duration=await durationOf(file).catch(()=>NaN);}
  else if(!['image/png','image/jpeg','image/webp','image/bmp'].includes(file.type))throw Error(t('请选择 PNG、JPG、WebP、BMP 或 MP3、FLAC、M4A。'));
  const next=await decode(image);if(id!==readRevision.current){next.close();return;}setBitmap(next);setSource(image);setSourceName(file.name.replace(/\.[^.]+$/,''));setDisc(o=>({...o,zoom:1,cropX:.5,cropY:.5}));if(metadata)setFields(f=>({...f,song:(metadata.title||file.name.replace(/\.[^.]+$/,'')).slice(0,100),artist:metadata.artist.slice(0,100),...(Number.isFinite(duration)?{duration:`${Math.floor(duration/60)}:${String(Math.floor(duration%60)).padStart(2,'0')}`,position:'0:00'}:{})}));setStatus(t('素材已载入。'));
 }catch(e){if(id===readRevision.current){setError(e instanceof Error?e.message:String(e));setStatus('');}}}
 function cancel(){revision.current++;worker.current?.terminate();worker.current=null;setBusy(false);setStatus(t('已取消'));}
 async function keep(entry:LibraryEntry){
  setSaving(true);
  setStatus(t('正在保存作品…'));
  try{
   const { folder } = await saveLibraryEntry(entry);
   setSaved({id:entry.id,folder});
   setPending(null);
   setStatus(t(diskLibrary()?'作品已自动保存。':'已保存到素材库。'));
  }catch{
   setPending(entry);
   setStatus(t('作品已生成，保存失败。请另存文件或重试。'));
  }finally{setSaving(false);}
 }
 function showResult(artifact:ConversionArtifact, preview:Blob, snapshot:PlayerFields, settings:DiscSettings){
  setSaved(null);
  setPending(null);
  setCopyFeedback('');
  setResultUrl(URL.createObjectURL(preview));
  const text=validate(snapshot).length?null:buildPlayer(snapshot,listenLabel);
  const musicText=text?{title:text.title,description:text.description}:null;
  setResult({artifact,fields:snapshot,disc:settings,text:musicText});
  const name=artifact.blob.type==='image/png'?`${sourceName}-PNG`:sourceName;
  const entry=buildLibraryEntry(createLibraryId(),{preset:'guide',workshopParts:1,workshopRows:1},[artifact],name,true);
  if(musicText)entry.musicText=musicText;
  void keep(entry);
 }
 async function generate(){
  if(errors.length||!validDisc(disc)||busy||saving)return;
  const id=++revision.current;
  setBusy(true);setProgress(0);setError('');setStatus(t('正在生成旋转 GIF…'));
  const snapshot={...fields},settings={...disc};
  try{
   const cloned=await createImageBitmap(bitmap??sample);
   if(id!==revision.current){cloned.close();return;}
   const w=new Worker(new URL('./music.worker.ts',import.meta.url),{type:'module'});
   worker.current=w;
   const fail=(message:string)=>{
    if(id!==revision.current)return;
    w.terminate();worker.current=null;setBusy(false);setError(message);setStatus('');
   };
   w.onerror=()=>fail(t('GIF 编码失败，请重新生成。'));
   w.onmessage=(event:MessageEvent)=>{
    if(id!==revision.current)return;
    const data=event.data;
    if(data.type==='progress'){setProgress(data.value);return;}
    if(data.type==='error'){
     fail(t(data.message==='GIF exceeds 2 MB'?'GIF 超过 2 MB，请缩小尺寸后重试。':'GIF 编码失败，请重新生成。'));
     return;
    }
    if(data.type!=='done')return;
    w.terminate();worker.current=null;setBusy(false);setProgress(100);
    const bytes=new Uint8Array(data.bytes);
    const raw=new Blob([bytes.buffer],{type:'image/gif'});
    const patched=patchLastByteBytes(bytes,0x21).bytes;
    const name=(sourceName.split('').map(c=>c.charCodeAt(0)<32||'<>:"/\\|?*'.includes(c)?'_':c).join('')||'music-cover')+'_music.gif';
    const artifact:ConversionArtifact={
     name,blob:new Blob([patched.buffer as ArrayBuffer],{type:'image/gif'}),previewBlob:raw,
     sizeKb:patched.length/1024,width:settings.size,height:settings.size,
     status:data.fps===20?'original':'recompressed',finalFps:data.fps,finalQuality:data.quality,transparent:settings.transparent
    };
    showResult(artifact,raw,snapshot,settings);
   };
   w.postMessage({bitmap:cloned,settings},[cloned]);
  }catch(e){
   if(id===revision.current){
    worker.current?.terminate();worker.current=null;setBusy(false);setStatus('');
    setError(e instanceof Error?e.message:t('GIF 编码失败，请重新生成。'));
   }
  }
 }
 function png(){
  if(busy||saving)return;
  setError('');
  const image=bitmap??sample, outputCanvas=document.createElement('canvas'), settings={...disc}, snapshot={...fields};
  outputCanvas.width=outputCanvas.height=settings.size;
  paintDisc(outputCanvas.getContext('2d')!,settings.size,image,image.width,image.height,0,settings);
  setSaving(true);
  outputCanvas.toBlob(blob=>{
   if(!blob){setSaving(false);setError(t('保存失败，请重试。'));return;}
   if(!diskLibrary()){setSaving(false);downloadBlob('music-cover.png',blob);return;}
   showResult({
    name:'music-cover.png',blob,sizeKb:blob.size/1024,width:settings.size,height:settings.size,
    status:'original',finalFps:0,finalQuality:100
   },blob,snapshot,settings);
  },'image/png');
 }
 async function zip(){
  if(!result)return;
  try{
   const {default:JSZip}=await import('jszip'),archive=new JSZip();
   archive.file(result.artifact.name,result.artifact.blob);
   if(result.text){
    archive.file('title.txt',result.text.title);
    archive.file('description.txt',result.text.description);
   }
   archive.file('settings.json',JSON.stringify({fields:result.fields,disc:result.disc},null,2));
   downloadBlob('music-showcase.zip',await archive.generateAsync({type:'blob'}));
  }catch{setError(t('保存失败，请重试。'));}
 }
 async function saveDraft(){try{downloadBlob('music-showcase-draft.json',new Blob([JSON.stringify({format:'steam-music-draft',version:1,fields,disc,cover:source?await readData(source):null,sourceName},null,2)],{type:'application/json'}));}catch{setError(t('保存失败，请重试。'));}}
 async function openDraft(file:File){const id=++readRevision.current;try{if(file.size>18*1024*1024)throw Error();const d=JSON.parse(await file.text());if(d.format!=='steam-music-draft'||d.version!==1||!d.fields||!validDisc(d.disc))throw Error();const f=d.fields;for(const key of Object.keys(defaultPlayer)){if(key==='barLength'){if(!Number.isInteger(f[key])||f[key]<12||f[key]>32)throw Error();}else if(typeof f[key]!=='string')throw Error();}if(!templates.some(x=>x.id===f.template)||!['guide','profile'].includes(f.destination)||!['normal','italic','bold','script'].includes(f.font)||!['center','left','right'].includes(f.alignment)||!['pause','play'].includes(f.playing)||f.song.length>100||f.artist.length>100||f.lyrics.length>160||f.customContent.length>4000||f.url.length>2048||validate(f).length)throw Error();let blob:Blob|null=null,next:ImageBitmap|null=null;if(d.cover!==null){if(typeof d.cover!=='string'||!/^data:image\/(png|jpeg|webp|bmp|gif);base64,/.test(d.cover))throw Error();blob=await(await fetch(d.cover)).blob();next=await decode(blob);}if(id!==readRevision.current){next?.close();return;}setFields({...f,destination:'guide',song:f.song||defaultPlayer.song});setEditedText({lyrics:true,customContent:true});setDisc(d.disc);setBitmap(next);setSource(blob);setSourceName(typeof d.sourceName==='string'?d.sourceName.slice(0,200):'music-cover');setStatus(t('草稿已恢复。'));setError('');}catch{if(id===readRevision.current)setError(t('草稿文件无效，当前内容未改变。'));}}
 function choose(id:string){if(id!=='custom')lastTemplate.current=id;update('template',id);setDialogOpen(false);}
 const resultText=result?.text;
 const guideLink=<a className="btn" href={STEAM_GUIDE_UPLOAD_URL} target="_blank" rel="noopener noreferrer">{t('打开指南上传页 ↗')}</a>;
 const liveCopy=<div className="music-copy">
  {!profile&&<button type="button" disabled={errors.length>0} onClick={()=>void copy(output.title)}>{t('复制标题')}</button>}
  <button type="button" disabled={errors.length>0} onClick={()=>void copy(output.description)}>{t(profile?'复制签名':'复制描述')}</button>
  <button type="button" disabled={errors.length>0} onClick={()=>downloadBlob('music-text.txt',new Blob([profile?output.description:`${output.title}\n\n${output.description}`],{type:'text/plain;charset=utf-8'}))}>{t('保存文字')}</button>
 </div>;
 return <section className={`panel music-panel music-workspace${profile?' is-profile':''}`}>
 {!profile&&<div className="music-cover">
  <label className="preview-cover-picker"><span>{t('选择图片或音乐')}</span><input type="file" aria-label={t('选择封面或音乐文件')} accept="image/png,image/jpeg,image/webp,image/bmp,.mp3,.flac,.m4a" disabled={busy||saving} onChange={e=>{const file=e.target.files?.[0];if(file)void load(file);e.target.value='';}}/></label>
  <span className="preview-cover-name" title={sourceName}>{source?sourceName:t('示例封面')}</span>
  {source&&<button type="button" disabled={busy||saving} onClick={()=>{readRevision.current++;setBitmap(null);setSource(null);setSourceName('music-cover');}}>{t('恢复示例')}</button>}
 </div>}
 <div className="music-preview">
  <div className="music-preview-header"><h2>{t('展柜预览')}</h2>{!profile&&<button type="button" onClick={()=>setPaused(!paused)}>{t(paused?'播放旋转':'暂停旋转')}</button>}</div>
  <div className="music-live-card">
   {!profile&&<canvas ref={canvas} width={COVER_PREVIEW_SIZE} height={COVER_PREVIEW_SIZE} aria-label={t('旋转封面')}/>}
   <div className="music-preview-text">
    {!profile&&<h3>{output.title}</h3>}
    <div className="music-live-description" style={{textAlign:custom||profile?'left':fields.alignment as 'left'|'center'|'right'}}>
     <MusicTextPreview output={output} alignment={fields.alignment} />
    </div>
   </div>
  </div>
 </div>
 <div className="preview-music-controls"><fieldset className="music-editor" disabled={busy||saving}>
 {!profile&&<label>{t('唱片样式')}<select value={disc.style} onChange={e=>option('style',e.target.value as DiscSettings['style'])}>{['vinyl','cd','plain'].map((id,i)=><option key={id} value={id}>{t(['黑胶','CD','圆形封面'][i])}</option>)}</select></label>}
 <div className="music-mode"><button type="button" aria-pressed={!custom} onClick={()=>choose(lastTemplate.current)}>{t('播放器模板')}</button><button type="button" aria-pressed={custom} onClick={()=>choose('custom')}>{t('自由内容')}</button><SelectionTrack value={custom}/></div>
 {!custom&&<button className="music-template-trigger" type="button" onClick={()=>setDialogOpen(true)}>{t('文字样式')} · {t(templates.find(x=>x.id===fields.template)!.name)}</button>}
 {!(profile&&custom)&&<label>{t(custom?'标题':'歌名')}<input value={fields.song} maxLength={100} onChange={e=>update('song',e.target.value)}/></label>}{!custom&&<label>{t('歌手')}<input value={fields.artist} maxLength={100} onChange={e=>update('artist',e.target.value)}/></label>}
 <label className="music-span2">{t(custom?'描述内容':'歌词 / 个性签名')}<textarea rows={custom?6:2} maxLength={custom?4000:160} value={custom?fields.customContent:fields.lyrics} onChange={e=>update(custom?'customContent':'lyrics',e.target.value)}/></label>
 {!custom&&<details><summary>{t('文字细节')}</summary><div className="music-options">{(['position','duration'] as const).map((key,i)=><label key={key}>{t(i?'总时长':'当前时间')}<input value={fields[key]} onChange={e=>update(key,e.target.value)}/></label>)}<label>{t('标题字体')}<select value={fields.font} onChange={e=>update('font',e.target.value)}>{['normal','italic','bold','script'].map((id,i)=><option key={id} value={id}>{t(['原始文字','斜体英文','粗体英文','花体英文'][i])}</option>)}</select></label><label>{t('对齐')}<select value={fields.alignment} onChange={e=>update('alignment',e.target.value)}>{['left','center','right'].map((id,i)=><option key={id} value={id}>{t(['靠左','居中','靠右'][i])}</option>)}</select></label><label className="music-span2">{t('听歌链接')}<input type="url" value={fields.url} onChange={e=>update('url',e.target.value)}/></label><label>{t('进度条长度')}<input type="range" min="12" max="32" value={fields.barLength} onChange={e=>update('barLength',Number(e.target.value))}/></label><label>{t('播放符号')}<select value={fields.playing} onChange={e=>update('playing',e.target.value)}><option value="pause">▐▐</option><option value="play">▶</option></select></label></div></details>}
 {!profile&&<details><summary>{t('旋转与裁剪')}</summary><div className="music-options"><label>{t('每圈时间')}<select value={disc.period} onChange={e=>option('period',Number(e.target.value))}>{[3,5,8].map(n=><option key={n} value={n}>{n} s</option>)}</select></label><label>{t('旋转方向')}<select value={disc.direction} onChange={e=>option('direction',Number(e.target.value))}><option value="1">{t('顺时针')}</option><option value="-1">{t('逆时针')}</option></select></label>{(['zoom','rim','cropX','cropY'] as const).map((key,i)=><label key={key}>{t(['封面放大','唱片外圈','水平位置','垂直位置'][i])}<input type="range" min={key==='zoom'?1:key==='rim'?10:0} max={key==='zoom'?2.5:key==='rim'?65:1} step={key==='rim'?1:.01} disabled={key==='rim'&&disc.style!=='vinyl'} value={disc[key]} onChange={e=>option(key,Number(e.target.value))}/></label>)}<label>{t('输出尺寸')}<select value={disc.size} onChange={e=>option('size',Number(e.target.value))}>{[195,256,320].map(n=><option key={n} value={n}>{n} × {n}</option>)}</select></label><label><input type="checkbox" checked={disc.transparent} onChange={e=>option('transparent',e.target.checked)}/>{t('圆外透明')}</label><label><input type="checkbox" checked={disc.hole} disabled={disc.style==='plain'} onChange={e=>option('hole',e.target.checked)}/>{t('中心孔')}</label></div></details>}
 </fieldset>
 <p className="music-error" role="alert">{error||errors.map(t).join(' ')}</p>
 <div className="music-actions">
  {!profile&&(busy?<button type="button" onClick={cancel}>{t('取消生成')}</button>:<>
   <button type="button" disabled={saving} onClick={png}>{t(diskLibrary()?'生成封面 PNG':'保存封面 PNG')}</button>
   <button className="btn btn-primary" type="button" disabled={saving||errors.length>0} onClick={()=>void generate()}>{t('生成旋转 GIF')}</button>
  </>)}
 </div>
 <p className="music-status" role="status">{status}{busy?` ${progress}%`:''}</p>
 </div>
 {result&&<section className="music-result" aria-label={t('生成结果')}>
  {resultUrl&&<img src={resultUrl} alt={t('生成的封面')}/>}
  <div className="music-result-body">
   <h3>{result.artifact.blob.type==='image/png'?'PNG':'GIF'} · {result.artifact.width} × {result.artifact.height} · {(result.artifact.sizeKb/1024).toFixed(2)} MB{result.artifact.finalFps>0?` · ${result.artifact.finalFps} FPS`:''}</h3>
   {saved?.folder&&<p className="saved-work-location" title={saved.folder}>{t('已保存到')} · {saved.folder}</p>}
   <div className="music-actions">
    {saved&&diskLibrary()&&<button className="btn-primary" type="button" onClick={()=>{void diskLibrary()!.openFolder(saved.id).then(failure=>{if(failure)setError(failure)}).catch(e=>setError(String(e)))}}>{t('打开作品文件夹')}</button>}
    {resultText&&<><button type="button" onClick={()=>void copy(resultText.title)}>{t('复制标题')}</button><button type="button" onClick={()=>void copy(resultText.description)}>{t('复制描述')}</button></>}
    {guideLink}
    {onOpenUpload&&<button type="button" onClick={onOpenUpload}>{t('查看上传说明')}</button>}
    {pending&&<button type="button" disabled={saving} onClick={()=>void keep(pending)}>{t('重试保存素材库')}</button>}
    <details className="music-export-more"><summary>{t('另存或打包')}</summary>
     <button type="button" onClick={()=>downloadBlob(result.artifact.name,result.artifact.blob)}>{t('另存文件')}</button>
     <button type="button" onClick={()=>void zip()}>{t('保存完整 ZIP')}</button>
     <button type="button" onClick={onOpenLibrary}>{t('打开素材库')}</button>
    </details>
   </div>
   <p className="music-copy-feedback" role="status">{copyFeedback}</p>
  </div>
 </section>}
 <div className="music-tools">
  {!result&&liveCopy}
  {!result&&<p className="music-copy-feedback" role="status">{copyFeedback}</p>}
  <details className="music-raw"><summary>{t('查看复制内容与草稿')}</summary>
   {result&&liveCopy}
   <pre>{profile?output.description:output.title+'\n\n'+output.description}</pre>
   <div className="music-draft-actions"><button type="button" disabled={busy||saving||errors.length>0} onClick={()=>void saveDraft()}>{t('保存草稿')}</button><label className="localized-file-picker"><span className="localized-file-button">{t('打开草稿')}</span><input aria-label={t('打开草稿')} type="file" accept=".json,application/json" disabled={busy||saving} onChange={e=>{const file=e.target.files?.[0];if(file)void openDraft(file);e.target.value='';}}/></label></div>
  </details>
  {!profile&&<details className="music-upload-help"><summary>{t('如何上传')}</summary>
   <p>{t('在 Steam 指南基本信息页上传封面，再粘贴指南标题和描述。')}</p>
   {guideLink}
   <a className="btn" href="https://www.xiaoheihe.cn/app/bbs/link/d4a3710fc06c" target="_blank" rel="noopener noreferrer">{t('打开排版教程 ↗')}</a>
  </details>}
 </div>
 <dialog ref={dialog} className="music-dialog" onClose={()=>setDialogOpen(false)}><div className="music-dialog-head"><h2>{t('选择文字样式')}</h2><button type="button" onClick={()=>setDialogOpen(false)} aria-label={t('关闭')}>×</button></div>{dialogOpen && <div className="music-template-grid">
   {templates.map(item => <button key={item.id} type="button" disabled={busy||saving}
     aria-label={t(item.name)} aria-pressed={fields.template===item.id} onClick={()=>choose(item.id)}>
    <strong>{t(item.name)}</strong>
    <MusicTextPreview output={buildPlayer({...fields,template:item.id},listenLabel)} alignment={fields.alignment} interactive={false} />
   </button>)}
  </div>}</dialog>
 </section>;
}
