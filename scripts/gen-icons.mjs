// Generates the PWA icon set without any image dependency: raw RGBA pixels
// encoded as PNG via node:zlib. Rerun with `npm run gen:icons`.
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = dirname(dirname(fileURLToPath(import.meta.url)))

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const clamp01 = (v) => Math.max(0, Math.min(1, v))
// Anti-aliased coverage of pixel center (px, py) inside rect [x0,x1]x[y0,y1].
const rectCov = (px, py, x0, x1, y0, y1) =>
  clamp01(Math.min(px - x0, x1 - px) + 0.5) * clamp01(Math.min(py - y0, y1 - py) + 0.5)

const TOP = [0x6a, 0x6d, 0xe0]
const BOTTOM = [0x40, 0x43, 0xae]
const GOLD = [0xe3, 0xb8, 0x6a]

function drawIcon(size, { rounded, glyphScale, opaque }) {
  const rgba = Buffer.alloc(size * size * 4)
  const radius = size * 0.2237
  // Glyph geometry in canvas fractions, shrunk toward center by glyphScale.
  const g = (v) => size * (0.5 + (v - 0.5) * glyphScale)
  const stem = { x0: g(0.3), x1: g(0.45), y0: g(0.2), y1: g(0.8) }
  const foot = { x0: g(0.3), x1: g(0.62), y0: g(0.655), y1: g(0.8) }
  const dot = { x0: g(0.68), x1: g(0.8), y0: g(0.655), y1: g(0.8) }

  for (let y = 0; y < size; y++) {
    const t = y / (size - 1)
    const bg = TOP.map((c, i) => Math.round(c + (BOTTOM[i] - c) * t))
    for (let x = 0; x < size; x++) {
      const px = x + 0.5
      const py = y + 0.5
      let alpha = 1
      if (rounded) {
        const cx = px < radius ? radius : px > size - radius ? size - radius : px
        const cy = py < radius ? radius : py > size - radius ? size - radius : py
        const d = Math.hypot(px - cx, py - cy)
        alpha = clamp01(radius - d + 0.5)
      }
      const white = clamp01(
        rectCov(px, py, stem.x0, stem.x1, stem.y0, stem.y1) +
          rectCov(px, py, foot.x0, foot.x1, foot.y0, foot.y1),
      )
      const gold = rectCov(px, py, dot.x0, dot.x1, dot.y0, dot.y1)
      const o = (y * size + x) * 4
      for (let i = 0; i < 3; i++) {
        const glyphed = bg[i] + (255 - bg[i]) * white + (GOLD[i] - bg[i]) * gold
        rgba[o + i] = Math.round(glyphed * (opaque ? 1 : alpha) + (opaque ? 0 : 0))
      }
      rgba[o + 3] = opaque ? 255 : Math.round(alpha * 255)
    }
  }
  return encodePng(size, rgba)
}

mkdirSync(join(appDir, 'public/icons'), { recursive: true })
writeFileSync(
  join(appDir, 'public/icons/icon-192.png'),
  drawIcon(192, { rounded: true, glyphScale: 1, opaque: false }),
)
writeFileSync(
  join(appDir, 'public/icons/icon-512.png'),
  drawIcon(512, { rounded: true, glyphScale: 1, opaque: false }),
)
writeFileSync(
  join(appDir, 'public/icons/icon-maskable-512.png'),
  drawIcon(512, { rounded: false, glyphScale: 0.72, opaque: true }),
)
writeFileSync(
  join(appDir, 'public/apple-touch-icon.png'),
  drawIcon(180, { rounded: false, glyphScale: 1, opaque: true }),
)
console.log('icons written: 192, 512, maskable-512, apple-touch-180')
