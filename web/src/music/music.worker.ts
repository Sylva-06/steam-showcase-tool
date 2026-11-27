/// <reference lib="webworker" />
import { encodeWithGifski } from '../workers/gifskiRuntime';
import { paintDisc, validDisc, loopAngles, type DiscSettings } from './disc';
const scope=self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage=async(event:MessageEvent<{bitmap:ImageBitmap;settings:DiscSettings}>)=>{
 const {bitmap,settings:o}=event.data;
 try{
  if(!validDisc(o)||!bitmap||bitmap.width>8192||bitmap.height>8192||bitmap.width*bitmap.height>32_000_000)throw Error('Invalid cover or settings');
  const c=new OffscreenCanvas(o.size,o.size),ctx=c.getContext('2d',{willReadFrequently:true})!;
  const attempts=[{fps:20,quality:90},{fps:10,quality:80},{fps:5,quality:65}];
  for(let attempt=0;attempt<attempts.length;attempt++){
   const {fps,quality}=attempts[attempt];const angles=loopAngles(o.period,fps),frames:Uint8Array[]=[];
   for(let i=0;i<angles.length;i++){paintDisc(ctx,o.size,bitmap,bitmap.width,bitmap.height,angles[i]*o.direction,o);const rgba=ctx.getImageData(0,0,o.size,o.size).data;frames.push(new Uint8Array(rgba.buffer));if(i%10===0)scope.postMessage({type:'progress',value:Math.round((attempt+i/angles.length)*100/3)});}
   const bytes=await encodeWithGifski({frames,width:o.size,height:o.size,fps,quality,repeat:0});
   if(bytes.byteLength<=2_000_000){scope.postMessage({type:'done',bytes,fps,quality},[bytes.buffer as ArrayBuffer]);return;}
  }
  throw Error('GIF exceeds 2 MB');
 }catch(error){scope.postMessage({type:'error',message:error instanceof Error?error.message:String(error)});}finally{bitmap?.close();}
};
