import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVideoCutPainter, startVideoCutPlayback } from './videoCutPlayback'
import type { CutLayout } from './cutPreview'

afterEach(() => vi.restoreAllMocks())

describe('video cut painting', () => {
  it('scales a 4K source once and copies all fifteen pieces from that same frame', () => {
    const contexts: { drawImage: ReturnType<typeof vi.fn>; clearRect: ReturnType<typeof vi.fn>; fillRect: ReturnType<typeof vi.fn>; fillStyle: string }[] = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      const context = { drawImage: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: '' }
      contexts.push(context)
      return context as unknown as CanvasRenderingContext2D
    })
    const video = document.createElement('video')
    Object.defineProperties(video, { readyState: { value: 2 }, videoWidth: { value: 4096 }, videoHeight: { value: 2160 } })
    const pieces = Array.from({ length: 15 }, (_, i) => ({ index: i, x: i % 5 * 150, y: Math.floor(i / 5) * 132, width: 150, height: 132 }))
    const layout: CutLayout = { frameWidth: 750, frameHeight: 396, media: { x: 0, y: 0, scaledWidth: 750, scaledHeight: 396 }, pieces }
    const canvases = pieces.map(piece => { const canvas = document.createElement('canvas'); canvas.width = piece.width; canvas.height = piece.height; return canvas })
    createVideoCutPainter(video, canvases, layout, null, true)()
    expect(contexts[0].drawImage).toHaveBeenCalledExactlyOnceWith(video, 0, 0, 4096, 2160, 0, 0, 750, 396)
    expect(contexts[0].fillRect).toHaveBeenCalledWith(0, 0, 750, 396)
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]
      expect(contexts[i + 1].drawImage).toHaveBeenCalledExactlyOnceWith(expect.any(HTMLCanvasElement), piece.x, piece.y, 150, 132, 0, 0, 150, 132)
    }
  })

  it('preserves guide cropping and transparent letterboxes without allocating the invisible frame', () => {
    const context = { drawImage: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn() }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    const video = document.createElement('video')
    Object.defineProperties(video, { readyState: { value: 2 }, videoWidth: { value: 4096 }, videoHeight: { value: 2160 } })
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 195
    const layout: CutLayout = { frameWidth: 100000, frameHeight: 195, media: { x: 0, y: 0, scaledWidth: 100000, scaledHeight: 195 }, pieces: [{ index: 0, x: 49902, y: 0, width: 195, height: 195 }] }
    createVideoCutPainter(video, [canvas], layout, { x: 16, y: 32, width: 2000, height: 1000 }, false)()
    expect(context.drawImage).toHaveBeenNthCalledWith(1, video, 16, 32, 2000, 1000, -49902, 0, 100000, 195)
    const intermediate = context.drawImage.mock.calls[1][0] as HTMLCanvasElement
    expect([intermediate.width, intermediate.height]).toEqual([195, 195])
    expect(context.fillRect).not.toHaveBeenCalled()
  })
})

describe('video frame scheduling', () => {
  it('paints each 24 FPS frame once, caps 60 FPS at 30 and cancels on cleanup', () => {
    const video = document.createElement('video')
    let callback: VideoFrameRequestCallback = () => {}
    let id = 0
    video.requestVideoFrameCallback = vi.fn(next => { callback = next; return ++id })
    video.cancelVideoFrameCallback = vi.fn()
    const paint = vi.fn(), stop = startVideoCutPlayback(video, paint)
    paint.mockClear()
    for (let i = 0; i < 24; i++) callback(i * 1000 / 24, { mediaTime: i / 24 } as VideoFrameCallbackMetadata)
    expect(paint).toHaveBeenCalledTimes(24)
    paint.mockClear()
    video.dispatchEvent(new Event('seeked'))
    expect(paint).toHaveBeenCalledOnce()
    paint.mockClear()
    for (let i = 0; i < 60; i++) callback(i * 1000 / 60, { mediaTime: i / 60 } as VideoFrameCallbackMetadata)
    expect(paint).toHaveBeenCalledTimes(30)
    stop()
    expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(id)
    paint.mockClear()
    callback(2000, { mediaTime: 2 } as VideoFrameCallbackMetadata)
    video.dispatchEvent(new Event('seeked'))
    expect(paint).not.toHaveBeenCalled()
  })
})
