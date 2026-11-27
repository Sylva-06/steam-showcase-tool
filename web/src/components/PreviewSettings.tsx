import {useEffect,useId,useRef,useState,type ReactNode} from 'react'

export function PreviewSettings({label,children}:{label:string;children:ReactNode}){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),[open,setOpen]=useState(false)
 function position(){
  const rect=trigger.current?.getBoundingClientRect(),el=panel.current
  if(!rect||!el)return
  el.style.setProperty('--settings-top',`${rect.bottom+8}px`)
  el.style.setProperty('--settings-left',`${Math.max(8,Math.min(rect.right-228,innerWidth-236))}px`)
 }
 useEffect(()=>{
  if(!open)return
  const onScroll=(event:Event)=>{if(!panel.current?.contains(event.target as Node))panel.current?.hidePopover()}
  window.addEventListener('resize',position)
  document.addEventListener('scroll',onScroll,true)
  return()=>{window.removeEventListener('resize',position);document.removeEventListener('scroll',onScroll,true)}
 },[open])
 return <div className="preview-settings">
  <button ref={trigger} className="preview-settings-trigger" type="button" popoverTarget={id} aria-expanded={open} aria-controls={id} onClick={position}>{label}<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>
  <div ref={panel} id={id} className="preview-settings-body" popover="auto" onToggle={event=>setOpen(event.newState==='open')} onClick={event=>{if((event.target as HTMLElement).closest('button,a'))panel.current?.hidePopover()}}>{children}</div>
 </div>
}
