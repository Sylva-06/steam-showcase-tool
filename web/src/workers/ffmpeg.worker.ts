/// <reference lib="webworker" />

import { encodeGifBatch } from './gifBatch'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import type {
  AnyWorkerRequest,
  ConvertFeaturedPayload,
  ConvertGuidePayload,
  ConvertPartPayload,
  WorkerArtifactData,
} from '../lib/types'
import { searchBestEncode } from './encodeSearch'
import { extensionOf, safeDelete, sourceBaseName } from './ffmpegWorkerFiles'
import { GIFSKI_RUNTIME_VERSION, GifskiLoadError, ensureGifskiRuntimeLoaded, isGifskiRuntimeBroken } from './gifskiRuntime'
import {
  buildFeaturedGeometry,
  buildGuideGeometry,
  buildPartGeometry,
} from './workerGeometry'
import { postError, postMemoryDebug, postProgress, postResult } from './workerMessaging'
import { runProbe } from './mediaProbe'
import { createGifFrameCache } from './gifFrameCache'
import { withShadowDarkening } from '../lib/shadowDarkening'
import { encodeStillImage } from './stillImageEncoder'
import { createFfmpegCoreMonitor } from './ffmpegCoreHealth'

declare const self: DedicatedWorkerGlobalScope

// All ffmpeg calls go through the monitor so a trapped or wedged core is detected at the
// source, independent of how callers wrap the error message.
const coreMonitor = createFfmpegCoreMonitor(new FFmpeg())
const ffmpeg = coreMonitor.ffmpeg
const ffmpegLogBuffer: string[] = []
const frameCache = createGifFrameCache()
let loaded = false
let multiThreaded = false
let currentRequestId = ''

type ConvertPayload = ConvertPartPayload | ConvertFeaturedPayload | ConvertGuidePayload

ffmpeg.on('log', ({ message }) => {
  ffmpegLogBuffer.push(message)
  if (currentRequestId) {
    postProgress(currentRequestId, 'ffmpeg', message)
  }
})

// The core is loaded from the CDN because ffmpeg-core.wasm (~31 MB) exceeds the 25 MiB
// per-file limit for Cloudflare Worker assets. Each file is checked against the SHA-256 of
// the npm tarball for @ffmpeg/core@0.12.10, so a tampered CDN response never runs.
const FFMPEG_CORE_BASE = import.meta.env.VITE_DESKTOP === 'true'
  ? '/vendor/ffmpeg/0.12.10'
  : 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm'
const FFMPEG_CORE_FILES = {
  js: {
    url: `${FFMPEG_CORE_BASE}/ffmpeg-core.js`,
    type: 'text/javascript',
    sha256: '67a48f11645f85439f3fde4f2119042c16b374b910206b7a7a24f342e28dcae3',
  },
  wasm: {
    url: `${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`,
    type: 'application/wasm',
    sha256: '9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7',
  },
} as const

async function verifiedBlobURL(file: { url: string; type: string; sha256: string }): Promise<string> {
  const response = await fetch(file.url)
  if (!response.ok) {
    throw new Error(`Failed to download ${file.url} (HTTP ${response.status}).`)
  }
  const bytes = await response.arrayBuffer()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const hex = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  if (hex !== file.sha256) {
    throw new Error(`Integrity check failed for ${file.url}.`)
  }
  return URL.createObjectURL(new Blob([bytes], { type: file.type }))
}

// Verified blob URLs are kept for the worker's lifetime so a core reload after a crash
// does not download and hash the ~31 MB wasm again. A failed download is not cached.
type CoreURLs = { coreURL: string; wasmURL: string; workerURL?: string }
const coreURLPromises = new Map<boolean, Promise<CoreURLs>>()
const MULTI_CORE_BASE = '/vendor/ffmpeg-mt/0.12.10'
const MULTI_CORE_FILES = {
  js: { url: `${MULTI_CORE_BASE}/ffmpeg-core.js`, type: 'text/javascript', sha256: '270a2e6ff945e173238610669a3f7132df5f9c52698a9bf708cf5c2ab6bda0de' },
  wasm: { url: `${MULTI_CORE_BASE}/ffmpeg-core.wasm`, type: 'application/wasm', sha256: 'be2c97605366b78f3f13e21b52e81a55a79e1f29c133b03a68ec187b1a2ec41a' },
  worker: { url: `${MULTI_CORE_BASE}/ffmpeg-core.worker.js`, type: 'text/javascript', sha256: 'f77898d631dc010b45c29c23cb4379c611a7d7b131bf591d08a656bb729a4ca3' },
}

