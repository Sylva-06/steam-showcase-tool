import { describe, expect, it, vi } from 'vitest'
import type { FFmpeg } from '@ffmpeg/ffmpeg'
import { batchCandidates, encodeGifBatch } from './gifBatch'
import { getDefaultConfig } from '../lib/defaults'
import { inspectGif } from '../lib/gifTimeline'
import type { ConvertPartPayload } from '../lib/types'

function gif(delay = 4): Uint8Array {
  const bytes = [...new TextEncoder().encode('GIF89a'),2,0,2,0,128,0,0,0,0,0,255,255,255,
    33,255,11,...new TextEncoder().encode('NETSCAPE2.0'),3,1,0,0,0]
  for (let i=0;i<2;i++) bytes.push(33,249,4,0,delay,0,0,0,44,0,0,0,0,2,0,2,0,0,2,2,68,1,0)
  bytes.push(59)
  return new Uint8Array(bytes)
}
const payload: ConvertPartPayload = {...getDefaultConfig('workshop'),fileName:'test.mp4',fileBytes:new Uint8Array([1]),
  sourceCacheKey:'source',isStillImage:false,srcWidth:4,srcHeight:2,duration:.08,gifFps:24,minGifFps:10,enableQualityRecovery:false,
  partIndex:0,parts:2,partWidth:2,splitWidths:[2,2],splitColumns:2,splitRows:1}
function engine(mode: 'valid'|'oversize'|'mismatch'|'fail'|'duration' = 'valid') {
  const files=new Map<string,Uint8Array>(), logs:string[]=[]
  const exec=vi.fn(async(args:string[])=>{
    if(mode==='fail')return 1
    logs.push('frame= 2')
    for(const name of args.filter(a=>a.endsWith('.gif')))files.set(name,mode==='oversize'&&name.endsWith('-0.gif')?new Uint8Array(5_000_001):gif(mode==='duration'?8:mode==='mismatch'&&name.endsWith('-1.gif')?5:4))
    return 0
  })
  const fake={writeFile:vi.fn(async(name:string,data:Uint8Array)=>{files.set(name,data)}),readFile:vi.fn(async(name:string)=>files.get(name)!),
    deleteFile:vi.fn(async(name:string)=>{files.delete(name)}),exec}
  return {ffmpeg:fake as unknown as FFmpeg,fake,files,logs}
}
describe('shared GIF batch contract',()=>{
 it('compresses colors before lowering the shared frame rate, with bounded attempts',()=>{
  const candidates=batchCandidates(24,10)
  expect(candidates.slice(0,2)).toEqual([{fps:24,colors:64},{fps:24,colors:32}])
  expect(candidates.slice(2).every(c=>c.fps<24&&c.fps>=10)).toBe(true)
  expect(candidates.length).toBeLessThanOrEqual(8)
 })
 it('decodes once, stops on the first fitting batch and removes temporary files',async()=>{
  const e=engine(),result=await encodeGifBatch(e.ffmpeg,'batch',payload,vi.fn(),e.logs)
  expect(e.fake.exec).toHaveBeenCalledTimes(2)
  expect(e.fake.exec.mock.calls[0][0]).toContain('rawvideo')
  expect(e.fake.exec.mock.calls[1][0].join(' ')).toContain('palettegen=max_colors=64')
  expect(result).toHaveLength(2)
  expect(result.map(x=>x.paletteColors)).toEqual([64,64])
  expect(result.every(x=>x.fileBytes.length<=5_000_000)).toBe(true)
  expect(e.files.size).toBe(0)
 })
 it('uses bounded decoder threads while keeping a shared serial filter timeline',async()=>{
  const e=engine()
  await encodeGifBatch(e.ffmpeg,'batch',payload,vi.fn(),e.logs,4)
  const args=e.fake.exec.mock.calls[0][0]
  expect(args[args.indexOf('-threads')+1]).toBe('4')
  expect(args[args.indexOf('-filter_complex_threads')+1]).toBe('1')
  expect(e.files.size).toBe(0)
 })
 it('rejects a mismatched timeline instead of publishing an unsynchronized set',async()=>{
  const e=engine('mismatch')
  await expect(encodeGifBatch(e.ffmpeg,'batch',payload,vi.fn(),e.logs)).rejects.toThrow('时间轴不一致')
  expect(e.files.size).toBe(0)
 })
 it('rejects a synchronized but shortened or stretched loop',async()=>{const e=engine('duration');await expect(encodeGifBatch(e.ffmpeg,'batch',payload,vi.fn(),e.logs)).rejects.toThrow('时间轴不一致');expect(e.files.size).toBe(0)});
 it('never returns an oversized successful result and still releases raw frames',async()=>{
  const e=engine('oversize')
  await expect(encodeGifBatch(e.ffmpeg,'batch',payload,vi.fn(),e.logs)).rejects.toThrow('超过 5 MB')
  expect(e.fake.exec.mock.calls.filter(([args])=>args.includes('rawvideo')&&args.at(-1)==='batch.rgba')).toHaveLength(1)
  expect(e.fake.exec.mock.calls.length).toBeLessThanOrEqual(9)
  expect(e.files.size).toBe(0)
 })
 it('rejects an excessive frame allocation before starting I/O',async()=>{
  const e=engine()
  await expect(encodeGifBatch(e.ffmpeg,'batch',{...payload,duration:1_000_000},vi.fn(),e.logs)).rejects.toThrow('超过处理范围')
  expect(e.fake.writeFile).not.toHaveBeenCalled()
 })
 it('propagates encoder failures and cleans input data',async()=>{
  const e=engine('fail')
  await expect(encodeGifBatch(e.ffmpeg,'batch',payload,vi.fn(),e.logs)).rejects.toThrow('GIF batch processing failed')
  expect(e.files.size).toBe(0)
 })
 it('reads actual frame delays and rejects truncated file structures',()=>{
  expect(inspectGif(gif())).toMatchObject({width:2,height:2,loop:0,delays:[4,4],durationCs:8})
  expect(()=>inspectGif(gif().subarray(0,40))).toThrow(/Truncated|Missing/)
 })
})
