import { describe, expect, it } from 'vitest'
import { chineseError, formatChineseProgress, translateRuntimeText } from './runtimeChinese'

describe('desktop Chinese progress and guidance', () => {
  it('explains the reported encoding line while keeping its numeric values', () => {
    const result = formatChineseProgress({ time: '15:30:49.959', stage: 'worker-2:gifski', message: 'part 02/05: Encoding 133 frame(s) with quality 100. [heap 51.4MB/4192.0MB]' })
    expect(result).toContain('并行任务 2 · GIF 编码')
    expect(result).toContain('第 02/05 张：正在编码 133 帧画面，画质 100。')
    expect(result).toContain('脚本内存 51.4MB，上限 4192.0MB')
    expect(result).not.toMatch(/Encoding|worker-|heap/)
  })
  it('keeps technical native messages out of the main progress label', () => {
    expect(formatChineseProgress({ time: '10:00', stage: 'worker-1:ffmpeg', message: 'ffmpeg version ... configuration ...' })).toContain('媒体引擎正在读取或处理素材。')
  })
  it('preserves a user filename while localizing patch outcomes', () => {
    expect(translateRuntimeText('my-art.gif: unchanged')).toBe('my-art.gif：无需修改')
    expect(translateRuntimeText('my-art.gif: 320x180 -> 1000x1')).toBe('my-art.gif：320 × 180 → 1000 × 1')
  })
  it('provides useful offline recovery for missing runtimes and invalid GIFs', () => {
    expect(chineseError('Failed to download steam-artwork://app/vendor/ffmpeg/ffmpeg-core.wasm')).toContain('无需连接在线组件')
    expect(chineseError('Not a GIF87a/GIF89a file.')).toContain('这不是有效的 GIF 文件')
    expect(chineseError('Hex byte must be 1-2 hex chars (00..FF).')).toContain('00 至 FF')
  })
})
