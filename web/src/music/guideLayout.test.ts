import {describe,it,expect} from 'vitest'
import {buildPlayer,validate,templates} from './player.js'
import {defaultPlayer} from './model'

describe('guide export and clean song links',()=>{
 it('keeps two narrow lyric rows and three wider player rows for every guide style',()=>{
  for(const {id} of templates.filter(t=>t.id!=='custom')){
   const output=buildPlayer({...defaultPlayer,lyrics:'你好\n再见',template:id,url:'https://music.163.com/song?id=123&x=two#part'})
   expect(output.rows.map(row=>row.width)).toEqual([24,24,34,34,34])
   const rows=output.description.split('\u200e').slice(1)
   expect(rows).toHaveLength(5)
   expect(rows[0]).toBe('\u3000'.repeat(11)+'你好'+'\u3000'.repeat(11))
   expect(rows[1]).toBe('\u3000'.repeat(11)+'再见'+'\u3000'.repeat(11))
   expect(output.description).not.toContain('\n')
   expect(output.rows[4].text).toContain('点我听歌')
   const href=output.description.match(/\[url=([^\]]+)\]/)![1]
   expect(new URL(href).searchParams.get('url')).toBe('https://music.163.com/song?id=123&x=two#part')
  }
 })
 it('keeps half-width and full-width text centered using fractional spaces',()=>{
  const output=buildPlayer({...defaultPlayer,lyrics:'A\n中文'})
  expect(output.description.split('\u200e')[1]).toBe('\u3000'.repeat(11)+'\u2005'.repeat(3)+'A'+'\u3000'.repeat(11)+'\u2005'.repeat(3))
 })
 it('automatically wraps a long lyric without discarding text and rejects overflow',()=>{
  const lyrics='春'.repeat(30)
  const fields={...defaultPlayer,lyrics}
  expect(validate(fields)).toEqual([])
  expect(buildPlayer(fields).rows.slice(0,2).map(r=>r.text).join('')).toBe(lyrics)
  expect(buildPlayer(fields).rows[0].text).toHaveLength(24)
  expect(validate({...fields,lyrics:'春'.repeat(49)})).toContain('歌词超出两行，请缩短内容或切换自由内容。')
  expect(validate({...fields,lyrics:'一\n二\n'})).toEqual([])
 })
 it('preserves profile text flow and custom BBCode instead of applying guide widths',()=>{
  const profile=buildPlayer({...defaultPlayer,destination:'profile',url:'https://example.com/song'})
  expect(profile.rows).toEqual([])
  expect(profile.previewText).toContain('[url=https://steamcommunity.com:/linkfilter/')
  const custom={...defaultPlayer,template:'custom',customContent:'[h1]自定义[/h1]\n任意排版\n三行\n四行'}
  expect(buildPlayer(custom).description).toBe(custom.customContent)
  expect(validate(custom)).toEqual([])
 })
 it('does not wrap invalid or credential-bearing URLs into a clickable proxy link',()=>{
  for(const url of ['javascript:alert(1)','https://u:p@example.com/song','https://example.com/[b]']){
   const fields={...defaultPlayer,url}
   expect(validate(fields).length).toBeGreaterThan(0)
   expect(buildPlayer(fields).description).not.toContain('linkfilter')
  }
 })
})
