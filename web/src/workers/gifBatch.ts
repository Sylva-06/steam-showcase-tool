import type { FFmpeg } from '@ffmpeg/ffmpeg'
import type { ConvertPartPayload, WorkerArtifactData } from '../lib/types'
import { buildFrameFilter } from '../lib/frameFit'
import { computeTargetHeight } from '../lib/defaults'
import { distributeEvenly } from '../lib/workshopRows'
import { withShadowDarkening } from '../lib/shadowDarkening'
import { extensionOf, safeDelete, sourceBaseName } from './ffmpegWorkerFiles'
import { inspectGif } from '../lib/gifTimeline'
import { OUTPUT_GIF_MAX_BYTES } from '../lib/outputLimits'

const RAW_LIMIT = 512 * 1024 * 1024

export function batchCandidates(fps: number, minFps: number): { fps: number; colors: number }[] {
  const out = [64, 32].map(colors => ({ fps, colors }))
  for (const next of [20, 15, 12, 10, Math.max(1, Math.floor(minFps))]) {
    if (next < fps && next >= minFps && !out.some(x => x.fps === next)) out.push({ fps: next, colors: 32 })
  }
  return out
}

export async function encodeGifBatch(ffmpeg: FFmpeg, id: string, p: ConvertPartPayload,
  progress: (id: string, stage: string, message: string) => void, logs: string[], threads = 1): Promise<WorkerArtifactData[]> {
  const input = `${id}.${extensionOf(p.fileName)}`, raw = `${id}.rgba`
  const widths = p.splitWidths ?? Array.from({ length: p.splitColumns ?? p.parts }, () => p.partWidth)
  const width = widths.reduce((a, b) => a + b, 0)
  const height = p.outputHeight && p.outputHeight > 0 ? p.outputHeight : computeTargetHeight(p.srcWidth, p.srcHeight, width)
  const rows = p.splitRows ?? 1, heights = p.splitRowHeights ?? distributeEvenly(height, rows)
  const fps = p.gifFps
  const frameLimit = Math.floor(RAW_LIMIT / (width * height * 4))
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || !Number.isFinite(fps) || fps < 1 || fps > 50 || !Number.isFinite(p.duration) || p.duration <= 0 || Math.ceil(p.duration * fps) > frameLimit) {
    throw Error('共享切片帧超过处理范围，请缩短视频或减小输出尺寸后重试。')
  }
  if (widths.length * rows !== p.parts || heights.length !== rows || !widths.every(n => Number.isInteger(n) && n > 0) || !heights.every(n => Number.isInteger(n) && n > 0)) throw Error('Invalid split layout')
  const names = Array.from({ length: p.parts }, (_, i) => `${id}-${i}.gif`)
  const exec = async (args: string[]) => {
    const ret = await ffmpeg.exec(['-hide_banner', '-loglevel', 'info', '-y', '-threads', String(threads), '-filter_complex_threads', '1', ...args])
    if (ret !== 0) throw Error(`GIF batch processing failed (${ret}).\n${logs.slice(-12).join('\n')}`)
  }
  try {
    await ffmpeg.writeFile(input, p.fileBytes)
    const fit = buildFrameFilter(p.srcWidth, p.srcHeight, width, height, p.outputHeight ? p.heightFit ?? 'crop' : undefined,
      'bicubic', p.alpha === 'keep' ? 'black@0' : 'black')
    const filters = [p.sourceFilter, `fps=${fps}`, withShadowDarkening(fit, p.shadowDarkening), 'setpts=PTS-STARTPTS', 'format=rgba'].filter(Boolean).join(',')
    const graph = p.alpha === 'flatten'
      ? `[0:v]${filters}[src];color=black:s=${width}x${height}:r=${fps}[bg];[bg][src]overlay=shortest=1:format=auto,format=rgba[v]`
      : `[0:v]${filters}[v]`
    progress(id, 'frames', `整组切片：统一解码与缩放视频，仅执行一次（${threads} 线程）…`)
    const logStart = logs.length
    await exec([...(p.startOffsetSec ? ['-ss', String(p.startOffsetSec)] : []), ...(p.inputDecoder ? ['-c:v', p.inputDecoder] : []),
      '-i', input, '-filter_complex', graph, '-map', '[v]', '-an', '-frames:v', String(frameLimit + 1), '-pix_fmt', 'rgba', '-f', 'rawvideo', raw])
    const counts = logs.slice(logStart).flatMap(line => Array.from(line.matchAll(/frame=\s*(\d+)/g), m => Number(m[1])))
    const frameCount = counts.length ? Math.max(...counts) : 0
    if (frameCount < 1 || frameCount > frameLimit) throw Error('无法核对完整解码帧数，或中间帧超过内存范围。')
    const expectedDurationCs = Math.round(frameCount * 100 / fps)
    await safeDelete(ffmpeg, input)
    const started = Date.now()
    for (const [attempt, candidate] of batchCandidates(fps, Math.min(fps, p.minGifFps)).entries()) {
      progress(id, 'convert', `整组切片：第 ${attempt + 1} 次编码，${candidate.fps} FPS，${candidate.colors} 色；达标即停止。`)
      const labels = names.map((_, i) => `[s${i}]`).join('')
      const filters = [`[0:v]fps=${candidate.fps},split[video][colors]`,
        `[colors]palettegen=max_colors=${candidate.colors}:reserve_transparent=1:stats_mode=diff[palette]`,
        `[video][palette]paletteuse=dither=bayer:bayer_scale=3:alpha_threshold=128,split=${p.parts}${labels}`]
      for (let i = 0; i < p.parts; i++) {
        const col = i % widths.length, row = Math.floor(i / widths.length)
        const x = widths.slice(0, col).reduce((a, b) => a + b, 0), y = heights.slice(0, row).reduce((a, b) => a + b, 0)
        filters.push(`[s${i}]crop=${widths[col]}:${heights[row]}:${x}:${y}[o${i}]`)
      }
      const outputs = names.flatMap((name, i) => ['-map', `[o${i}]`, '-an', '-loop', '0', '-gifflags', '+transdiff', name])
      await exec(['-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', raw,
        '-filter_complex', filters.join(';'), ...outputs])
      const bytes = await Promise.all(names.map(async name => new Uint8Array(await ffmpeg.readFile(name) as Uint8Array)))
      if (bytes.every(b => b.length <= OUTPUT_GIF_MAX_BYTES)) {
        const timelines = bytes.map(inspectGif)
        const first = timelines[0]
        const durationTolerance = candidate.fps === fps ? 1 : Math.ceil(100 / candidate.fps)
        if (Math.abs(first.durationCs - expectedDurationCs) > durationTolerance || first.loop !== 0 || first.delays.length < 1 || first.delays.some(n => n < 2) || timelines.some((t, i) => t.loop !== 0 || t.width !== widths[i % widths.length] || t.height !== heights[Math.floor(i / widths.length)] || JSON.stringify(t.delays) !== JSON.stringify(first.delays))) {
          throw Error('切片播放时间轴不一致，未保存为完成结果。')
        }
        progress(id, 'convert', `整组切片已达标，统一时间轴 ${first.durationCs / 100} 秒；编码 ${((Date.now() - started) / 1000).toFixed(1)} 秒。`)
        return bytes.map((fileBytes, i) => {
          const col = i % widths.length, row = Math.floor(i / widths.length)
          const suffix = rows > 1 ? `_row_${String(row + 1).padStart(2, '0')}_part_${String(col + 1).padStart(2, '0')}` : `_part_${String(i + 1).padStart(2, '0')}`
          return { name: sourceBaseName(p.fileName) + suffix + '.gif', fileBytes, sizeKb: fileBytes.length / 1024,
            width: widths[col], height: heights[row], status: 'recompressed', finalFps: candidate.fps, finalQuality: 100, paletteColors: candidate.colors }
        })
      }
      progress(id, 'convert', `最大切片 ${(Math.max(...bytes.map(b => b.length)) / 1_000_000).toFixed(2)} MB，继续按统一参数压缩。`)
      for (const name of names) await safeDelete(ffmpeg, name)
    }
    throw Error('在保持整组同步的条件下仍有切片超过 5 MB。请缩短视频或减小输出尺寸。')
  } finally {
    for (const name of [input, raw, ...names]) await safeDelete(ffmpeg, name)
  }
}
