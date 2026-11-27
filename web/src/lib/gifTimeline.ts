export interface GifTimeline { width: number; height: number; loop: number | null; delays: number[]; durationCs: number }
export function inspectGif(b: Uint8Array): GifTimeline {
  let o = 0
  const take = (n: number) => { if (n < 0 || o + n > b.length) throw Error('Truncated GIF'); const start = o; o += n; return b.subarray(start, o) }
  const byte = () => take(1)[0], word = () => { const v = take(2); return v[0] + v[1] * 256 }
  const text = (n: number) => String.fromCharCode(...take(n))
  if (!/^GIF8[79]a$/.test(text(6))) throw Error('Invalid GIF signature')
  const width = word(), height = word(), packed = byte(); take(2)
  if (packed & 128) take(3 * 2 ** ((packed & 7) + 1))
  let loop: number | null = null, pending = 0
  const delays: number[] = []
  const blocks = () => { const out: Uint8Array[] = []; for (;;) { const size = byte(); if (!size) return out; out.push(take(size)) } }
  while (o < b.length) {
    const marker = byte()
    if (marker === 0x3b) return { width, height, loop, delays, durationCs: delays.reduce((a, n) => a + n, 0) }
    if (marker === 0x21) {
      const label = byte()
      if (label === 0xf9) { if (byte() !== 4) throw Error('Invalid GIF control'); byte(); pending = word(); byte(); if (byte()) throw Error('Invalid GIF terminator') }
      else if (label === 0xff) { const name = text(byte()), data = blocks(); if (name === 'NETSCAPE2.0' && data[0]?.length === 3 && data[0][0] === 1) loop = data[0][1] + data[0][2] * 256 }
      else blocks()
    } else if (marker === 0x2c) {
      take(8); const local = byte(); if (local & 128) take(3 * 2 ** ((local & 7) + 1)); byte(); blocks(); delays.push(pending); pending = 0
    } else throw Error('Invalid GIF block')
  }
  throw Error('Missing GIF trailer')
}