function getCoreURLs(multi: boolean): Promise<CoreURLs> {
  const existing = coreURLPromises.get(multi)
  if (existing) return existing
  const files = multi ? MULTI_CORE_FILES : FFMPEG_CORE_FILES
  const pending = Promise.all([
    verifiedBlobURL(files.js), verifiedBlobURL(files.wasm),
    ...(multi ? [verifiedBlobURL(MULTI_CORE_FILES.worker)] : []),
  ]).then(([coreURL, wasmURL, workerURL]) => ({ coreURL, wasmURL, ...(workerURL ? {workerURL} : {}) }))
  coreURLPromises.set(multi, pending)
  pending.catch(() => coreURLPromises.delete(multi))
  return pending
}

async function ensureLoaded(requestId: string, batch = false): Promise<void> {
  const multi = batch && import.meta.env.VITE_DESKTOP === 'true' && self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' && self.navigator.hardwareConcurrency >= 2
  if (coreMonitor.failed || (loaded && multiThreaded !== multi)) resetFfmpegCore()
  if (loaded) {
    if (!batch) await ensureGifskiRuntimeLoaded()
    return
  }
  postProgress(requestId, 'init', multi ? 'Loading multi-thread FFmpeg core...' : 'Loading FFmpeg WASM core...')
  try {
    await coreMonitor.watch(ffmpeg.load(await getCoreURLs(multi)), 30_000)
  } catch (error) {
    resetFfmpegCore()
    throw error
  }
  multiThreaded = multi
  // Batch GIF encoding uses FFmpeg only. Other routes still require gifski.
  if (!batch) {
    postProgress(requestId, 'init', `Loading gifski WASM runtime (${GIFSKI_RUNTIME_VERSION})...`)
    await ensureGifskiRuntimeLoaded()
  }
  loaded = true
}

/**
 * Drops a crashed or wedged ffmpeg core. Its wasm memory can no longer be trusted, so the
 * next request reloads a fresh core instead of hanging or failing on the broken one.
 * Decoded frames are dropped too: they may have been read from memory the fault corrupted.
 */
function resetFfmpegCore(): void {
  coreMonitor.reset()
  frameCache.clear()
  loaded = false
}

function buildSearchOptions(
  requestId: string,
  payload: ConvertPayload,
  inputName: string,
  baseFilter: string,
) {
  return {
    ffmpeg,
    ffmpegLogBuffer,
    postProgress,
    postMemoryDebug: payload.memoryDebugEnabled ? postMemoryDebug : undefined,
    inputName,
    sourceCacheKey: payload.sourceCacheKey,
    baseFilter: withShadowDarkening(baseFilter, payload.shadowDarkening),
    isStillImage: payload.isStillImage,
    gifFps: payload.gifFps,
    minGifFps: payload.minGifFps,
    disableOptimizations: payload.disableOptimizations,
    maxGifKb: payload.maxGifKb,
    targetGifKb: payload.targetGifKb,
    optimizationMode: payload.optimizationMode,
    enableQualityRecovery: payload.enableQualityRecovery,
    fixedQuality: payload.fixedQuality,
    fixedQualityCandidates: payload.fixedQualityCandidates,
    fixedQualityMaxKb: payload.fixedQualityMaxKb,
    standardRetriesEnabled: payload.standardRetriesEnabled,
    retryAllowFpsDrop: payload.retryAllowFpsDrop,
    retryAllowQualityDrop: payload.retryAllowQualityDrop,
    lossyOversize: payload.lossyOversize,
    lossyLevel: payload.lossyLevel,
    lossyMaxAttempts: payload.lossyMaxAttempts,
    startOffsetSec: payload.startOffsetSec ?? 0,
    alpha: payload.alpha,
    inputDecoder: payload.inputDecoder,
    requestId,
    frameCache,
  }
}

