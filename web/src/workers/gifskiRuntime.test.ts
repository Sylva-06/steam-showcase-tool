// A failed gifski download must not be cached: the next call downloads again.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const init = vi.fn<(path: string) => Promise<void>>()
const encodeMock = vi.hoisted(() => vi.fn())
vi.mock('gifski-wasm', () => ({ default: encodeMock, init: (path: string) => init(path) }))

describe('ensureGifskiRuntimeLoaded', () => {
  beforeEach(() => {
    vi.resetModules()
    init.mockReset()
    encodeMock.mockReset()
  })

  it('wraps a load failure in GifskiLoadError', async () => {
    init.mockRejectedValueOnce(new Error('404 Not Found'))
    const { ensureGifskiRuntimeLoaded, GifskiLoadError } = await import('./gifskiRuntime')

    const failure = ensureGifskiRuntimeLoaded()

    await expect(failure).rejects.toBeInstanceOf(GifskiLoadError)
    await expect(failure).rejects.toThrow('gifski failed to load: 404 Not Found')
  })

  it('retries the download after a failure', async () => {
    init.mockRejectedValueOnce(new Error('network error')).mockResolvedValueOnce(undefined)
    const { ensureGifskiRuntimeLoaded } = await import('./gifskiRuntime')

    await expect(ensureGifskiRuntimeLoaded()).rejects.toThrow('gifski failed to load: network error')
    await expect(ensureGifskiRuntimeLoaded()).resolves.toBeUndefined()
    expect(init).toHaveBeenCalledTimes(2)
  })

  it('loads only once after a success', async () => {
    init.mockResolvedValue(undefined)
    const { ensureGifskiRuntimeLoaded } = await import('./gifskiRuntime')

    await ensureGifskiRuntimeLoaded()
    await ensureGifskiRuntimeLoaded()
    expect(init).toHaveBeenCalledTimes(1)
  })

  it('preserves the requested tall GIF dimensions and rejects a silently resized output', async () => {
    init.mockResolvedValue(undefined)
    const { encodeWithGifski } = await import('./gifskiRuntime')
    const header = new Uint8Array([71, 73, 70, 56, 57, 97, 238, 2, 9, 7]) // 750 × 1801
    encodeMock.mockResolvedValueOnce(header)
    const options = { frames: [new Uint8Array(4)], width: 750, height: 1801, fps: 15, quality: 90 }
    await expect(encodeWithGifski(options)).resolves.toEqual(header)
    expect(encodeMock).toHaveBeenCalledWith(expect.objectContaining({ resizeWidth: 750, resizeHeight: 1801 }))
    encodeMock.mockResolvedValueOnce(new Uint8Array([71, 73, 70, 56, 57, 97, 119, 1, 132, 3])) // 375 × 900
    await expect(encodeWithGifski(options)).rejects.toThrow('different size than requested')
  })
})
