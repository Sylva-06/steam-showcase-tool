import { useEffect, useRef, type ReactNode } from 'react'
import type { CutLayout } from '../lib/cutPreview'
import type { SourceEdit } from '../lib/sourceEdit'
import { createVideoCutPainter, startVideoCutPlayback } from '../lib/videoCutPlayback'

/** One decoder drives all slices, so every row stays on the same video frame. */
export function VideoCutGrid({active,media,layout,columns,crop,black,filter,disabled,onEdit,label}: {
  active:boolean; media:ReactNode; layout:CutLayout; columns:string; crop:SourceEdit['crop'] | null;
  black:boolean; filter?:string; disabled:boolean; onEdit:()=>void; label:string;
}) {
  const root=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!active)return
    const element=root.current
    const video=element?.querySelector('video')
    if(!element || !video)return
    const canvases=Array.from(element.querySelectorAll('canvas'))
    const paint=createVideoCutPainter(video,canvases,layout,crop,black)
    return startVideoCutPlayback(video,paint)
  },[active,layout,crop,black])
  return <div className="profile-cut-scroll" ref={root}><div hidden>{media}</div><div className="profile-cut-grid" style={{gridTemplateColumns:columns}}>{layout.pieces.map(piece=><button type="button" className="profile-cut-piece" key={piece.index} disabled={disabled} onClick={onEdit} aria-label={`${label} · ${piece.index+1} · ${piece.width}×${piece.height}`} style={{width:piece.width,height:piece.height}}><canvas width={piece.width} height={piece.height} style={{filter}}/><span className="cut-preview-label">{piece.index+1} · {piece.width}×{piece.height}</span></button>)}</div></div>
}
