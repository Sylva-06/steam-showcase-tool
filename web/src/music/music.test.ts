import { describe,it,expect } from 'vitest';
import { buildPlayer,validate,templates } from './player.js';
import { parseSteamText } from './steamFormat';
import { defaultDisc,validDisc,loopAngles } from './disc';
import { extractCover } from './audioCover.js';
const f={song:'Test',artist:'Artist',lyrics:'Line one\nLine two',position:'1:24',duration:'4:32',font:'normal',alignment:'center',url:'https://example.com/song',playing:'pause',barLength:24,template:'taiji',customContent:'[b]My own text[/b]',destination:'guide' as const};
describe('music text export',()=>{
 it('offers every template for both destinations, including the new taiji pattern',()=>{for(const template of templates.filter(x=>x.id!=='custom')){const guide=buildPlayer({...f,template:template.id});const profile=buildPlayer({...f,template:template.id,destination:'profile'});expect(guide.description).toContain('[url=https://steamcommunity.com:/linkfilter/?url=https%3A%2F%2Fexample.com%2Fsong]');expect(guide.description).not.toContain('\n');expect(profile.description).toContain('\n');expect(profile.description).toContain('Artist《Test》');}expect(buildPlayer(f).preview).toContain('☯');});
 it('preserves custom content exactly without requiring music fields',()=>{const custom={...f,template:'custom',position:'invalid',duration:'invalid'};expect(validate(custom)).toEqual([]);expect(buildPlayer(custom)).toMatchObject({title:'Test',description:custom.customContent});expect(validate({...custom,song:'',destination:'profile'})).toEqual([]);expect(validate({...custom,song:'',destination:'guide'})).toContain('请填写标题。');});
 it('rejects invalid times and unsafe link boundaries',()=>{expect(validate({...f,position:'4:33'})).not.toEqual([]);for(const url of ['javascript:alert(1)','https://u:p@example.com','https://example.com/[b]'])expect(validate({...f,url})).not.toEqual([]);});
});
describe('Steam format example',()=>{
 it('parses all formats and preserves noparse literally',()=>{const tree=parseSteamText('[h1]A[/h1][h2]B[/h2][h3]C[/h3][b]D[/b][u]E[/u][i]F[/i][strike]G[/strike][spoiler]H[/spoiler][noparse][b]literal[/b][/noparse][hr][/hr][url=https://example.com]I[/url]');expect(tree.map(x=>x.tag)).toEqual(['h1','h2','h3','b','u','i','strike','spoiler','text','hr','url']);expect(tree[8].text).toBe('[b]literal[/b]');});
});
describe('bounded music generation',()=>{
 it('keeps a seamless loop without duplicating the final angle',()=>{expect(validDisc(defaultDisc)).toBe(true);expect(validDisc({...defaultDisc,size:4096})).toBe(false);expect(validDisc({...defaultDisc,zoom:NaN})).toBe(false);const a=loopAngles(5,20);expect(a).toHaveLength(100);expect(a[0]).toBe(0);expect(a.at(-1)).toBeLessThan(2*Math.PI);});
 it('rejects malformed audio metadata rather than reading outside the input',async()=>{for(const bytes of [new Uint8Array(),new Uint8Array([73,68,51,4,0,0,127,127,127,127]),new Uint8Array([102,76,97,67,6,255,255,255])]){await expect(extractCover(new File([bytes],'bad.mp3'))).rejects.toThrow(/format|nocover/);}});
 it('extracts front cover bytes from supported MP3, FLAC and M4A metadata',async()=>{
  const text=(s:string)=>new TextEncoder().encode(s),join=(...parts:Uint8Array[])=>new Uint8Array(parts.flatMap(p=>Array.from(p))),be=(n:number)=>new Uint8Array([n>>>24,n>>>16&255,n>>>8&255,n&255]);
  const png=new Uint8Array([137,80,78,71,13,10,26,10]);
  const apic=join(new Uint8Array([0]),text('image/png'),new Uint8Array([0,3,0]),png);
  const frame=join(text('APIC'),be(apic.length),new Uint8Array(2),apic);
  const n=frame.length,mp3=join(text('ID3'),new Uint8Array([3,0,0,n>>>21&127,n>>>14&127,n>>>7&127,n&127]),frame);
  const pic=join(be(3),be(9),text('image/png'),be(0),be(1),be(1),be(32),be(0),be(png.length),png);
  const flac=join(text('fLaC'),new Uint8Array([134,pic.length>>>16&255,pic.length>>>8&255,pic.length&255]),pic);
  const atom=(type:string,payload:Uint8Array)=>join(be(payload.length+8),text(type),payload);
  const m4a=join(atom('ftyp',text('M4A ')),atom('moov',atom('udta',atom('meta',join(new Uint8Array(4),atom('ilst',atom('covr',atom('data',join(new Uint8Array(8),png)))))))));
  for(const [name,bytes] of [['cover.mp3',mp3],['cover.flac',flac],['cover.m4a',m4a]] as const){const result=await extractCover(new File([bytes],name));expect(result.blob.type).toBe('image/png');expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(png);}
 });
});
