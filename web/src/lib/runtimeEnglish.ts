import { desktopCopy } from '../i18n/desktopCopy'

export function englishRuntimeText(text: string): string {
  return text.split('\n').map(line => desktopCopy(line, 'en')
    .replace(/整组切片：统一解码与缩放视频，仅执行一次（(\d+) 线程）…/g, 'Batch: decoding and scaling once ($1 threads)…')
    .replace(/整组切片：第 (\d+) 次编码，([\d.]+) FPS，(\d+) 色；达标即停止。/g, 'Batch attempt $1: $2 FPS, $3 colors.')
    .replace(/整组切片已达标，统一时间轴 ([\d.]+) 秒；编码 ([\d.]+) 秒。/g, 'Batch meets the size limit. Shared duration: $1 s. Encoding time: $2 s.')
    .replace(/最大切片 ([\d.]+) MB，继续按统一参数压缩。/g, 'Largest slice: $1 MB. Retrying the entire batch with shared settings.')
  ).join('\n')
}
