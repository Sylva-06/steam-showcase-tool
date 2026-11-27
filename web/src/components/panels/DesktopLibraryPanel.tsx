import {useEffect,useState,type CSSProperties} from 'react'
import {useDesktopCopy} from '../../i18n/desktopCopy'
import {diskLibrary,loadDiskFile,diskLibraryChanged,type DiskLibraryEntry} from '../../lib/desktopLibrary'
import {migrateDesktopLibrary} from '../../lib/artworkLibrary'
import {createZip} from '../../lib/zip'
import {downloadBlob} from '../../agents/appAgents'
import {formatBytes} from './libraryFormat'

function WorkCard({entry,run}:{entry:DiskLibraryEntry;run:(action:()=>Promise<unknown>)=>Promise<void>}){
 const t=useDesktopCopy(),[thumbs,setThumbs]=useState<string[]>([]),[notes,setNotes]=useState(entry.notes),[packing,setPacking]=useState(false)
 useEffect(()=>setNotes(entry.notes),[entry.notes])
 useEffect(()=>{
  let active=true;const urls:string[]=[]
  void Promise.all(entry.files.map(async(_,index)=>{
   const bytes=await diskLibrary()!.readThumbnail(entry.id,index).catch(()=>null)
   if(!bytes||!active)return ''
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer],{type:'image/png'}));urls.push(url);return url
  })).then(values=>{if(active)setThumbs(values)})
  return()=>{active=false;urls.forEach(url=>URL.revokeObjectURL(url))}
 },[entry.id])
 async function zip(){
  setPacking(true)
  try{
   const files=[]
   for(let i=0;i<entry.files.length;i++){
    files.push({name:entry.files[i].name,blob:await loadDiskFile(entry.id,i)})
   }
   if(entry.musicText){
    const {title,description}=entry.musicText
    files.push(
     {name:'title.txt',blob:new Blob([title],{type:'text/plain;charset=utf-8'})},
     {name:'description.txt',blob:new Blob([description],{type:'text/plain;charset=utf-8'})},
    )
   }
   const result=await createZip(files,(entry.sourceName||'artwork')+'.zip')
   downloadBlob(result.name,result.blob)
  }finally{setPacking(false)}
 }
 const missing=entry.files.some(file=>file.missing)
 const workType=entry.musicText
  ? entry.files[0]?.type==='image/png'?'音乐封面 PNG':'音乐封面 GIF'
  : {workshop:'创意工坊',showcase:'艺术作品',featured:'单幅作品',guide:'指南方图'}[entry.preset]
 const pathParts=entry.folder.split(/[\\/]/).filter(Boolean)
 const locationName=pathParts.at(-1)?.endsWith(`__${entry.id}`) ? pathParts.at(-2) : pathParts.at(-1)
 async function relink(){await diskLibrary()!.relink(entry.id);diskLibraryChanged()}
 async function openFolder(){const failure=await diskLibrary()!.openFolder(entry.id);if(failure)throw Error(failure)}
 async function copy(value:string){await navigator.clipboard.writeText(value)}
 return <article className="subpanel library-card disk-library-card">
  <div className={entry.preset==='workshop'?'library-thumbs is-workshop':'library-thumbs'} style={{'--thumb-columns':entry.preset==='workshop'?Math.max(1,Math.ceil(entry.files.length/entry.workshopRows)):Math.max(1,entry.files.length),'--thumb-rows':entry.preset==='workshop'?entry.workshopRows:1} as CSSProperties}>
   {entry.files.map((file,index)=>thumbs[index]?<img key={file.name} src={thumbs[index]} alt={file.name} loading="lazy"/>:<span className="disk-thumbnail-empty" key={file.name} aria-label={file.name}>▧</span>)}
  </div>
  <div className="library-card-body"><h3>{entry.sourceName||t('未命名作品')}</h3>
   <p className="library-meta">{t(workType)} · {entry.files.length} {t('个媒体文件')} · {formatBytes(entry.files.reduce((sum,file)=>sum+file.size,0))}{missing&&<span className="disk-missing">{t('文件找不到')}</span>}</p>
   <p className="disk-work-caption" title={entry.folder}>{locationName}{entry.createdAt>1&&<> · <time dateTime={new Date(entry.createdAt).toISOString()}>{new Date(entry.createdAt).toLocaleString()}</time></>}</p>
   <div className="results-actions-row">
    <button type="button" onClick={()=>void run(missing?relink:openFolder)}>{t(missing?'重新定位':'打开所在文件夹')}</button>
   </div>
   <details className="library-files"><summary>{t('文件与打包')}</summary><code className="disk-work-path">{entry.folder}</code>
    <ul>{entry.files.map((file,index)=><li key={file.name}><span>{file.name} · {file.width}×{file.height} · {formatBytes(file.size)}{file.missing?' · '+t('文件找不到'):''}</span><button type="button" disabled={file.missing} onClick={()=>void run(async()=>{const failure=await diskLibrary()!.openFile(entry.id,index);if(failure)throw Error(failure)})}>{t('打开文件')}</button></li>)}</ul>
    <div className="results-actions-row">
     <button type="button" disabled={packing||missing} onClick={()=>void run(zip)}>{t('打包 ZIP')}</button>
     {!missing&&<button type="button" onClick={()=>void run(relink)}>{t('重新定位')}</button>}
    </div>
   </details>
   {entry.musicText&&<details><summary>{t('配套文字')}</summary><pre className="disk-music-text">{entry.musicText.title+'\n\n'+entry.musicText.description}</pre><div className="results-actions-row"><button type="button" onClick={()=>void run(()=>copy(entry.musicText!.title))}>{t('复制标题')}</button><button type="button" onClick={()=>void run(()=>copy(entry.musicText!.description))}>{t('复制描述')}</button></div></details>}
   <details className="disk-notes"><summary>{t('备注与管理')}</summary>
    <textarea aria-label={t('作品备注')} rows={2} maxLength={1000} value={notes} onChange={event=>setNotes(event.target.value)} onBlur={()=>{if(notes!==entry.notes)void run(async()=>{await diskLibrary()!.updateNotes(entry.id,notes);diskLibraryChanged()})}}/>
    <button type="button" onClick={()=>{if(confirm(t('只移除这条记录，作品文件会保留。')))void run(async()=>{await diskLibrary()!.remove(entry.id);diskLibraryChanged()})}}>{t('移除记录')}</button>
   </details>
  </div>
 </article>
}

