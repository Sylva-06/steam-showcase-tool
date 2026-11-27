import type { ConversionProgress } from './conversion'

const stageNames: Record<string, string> = {
  init: '初始化', input: '读取素材', probe: '分析素材', precheck: '大小预估', convert: '转换',
  frames: '提取画面', gifski: 'GIF 编码', ffmpeg: '媒体处理', retry: '压缩重试',
  standard: '压缩优化', lossy: '有损压缩', 'quality-recovery': '恢复画质',
  done: '已完成', warn: '提示', error: '错误', cancel: '已取消', patch: '文件修补',
  'browser-support': '运行环境检查',
}

export function chineseStage(stage: string): string {
  const worker = /^worker-(\d+):(.+)$/.exec(stage)
  if (worker) return `并行任务 ${worker[1]} · ${stageNames[worker[2]] ?? '处理中'}`
  return stageNames[stage] ?? '处理中'
}

/** Translate app-owned messages, preserving filenames, numbers and raw diagnostics separately. */
export function translateRuntimeText(text: string): string {
  return text
    .replace(/\[heap ([^/\]]+)(?:\/([^\]]+))?\]/g, (_, used: string, limit?: string) =>
      limit ? `（脚本内存 ${used}，上限 ${limit}）` : `（脚本内存 ${used}）`)
    .replace(/\[worker-(\d+):([^\]]+)\]/g, (_, n: string, stage: string) => `[${chineseStage(`worker-${n}:${stage}`)}]`)
    .replace(/\bpart (\d+)\/(\d+): /gi, '第 $1/$2 张：')
    .replace(/all parts: /g, '')
    .replace(/Encoding (\d+) frame\(s\) with quality ([\d.]+)\./g, '正在编码 $1 帧画面，画质 $2。')
    .replace(/Preparing (\d+) ffmpeg worker\(s\)\./g, '正在准备 $1 个本机转换任务。')
    .replace(/Loading FFmpeg WASM core\.\.\./g, '正在加载内置媒体转换组件…')
    .replace(/Loading gifski WASM runtime \(([^)]+)\)\.\.\./g, '正在加载内置 GIF 编码组件（$1）…')
    .replace(/Loading file (.+)\./g, '正在读取本地文件 $1。')
    .replace(/Probing source dimensions and duration\./g, '正在分析素材尺寸和时长。')
    .replace(/Starting (\d+) conversion task\(s\)\./g, '开始处理，共 $1 个输出任务。')
    .replace(/(?:Featured|Guide): preparing input\.\.\./g, '正在准备源素材…')
    .replace(/preparing input\.\.\./g, '正在准备源素材…')
    .replace(/Extracting PNG frame sequence at ([\d.]+)fps\.\.\./g, '正在按每秒 $1 帧提取画面…')
    .replace(/Reusing decoded frame sequence at ([\d.]+)fps\./g, '正在复用已解码画面，每秒 $1 帧。')
    .replace(/Starting initial encode\.\.\./g, '正在进行首次编码…')
    .replace(/Initial encode: ([\d.]+)KB/g, '首次编码结果：$1 KB')
    .replace(/Static image source detected: resize-only encode\./g, '检测到静态图片，只调整尺寸。')
    .replace(/Static image source detected: resizing and cropping as (\w+)\./g, '检测到静态图片，正在缩放裁剪并保存为 $1。')
    .replace(/Static image source: outputs stay (\w+), resized and cropped only\./g, '静态图片保持 $1 格式，只进行缩放和裁剪。')
    .replace(/WebP encoder unavailable; writing PNG instead\./g, 'WebP 编码组件不可用，改为生成 PNG。')
    .replace(/(\w+) is ([\d.]+)KB \(max ([\d.]+)KB\); lowering quality\./g, '$1 文件为 $2 KB，超过 $3 KB 上限，正在降低画质。')
    .replace(/Starting fixed quality candidate search\.\.\./g, '正在比较不同画质的编码结果…')
    .replace(/Fixed quality search selected quality=(\d+): ([\d.]+)KB\./g, '已选择画质 $1，文件大小 $2 KB。')
    .replace(/Disable optimizations enabled: using raw initial encode and skipping size\/quality retries\./g, '已禁用优化，保留首次编码结果，不进行大小或画质重试。')
    .replace(/Trying (?:recovery|lossy|standard|retry) (\d+)\/(\d+): fps=([\d.]+), quality=([\d.]+)\.?/g, '正在尝试第 $1/$2 次优化：每秒 $3 帧，画质 $4。')
    .replace(/Improved with fps=([\d.]+), quality=([\d.]+): ([\d.]+)KB/g, '优化结果：每秒 $1 帧，画质 $2，大小 $3 KB')
    .replace(/Recovered quality=([\d.]+): ([\d.]+)KB\./g, '已恢复画质至 $1，大小 $2 KB。')
    .replace(/Recovery stopped: ([\d.]+)KB would exceed max ([\d.]+)KB\./g, '已停止恢复画质：$1 KB 会超过 $2 KB 上限。')
    .replace(/Recovery skipped: ([\d.]+)KB is within 10% of target ([\d.]+)KB\./g, '文件 $1 KB 已接近目标 $2 KB，无需继续恢复画质。')
    .replace(/Detected dark intro; encoding starts at ([\d.]+)s\./g, '检测到开头黑场，从第 $1 秒开始编码。')
    .replace(/Using edited source: crop (\d+)x(\d+) at (\d+),(\d+)\./g, '应用裁剪：$1 × $2 像素，起点 $3、$4。')
    .replace(/Using edited source: trim ([\d.]+)s-([\d.]+)s\./g, '应用时间截取：第 $1 至 $2 秒。')
    .replace(/Auto-set GIF FPS to (\d+) using (\d+)x(\d+) @ ([\d.]+)s for ~([\d.]+)KB target\./g, '已设为每秒 $1 帧：按 $2 × $3 像素、$4 秒素材和约 $5 KB 目标估算。')
    .replace(/Capped by max GIF limit \(([\d.]+)KB\)\./g, '已考虑单个文件 $1 KB 的上限。')
    .replace(/Capped to 60 FPS safety limit\./g, '为保证稳定性，最高设为每秒 60 帧。')
    .replace(/Capped by source video FPS \(([\d.]+)\)\./g, '不超过源视频的每秒 $1 帧。')
    .replace(/Source FPS is a hard upper bound; output size may still need optimization retries\./g, '输出帧率不会超过源视频，仍可能需要压缩才能满足大小限制。')
    .replace(/Min GIF FPS was lowered to match\./g, '最低帧率已同步降低。')
    .replace(/Using estimate BPPF ([\d.]+) \(~([\d.]+)KB\)\./g, '按压缩系数 $1 估计，输出约 $2 KB；实际大小以转换结果为准。')
    .replace(/Source has transparency; flattening it onto black \(Background: Black\)\./g, '素材含透明区域，按设置铺为黑色背景。')
    .replace(/Cannot patch empty file\./g, '无法修补空文件，请重新选择有效文件。')
    .replace(/File is too small to be a valid GIF\./g, '文件内容不完整，无法识别为 GIF。')
    .replace(/Not a GIF87a\/GIF89a file\./g, '这不是有效的 GIF 文件，请选择 GIF 图片。')
    .replace(/Hex byte must be 1-2 hex chars \(00\.\.FF\)\./g, '请输入 1 至 2 位十六进制字符，范围为 00 至 FF，例如 21。')
    .replace(/(Width|Height|EOF byte) must be in range (\d+)\.\.(\d+)\./g, (_, field: string, min: string, max: string) =>
      `${({ Width: '宽度', Height: '高度', 'EOF byte': '末尾字节' } as Record<string, string>)[field]}必须介于 ${min} 至 ${max}。`)
    .replace(/: unchanged\b/g, '：无需修改')
    .replace(/: (\d+)x(\d+) -> (\d+)x(\d+)/g, '：$1 × $2 → $3 × $4')
}

