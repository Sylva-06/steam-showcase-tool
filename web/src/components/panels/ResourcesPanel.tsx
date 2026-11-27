import { SelectionTrack } from '../SelectionTrack'
import { useState } from 'react'
import { CommentRules } from './CommentRules'
import { useDesktopCopy } from '../../i18n/desktopCopy'
import { categories, resources } from '../../music/resources.js'
import { templates, buildPlayer } from '../../music/player.js'
import { defaultPlayer } from '../../music/model'
import '../../music/music.css'

export function ResourcesPanel() {
 const t=useDesktopCopy(),[active,setActive]=useState('rules'),[status,setStatus]=useState('')
 const category=categories.find(c=>c.children.some(([id])=>id===active))!
 async function copy(text:string){try{await navigator.clipboard.writeText(text);setStatus(t('已复制'))}catch{setStatus(t('复制失败，请手动选择文字复制。'))}}
 function sourceType(url:string){const u=new URL(url);return u.hostname==='steamcommunity.com'?(u.pathname.startsWith('/sharedfiles/filedetails')?'Steam 指南':'Steam 格式帮助'):u.hostname==='store.steampowered.com'?'Steam 商店':'资源网站'}
 function sites(id:string){return <div className="resource-links">{(id==='messages'?[...resources.messages.sites,...resources.pictures.sites,['Steam表情收藏家','表情拼图与对应表情。','https://steamcommunity.com/sharedfiles/filedetails/?id=3267587098']]:resources[id]?.sites??[]).filter((item,index,all)=>all.findIndex(other=>other[2]===item[2])===index).map(([name,description,url])=><article className="resource-link" key={url}>
  <div><h3>{t(name.replace(/ · Steam 指南$/,''))}<span className="resource-source-type">{t(sourceType(url))}</span></h3><p>{t(description)}</p></div><div className="resource-actions"><button type="button" onClick={()=>void copy(url)}>{t('复制链接')}</button><a className="btn" href={url} target="_blank" rel="noopener noreferrer">{t('打开 ↗')}</a></div>
 </article>)}</div>}
 const title=active==='player'?'音乐播放器文字':active==='profile'?'个人资料排版':active==='rules'?'格式规则':active==='messages'?'留言样式':active==='pictures'?'Steam 表情拼图':resources[active]?.title??active
 return <section className="panel panel-resources"><div className="resource-browser">
  <nav className="content-menu" aria-label={t('资源分类')}>{categories.map(c=><div key={c.id}>
   <button className="resource-major" type="button" aria-expanded={c.id==='comments'?undefined:c===category} aria-current={c.id==='comments'&&active==='messages'?'page':undefined} onClick={()=>{setActive(c.children[0][0]);setStatus('')}}>{t(c.name)}{c.id!=='comments'&&<span aria-hidden="true">{c===category?'−':'＋'}</span>}</button>
   {c===category&&c.id!=='comments'&&<div className="resource-submenu">{c.children.map(([id,name])=><button type="button" key={id} aria-current={active===id?'page':undefined} onClick={()=>{setActive(id);setStatus('')}}>{t(name)}</button>)}</div>}
  </div>)}<SelectionTrack value={active} selector='button[aria-current="page"]'/></nav>
  <div className="resource-content">{active==='rules'?<CommentRules/>:<><h2>{t(title)}</h2>
   {active==='player'?<><div className="player-gallery">{templates.filter(x=>x.id!=='custom').map(item=><article key={item.id}>
    <h3>{t(item.name)}</h3><pre>{buildPlayer({...defaultPlayer,lyrics:t(defaultPlayer.lyrics),template:item.id},t('点我听歌')).preview}</pre><div><button type="button" onClick={()=>void copy(buildPlayer({...defaultPlayer,lyrics:t(defaultPlayer.lyrics),template:item.id,destination:'profile'},t('点我听歌')).description)}>{t('复制格式')}</button></div>
   </article>)}</div></>:<>
    {sites(active)}
   </>}
  </>}<span className="resource-status" role="status">{status}</span></div>
 </div></section>
}
