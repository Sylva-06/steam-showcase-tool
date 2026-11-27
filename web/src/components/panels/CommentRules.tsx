import { useState } from 'react';
import { useDesktopCopy } from '../../i18n/desktopCopy';
import { SteamText } from '../../music/SteamText';
export function CommentRules(){
 const t=useDesktopCopy(),[copied,setCopied]=useState('');
 const source=`[h1]${t('周末游戏小记')}[/h1]\n[h2]${t('本周计划')}[/h2]\n[h3]${t('一起开黑')}[/h3]\n[b]${t('欢迎来玩')}[/b]　[u]${t('记得留言')}[/u]\n[i]${t('慢慢收集喜欢的事物')}[/i]\n[strike]${t('熬夜通关')}[/strike]\n[spoiler]${t('隐藏的小惊喜')}[/spoiler]\n[noparse]${t('标签原样显示')}：[b]${t('文字')}[/b][/noparse]\n[hr][/hr]\n[url=https://store.steampowered.com]${t('打开 Steam 商店')}[/url]`;
 async function copy(){try{await navigator.clipboard.writeText(source);setCopied(t('已复制'));}catch{setCopied(t('复制失败，请手动选择文字复制。'));}}
 return <article className="format-example">
  <h2>{t('格式规则')}</h2>
  <div className="format-comparison">
   <section>
    <div className="format-example-head">
     <h3>{t('原文本')}</h3>
     <button type="button" onClick={()=>void copy()}>{t('复制原文本')}</button>
    </div>
    <pre className="format-source">{source}</pre>
   </section>
   <section>
    <div className="format-example-head"><h3>{t('对应显示效果')}</h3></div>
    <div className="format-rendered"><SteamText text={source}/></div>
   </section>
  </div>
  <span role="status">{copied}</span>
  <div className="preview-rule-help">
   <a href="https://steamcommunity.com/comment/Profile/formattinghelp" target="_blank" rel="noopener noreferrer">{t('打开 Steam 格式帮助 ↗')}</a>
  </div>
 </article>;
}
