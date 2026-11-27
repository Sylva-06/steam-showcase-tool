import {afterEach,describe,expect,it,vi} from 'vitest'
import {convertVideo} from './conversion'
import {getDefaultConfig} from './defaults'
import type {ConvertPartPayload} from './types'
afterEach(()=>vi.unstubAllEnvs())
describe('desktop shared conversion boundary',()=>{
 it('uses one shared request and overrides caller-provided size budgets',async()=>{
  vi.stubEnv('VITE_DESKTOP','true')
  let captured:ConvertPartPayload|undefined
  const runTask=vi.fn(async(command:string,payload:unknown)=>{
   if(command==='probe')return{width:750,height:400,duration:1,fps:24,startOffsetSec:0}
   if(command==='convertSplit'){captured=payload as ConvertPartPayload;return Array.from({length:5},(_,i)=>({name:`clip_part_0${i+1}.gif`,fileBytes:new Uint8Array(10),sizeKb:10/1024,width:150,height:400,status:'recompressed',finalFps:24,finalQuality:100,paletteColors:128}))}
   throw Error('Unexpected command '+command)
  })
  const result=await convertVideo({file:new File([new Uint8Array([1])],'clip.mp4',{type:'video/mp4'})},{...getDefaultConfig('workshop'),maxGifKb:999999,targetGifKb:1},{warmup:vi.fn(),runTask,clearFrameCaches:vi.fn()} as never)
  expect(runTask.mock.calls.map(x=>x[0])).toEqual(['probe','convertSplit'])
  expect(captured?.maxGifKb).toBe(5_000_000/1024)
  expect(captured?.targetGifKb).toBe(5_000_000/1024)
  expect(result.artifacts).toHaveLength(5)
  expect(result.artifacts.every(x=>x.paletteColors===128)).toBe(true)
 })
 it('refuses a falsely successful worker output larger than the actual byte limit',async()=>{
  vi.stubEnv('VITE_DESKTOP','true')
  const runTask=vi.fn(async(command:string)=>command==='probe'?{width:750,height:400,duration:1,fps:24,startOffsetSec:0}:
   [{name:'clip_part_01.gif',fileBytes:new Uint8Array(5_000_001),sizeKb:1,width:150,height:400,status:'recompressed',finalFps:24,finalQuality:100}])
  await expect(convertVideo({file:new File([new Uint8Array([1])],'clip.mp4',{type:'video/mp4'})},getDefaultConfig('workshop'),{warmup:vi.fn(),runTask,clearFrameCaches:vi.fn()} as never)).rejects.toThrow('实际文件仍超过 5 MB')
 })
})
