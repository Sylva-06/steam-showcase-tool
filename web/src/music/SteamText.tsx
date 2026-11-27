import { useState, type ReactNode } from 'react';
import { useDesktopCopy } from '../i18n/desktopCopy';
import { parseSteamText, type SteamNode } from './steamFormat';
function Spoiler({children}:{children:ReactNode}) { const [show,setShow]=useState(false); const t=useDesktopCopy(); return <button type="button" className={`steam-spoiler${show?' revealed':''}`} aria-label={t('显示或隐藏文本')} aria-pressed={show} onClick={()=>setShow(!show)}>{children}</button>; }
export function SteamText({text,interactive=true}:{text:string;interactive?:boolean}) {
  function render(nodes:SteamNode[]):ReactNode {return nodes.map((node,i)=>{
    const children=render(node.children);
    switch(node.tag){
      case 'text':return <span key={i}>{node.text}</span>;
      case 'b':return <strong key={i}>{children}</strong>;
      case 'i':return <em key={i}>{children}</em>;
      case 'u':return <u key={i}>{children}</u>;
      case 'strike':return <s key={i}>{children}</s>;
      case 'spoiler':return interactive?<Spoiler key={i}>{children}</Spoiler>:<span key={i} className="steam-spoiler">{children}</span>;
      case 'hr':return <hr key={i}/>;
      case 'h1':case 'h2':case 'h3':return <span key={i} className={`steam-heading-${node.tag}`}>{children}</span>;
      case 'url':{let href:string|undefined;try{const u=new URL(node.href??'');if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)href=u.href;}catch{/* Invalid links remain text. */}return href&&interactive?<a key={i} href={href} target="_blank" rel="noopener noreferrer">{children}</a>:<span key={i} className={href?'steam-preview-link':undefined}>{children}</span>;}
      default:return <span key={i}>{children}</span>;
    }
  });}
  return <div className="steam-formatted">{render(parseSteamText(text))}</div>;
}
