import type { CutLayout } from './cutPreview'
import type { CropRect } from './sourceEdit'

/** Scale the decoded frame once, then copy each piece without scaling it again. */
export function createVideoCutPainter(
  video: HTMLVideoElement,
  canvases: HTMLCanvasElement[],
  layout: CutLayout,
  crop: CropRect | null,
  black: boolean,
): () => void {
  // Guides show a small crop of a potentially very wide frame; allocate only visible pieces.
  const left = Math.min(...layout.pieces.map(piece => piece.x))
  const top = Math.min(...layout.pieces.map(piece => piece.y))
  const width = Math.max(...layout.pieces.map(piece => piece.x + piece.width)) - left
  const height = Math.max(...layout.pieces.map(piece => piece.y + piece.height)) - top
  const frame = document.createElement('canvas')
  frame.width = width
  frame.height = height
  const context = frame.getContext('2d')!
  const targets = canvases.map((canvas, index) => ({ canvas, context: canvas.getContext('2d')!, piece: layout.pieces[index] }))
  return () => {
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
    context.clearRect(0, 0, width, height)
    if (black) {
      context.fillStyle = '#000'
      context.fillRect(0, 0, width, height)
    }
    context.drawImage(video, crop?.x ?? 0, crop?.y ?? 0, crop?.width ?? video.videoWidth, crop?.height ?? video.videoHeight,
      layout.media.x - left, layout.media.y - top, layout.media.scaledWidth, layout.media.scaledHeight)
    for (const { canvas, context: target, piece } of targets) {
      target.clearRect(0, 0, canvas.width, canvas.height)
      target.drawImage(frame, piece.x - left, piece.y - top, piece.width, piece.height, 0, 0, canvas.width, canvas.height)
    }
  }
}

/** Electron's video-frame callback follows decoded frames instead of an independent display clock. */
export function startVideoCutPlayback(video: HTMLVideoElement, paint: () => void): () => void {
  let handle = 0
  let bucket = -1
  let stopped = false
  const redraw = () => {
    bucket = -1
    if (!document.hidden) paint()
  }
  const next: VideoFrameRequestCallback = (_now, metadata) => {
    if (stopped) return
    // Keep 24/25/30 FPS sources on every frame; cap high-FPS previews at 30 FPS.
    const current = Math.floor(metadata.mediaTime * 30 + 0.001)
    if (!document.hidden && current !== bucket) {
      paint()
      bucket = current
    }
    handle = video.requestVideoFrameCallback(next)
  }
  redraw()
  handle = video.requestVideoFrameCallback(next)
  video.addEventListener('loadeddata', redraw)
  video.addEventListener('seeked', redraw)
  document.addEventListener('visibilitychange', redraw)
  return () => {
    stopped = true
    video.cancelVideoFrameCallback(handle)
    video.removeEventListener('loadeddata', redraw)
    video.removeEventListener('seeked', redraw)
    document.removeEventListener('visibilitychange', redraw)
  }
}