export function chineseError(text: string): string {
  const translated = translateRuntimeText(text)
  if (/[\u3400-\u9fff]/.test(translated.split('\n')[0])) return translated.split('\n\n')[0]
  if (/out of memory|memory access|allocation|out of bounds/i.test(text)) return '可用内存不足或编码组件异常。请关闭其他占用内存的程序、减少并行任务或截短素材后重试。'
  if (/quota|storage|database|indexeddb/i.test(text)) return '本机素材库未能完成存储。请检查磁盘空间，并先保存本次结果；不要直接删除数据库文件。'
  if (/gifski|wasm|integrity|Failed to download/i.test(text)) return '内置转换组件未能正常运行。请重启程序；若仍失败，请完整解压发行包后重试，无需连接在线组件。'
  if (/decode|probe|frame|ffmpeg|image|GIF/i.test(text)) return '无法读取或转换这份素材。请检查文件是否完整，尝试截短视频或换用常见的 MP4、GIF、PNG 格式。'
  if (/clipboard/i.test(text)) return '无法复制到剪贴板，请选中文字后手动复制。'
  if (/cancel|abort/i.test(text)) return '操作已取消。'
  return '操作未能完成，请重试。可展开原始诊断信息查看具体原因。'
}

export function formatChineseProgress(entry: ConversionProgress): string {
  const stage = entry.stage.replace(/^worker-\d+:/, '')
  let message = translateRuntimeText(entry.message)
  if (stage === 'ffmpeg') message = '媒体引擎正在读取或处理素材。'
  // Native engine diagnostics are retained separately instead of becoming English UI instructions.
  if (!/[\u3400-\u9fff]/.test(message.replace(/（脚本内存[^）]+）/g, '')) || /[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(message)) {
    const messages: Record<string, string> = {
      init: '正在准备本机转换组件…', probe: '正在分析素材…',
      convert: '正在转换和调整输出…', retry: '正在尝试压缩，减少文件大小…',
      lossy: '正在进一步压缩以满足大小限制…', 'quality-recovery': '正在调整画质…',
      done: '转换已完成。', warn: '请检查输出结果；详细原因见原始诊断信息。',
    }
    const part = /第 \d+\/\d+ 张：/.exec(message)?.[0] ?? ''
    message = part + (messages[stage] ?? '正在处理当前任务…')
  }
  return `[${entry.time}] [${chineseStage(entry.stage)}] ${message}`
}