/** Encodes one output: still images keep their format, everything else goes through gifski. */
async function encodeOutput(
  requestId: string,
  payload: ConvertPayload,
  inputName: string,
  presetFilter: string,
) {
  // The user's crop/trim runs first, so the preset geometry sees the edited frame.
  const chain = payload.sourceFilter ? `${payload.sourceFilter},${presetFilter}` : presetFilter
  // RGBA from the start, so scaling keeps the alpha and transparent letterbox bars stay transparent.
  const baseFilter = payload.alpha === 'keep' ? `format=rgba,${chain}` : chain
  if (payload.isStillImage && payload.stillFormat && payload.stillFormat !== 'gif') {
    const still = await encodeStillImage({
      ffmpeg,
      ffmpegLogBuffer,
      postProgress,
      watchCore: coreMonitor.watch,
      requestId,
      inputName,
      baseFilter,
      alpha: payload.alpha,
      inputDecoder: payload.inputDecoder,
      format: payload.stillFormat,
      maxKb: payload.maxGifKb,
      disableOptimizations: payload.disableOptimizations,
    })
    return { ...still, extension: still.format }
  }
  const best = await searchBestEncode(buildSearchOptions(requestId, payload, inputName, baseFilter))
  return { ...best, extension: 'gif' }
}

function postMemfsInputDebug(requestId: string, inputName: string, bytes: number): void {
  postMemoryDebug(requestId, {
    bucket: 'worker-memfs-input',
    label: 'Source bytes written into worker MEMFS',
    bytes,
    kind: 'retained',
    stage: 'convert',
    requestId,
    retainedKey: `memfs-input:${requestId}`,
    detail: inputName,
  })
}

function clearFrameCache(requestId: string, memoryDebugEnabled?: boolean): void {
  frameCache.clear()
  if (memoryDebugEnabled) {
    postMemoryDebug(requestId, {
      bucket: 'frame-cache-retained',
      label: 'Decoded frame cache cleared in worker',
      bytes: 0,
      kind: 'retained',
      stage: 'cleanup',
      requestId,
      retainedKey: 'frame-cache',
      itemCount: 0,
      detail: '0 frame(s) retained',
    })
  }
}

async function runConvertPart(requestId: string, payload: ConvertPartPayload): Promise<WorkerArtifactData> {
  const inputName = `${requestId}.${extensionOf(payload.fileName)}`
  ffmpegLogBuffer.length = 0
  postProgress(
    requestId,
    'convert',
    `Part ${payload.partIndex + 1}/${payload.parts}: preparing input...`,
  )
  const inputBytes = payload.fileBytes.byteLength
  await ffmpeg.writeFile(inputName, payload.fileBytes)
  if (payload.memoryDebugEnabled) {
    postMemfsInputDebug(requestId, inputName, inputBytes)
  }

  try {
    const geometry = buildPartGeometry(payload)
    const best = await encodeOutput(requestId, payload, inputName, geometry.baseFilter)

    const columns = Math.max(1, Math.floor(payload.splitColumns ?? payload.parts))
    const rows = Math.max(1, Math.floor(payload.splitRows ?? 1))
    const columnIndex = payload.partIndex % columns
    const rowIndex = Math.floor(payload.partIndex / columns)
    const outputName = rows > 1
      ? `${sourceBaseName(payload.fileName)}_row_${String(rowIndex + 1).padStart(2, '0')}_part_${String(columnIndex + 1).padStart(2, '0')}.${best.extension}`
      : `${sourceBaseName(payload.fileName)}_part_${String(payload.partIndex + 1).padStart(2, '0')}.${best.extension}`

    return {
      name: outputName,
      fileBytes: best.bytes,
      sizeKb: best.sizeKb,
      width: geometry.outputWidth,
      height: geometry.targetHeight,
      status: best.status,
      finalFps: best.finalFps,
      finalQuality: best.finalQuality,
    }
  } finally {
    await safeDelete(ffmpeg, inputName)
    if (payload.memoryDebugEnabled) {
      postMemfsInputDebug(requestId, inputName, 0)
    }
  }
}

