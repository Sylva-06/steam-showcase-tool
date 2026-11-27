import type {LibraryEntry} from './artworkLibrary'

export interface DiskLibraryFile {
 name:string;path:string;type:string;size:number;width:number;height:number;finalFps:number;finalQuality:number;status:string;sha256:string;missing:boolean
}
export interface DiskLibraryEntry {
 id:string;sourceName:string;createdAt:number;preset:LibraryEntry['preset'];workshopParts:number;workshopRows:number;complete:boolean;folder:string;notes:string;musicText?:{title:string;description:string};files:DiskLibraryFile[]
}
export interface DiskLibraryApi {
 openRoot:()=>Promise<string>;
 info:()=>Promise<{root:string;indexDirectory:string}>;
 chooseRoot:()=>Promise<string|null>;
 list:()=>Promise<DiskLibraryEntry[]>;
 save:(entry:unknown)=>Promise<DiskLibraryEntry>;
 readFile:(id:string,index:number)=>Promise<{bytes:Uint8Array;type:string;name:string}>;
 readThumbnail:(id:string,index:number)=>Promise<Uint8Array|null>;
 openFolder:(id:string)=>Promise<string>;
 openFile:(id:string,index:number)=>Promise<string>;
 updateNotes:(id:string,notes:string)=>Promise<void>;
 remove:(id:string)=>Promise<void>;
 clear:()=>Promise<void>;
 relink:(id:string)=>Promise<DiskLibraryEntry|null>;
}
export function diskLibrary(){return window.artworkDesktop?.library}

async function thumbnail(blob:Blob):Promise<Uint8Array|null>{
 let image:ImageBitmap|null=null
 try{
  image=await createImageBitmap(blob)
  const scale=Math.min(1,220/Math.max(image.width,image.height)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale))
  canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height)
  const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
  return png?new Uint8Array(await png.arrayBuffer()):null
 }catch{return null}finally{image?.close()}
}
export async function saveDiskLibraryEntry(entry:LibraryEntry):Promise<DiskLibraryEntry>{
 const api=diskLibrary();if(!api)throw Error('桌面作品目录不可用。')
 const files=[]
 // Read one file at a time so saving a group does not decode every thumbnail together.
 for(const file of entry.files)files.push({name:file.name,type:file.blob.type,width:file.width,height:file.height,finalFps:file.finalFps,finalQuality:file.finalQuality,status:file.status,bytes:new Uint8Array(await file.blob.arrayBuffer()),thumbnail:await thumbnail(file.previewBlob??file.blob)})
 return api.save({...entry,files})
}
export async function loadDiskFile(id:string,index:number):Promise<Blob>{
 const file=await diskLibrary()!.readFile(id,index)
 return new Blob([new Uint8Array(file.bytes).buffer],{type:file.type})
}
export function diskLibraryChanged(){window.dispatchEvent(new Event('steam-artwork-library-changed'))}
