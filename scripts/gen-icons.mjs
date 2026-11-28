import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'resources')

/* ---------- minimal PNG writer (RGBA, 8 bit) ---------- */

const crcTable = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buffer) {
  let c = -1
  for (let i = 0; i < buffer.length; i += 1) c = crcTable[(c ^ buffer[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBuffer = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])))
  return Buffer.concat([length, typeBuffer, data, crc])
}

function encodePng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

/* ---------- drawing helpers (3x3 supersampled coverage) ---------- */

function insideRoundedRect(px, py, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  const cx = Math.min(Math.max(px, x + radius), x + w - radius)
  const cy = Math.min(Math.max(py, y + radius), y + h - radius)
  const dx = px - cx
  const dy = py - cy
  return dx * dx + dy * dy <= radius * radius
}

function paint(size, shape) {
  const data = Buffer.alloc(size * size * 4)
  const samples = 3
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples
          const py = y + (sy + 0.5) / samples
          const hit = shape(px, py)
          if (hit) {
            r += hit[0]
            g += hit[1]
            b += hit[2]
            a += hit[3]
          }
        }
      }
      const total = samples * samples
      const index = (y * size + x) * 4
      const alpha = a / total
      if (alpha > 0) {
        data[index] = Math.round(r / (a / 255) / total) || 0
        data[index + 1] = Math.round(g / (a / 255) / total) || 0
        data[index + 2] = Math.round(b / (a / 255) / total) || 0
      }
      data[index + 3] = Math.round(alpha)
    }
  }
  return data
}

function bars(size, color, heightRatios, barWidth, gap, radius) {
  const count = heightRatios.length
  const totalWidth = count * barWidth + (count - 1) * gap
  const startX = (size - totalWidth) / 2
  return (px, py) => {
    for (let i = 0; i < count; i += 1) {
      const h = heightRatios[i] * size
      const x = startX + i * (barWidth + gap)
      const y = (size - h) / 2
      if (insideRoundedRect(px, py, x, y, barWidth, h, radius)) return color
    }
    return null
  }
}

function combine(...shapes) {
  return (px, py) => {
    for (const shape of shapes) {
      const hit = shape(px, py)
      if (hit) return hit
    }
    return null
  }
}

function roundedSquare(size, margin, radius, color) {
  return (px, py) => (insideRoundedRect(px, py, margin, margin, size - margin * 2, size - margin * 2, radius) ? color : null)
}

/* ---------- assets ---------- */

mkdirSync(out, { recursive: true })

const BLACK = [0, 0, 0, 255]
const WHITE = [255, 255, 255, 255]
const INK = [16, 17, 21, 255]
const RATIOS = [0.34, 0.62, 0.92, 0.62, 0.34]

function trayArt(size, color) {
  // Bar geometry scales with the canvas so 16px and 32px stay identical.
  const scale = size / 32
  return bars(size, color, RATIOS, 3.2 * scale, 2.6 * scale, 1.6 * scale)
}

// macOS menu bar template image (black + alpha) with a retina @2x sibling.
writeFileSync(join(out, 'trayTemplate.png'), encodePng(16, 16, paint(16, trayArt(16, BLACK))))
writeFileSync(
  join(out, 'trayTemplate@2x.png'),
  encodePng(32, 32, paint(32, trayArt(32, BLACK)))
)

// Windows tray icon: light bars so it reads on a dark taskbar.
writeFileSync(join(out, 'tray.png'), encodePng(32, 32, paint(32, trayArt(32, WHITE))))
writeFileSync(join(out, 'tray@2x.png'), encodePng(64, 64, paint(64, trayArt(64, WHITE))))

// Application icon (electron-builder converts this to .icns/.ico).
// 1024px so macOS gets all Retina sizes in the .icns.
const APP_ICON_SIZE = 1024
writeFileSync(
  join(out, 'icon.png'),
  encodePng(
    APP_ICON_SIZE,
    APP_ICON_SIZE,
    paint(
      APP_ICON_SIZE,
      combine(
        roundedSquare(APP_ICON_SIZE, 40, 232, INK),
        bars(
          APP_ICON_SIZE,
          WHITE,
          [0.3, 0.56, 0.86, 0.56, 0.3],
          68,
          56,
          28
        )
      )
    )
  )
)

console.log('icons written to resources/')