async function runConvertFeatured(
  requestId: string,
  payload: ConvertFeaturedPayload,
): Promise<WorkerArtifactData> {
  const inputName = `${requestId}.${extensionOf(payload.fileName)}`
  ffmpegLogBuffer.length = 0
  postProgress(requestId, 'convert', 'Featured: preparing input...')
  const inputBytes = payload.fileBytes.byteLength
  await ffmpeg.writeFile(inputName, payload.fileBytes)
  if (payload.memoryDebugEnabled) {
    postMemfsInputDebug(requestId, inputName, inputBytes)
  }

  try {
    const geometry = buildFeaturedGeometry(payload)
    const best = await encodeOutput(requestId, payload, inputName, geometry.baseFilter)

    return {
      name: `${sourceBaseName(payload.fileName)}_featured.${best.extension}`,
      fileBytes: best.bytes,
      sizeKb: best.sizeKb,
      width: geometry.width,
      height: geometry.height,
      status: best.status,
      finalFps: best.finalFps,
      finalQuality: best.finalQuality,
    }
  } finally {
    await safeDelete(ffmpeg, inputName)
    if (payload.memoryDebugEnabled) {
      postMemfsInputDebug(requestId, inputName, 0)
    }
  }
}

async function runConvertGuide(
  requestId: string,
  payload: ConvertGuidePayload,
): Promise<WorkerArtifactData> {
  const inputName = `${requestId}.${extensionOf(payload.fileName)}`
  ffmpegLogBuffer.length = 0
  postProgress(requestId, 'convert', 'Guide: preparing input...')
  const inputBytes = payload.fileBytes.byteLength
  await ffmpeg.writeFile(inputName, payload.fileBytes)
  if (payload.memoryDebugEnabled) {
    postMemfsInputDebug(requestId, inputName, inputBytes)
  }

  try {
    const geometry = buildGuideGeometry(payload)
    const best = await encodeOutput(requestId, payload, inputName, geometry.baseFilter)

    return {
      name: `${sourceBaseName(payload.fileName)}_guide.${best.extension}`,
      fileBytes: best.bytes,
      sizeKb: best.sizeKb,
      width: geometry.width,
      height: geometry.height,
      status: best.status,
      finalFps: best.finalFps,
      finalQuality: best.finalQuality,
    }
  } finally {
    await safeDelete(ffmpeg, inputName)
    if (payload.memoryDebugEnabled) {
      postMemfsInputDebug(requestId, inputName, 0)
    }
  }
}

self.onmessage = async (event: MessageEvent<AnyWorkerRequest>) => {
  const request = event.data
  currentRequestId = request.id

  try {
    if (request.command === 'clearFrameCache') {
      clearFrameCache(request.id, request.payload.memoryDebugEnabled)
      postResult(request.id, request.command, { cleared: true })
      return
    }

    await ensureLoaded(request.id, request.command === 'convertSplit')

    if (request.command === 'init') {
      postResult(request.id, request.command, { initialized: true })
      return
    }


    if (request.command === 'probe') {
      const data = await runProbe(ffmpeg, request.id, request.payload, ffmpegLogBuffer, coreMonitor.watch)
      postResult(request.id, request.command, data)
      return
    }

    if (request.command === 'convertSplit') {
      try {
        const data=await encodeGifBatch(ffmpeg,request.id,request.payload,postProgress,ffmpegLogBuffer, multiThreaded ? Math.min(4, self.navigator.hardwareConcurrency) : 1)
        postResult(request.id,request.command,data)
      } finally { resetFfmpegCore() }
      return
    }

    if (request.command === 'convertPart') {
      const data = await runConvertPart(request.id, request.payload)
      postResult(request.id, request.command, data)
      return
    }

    if (request.command === 'convertFeatured') {
      const data = await runConvertFeatured(request.id, request.payload)
      postResult(request.id, request.command, data)
      return
    }

    if (request.command === 'convertGuide') {
      const data = await runConvertGuide(request.id, request.payload)
      postResult(request.id, request.command, data)
    }
  } catch (error) {
    let message = error instanceof Error ? error.message : String(error)
    if (coreMonitor.failed) {
      resetFfmpegCore()
      message += '\n\nThe ffmpeg engine crashed and will be reloaded for the next task.'
    }
    // gifski-wasm caches its wasm instance for the worker's lifetime and cannot be reloaded
    // in place, so a gifski crash asks the pool to replace the whole worker.
    const fatal = isGifskiRuntimeBroken()
    if (fatal) {
      message += '\n\nThe gifski encoder crashed; this worker will be restarted.'
    }
    const reason = error instanceof GifskiLoadError ? 'gifski-load-failed' : undefined
    postError(request.id, request.command, message, { fatal, reason })
  } finally {
    currentRequestId = ''
  }
}