export function DesktopLibraryPanel({onboardingTarget}:{onboardingTarget?:string}){
 const t=useDesktopCopy(),[entries,setEntries]=useState<DiskLibraryEntry[]>([]),[root,setRoot]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[failures,setFailures]=useState<string[]>([])
 const [revision,setRevision]=useState(0)
 useEffect(()=>{
  let active=true
  void(async()=>{try{const pending=await migrateDesktopLibrary();const [records,info]=await Promise.all([diskLibrary()!.list(),diskLibrary()!.info()]);if(active){setEntries(records);setRoot(info.root);setFailures(pending);setError('')}}catch(e){if(active)setError(e instanceof Error?e.message:String(e))}finally{if(active)setLoading(false)}})()
  return()=>{active=false}
 },[revision])
 useEffect(()=>{const refresh=()=>setRevision(r=>r+1),visible=()=>{if(document.visibilityState==='visible')refresh()};window.addEventListener('steam-artwork-library-changed',refresh);document.addEventListener('visibilitychange',visible);return()=>{window.removeEventListener('steam-artwork-library-changed',refresh);document.removeEventListener('visibilitychange',visible)}},[])
 async function run(action:()=>Promise<unknown>){setError('');try{await action()}catch(e){setError(e instanceof Error?e.message:String(e))}}
 return <section className="panel panel-library disk-library" data-onboarding-target={onboardingTarget}>
  <div className="disk-library-location"><p className="disk-default-location" title={root}>{t('默认保存位置')}<strong>{root||t('正在读取…')}</strong></p><div><button type="button" onClick={()=>void run(async()=>{const failure=await diskLibrary()!.openRoot();if(failure)throw Error(failure)})}>{t('打开作品文件夹')}</button><button type="button" onClick={()=>void run(async()=>{const folder=await diskLibrary()!.chooseRoot();if(folder){setRoot(folder);diskLibraryChanged()}})}>{t('更改保存位置')}</button></div></div>
  <div className="library-toolbar"><span className="library-meta">{entries.length} {t('组作品')}</span>{entries.length>0&&<details className="disk-record-management"><summary>{t('管理记录')}</summary><button type="button" onClick={()=>{if(confirm(t('清空记录不会删除作品文件。确定继续？')))void run(async()=>{await diskLibrary()!.clear();diskLibraryChanged()})}}>{t('清空记录')}</button></details>}</div>
  {error&&<p role="alert" className="error">{error}</p>}
  {failures.length>0&&<details className="disk-migration-error"><summary>{t('部分旧作品尚未转换，原记录已保留。')}</summary><pre>{failures.join('\n')}</pre><button type="button" onClick={()=>void run(async()=>{await migrateDesktopLibrary(true);diskLibraryChanged()})}>{t('重试转换旧作品')}</button></details>}
  {loading?<p role="status">{t('正在读取…')}</p>:entries.length===0?<p className="library-empty">{t('制作完成后，作品会自动保存到这里。')}</p>:<div className="library-list">{entries.map(entry=><WorkCard key={entry.id} entry={entry} run={run}/>)}</div>}
 </section>
}
