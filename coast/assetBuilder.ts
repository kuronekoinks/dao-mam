import { sun, deep, olive, dirt, sand, sea, alpha } from './palette'
import { random, clamp } from './noise'

export type Group = 'GND' | 'TRN' | 'WTR' | 'VEG' | 'MIC'
export type Sprite = {
  id: string
  family: string
  group: Group
  variant: string
  w: number
  h: number
  anchor: 'bottom-center'
  canvas: HTMLCanvasElement
  pixels: Uint32Array
}
export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return ctx
}

// Only this module paints original pixels. No vector paths or interpolated edges.
class Pen {
  pixels: Uint32Array
  constructor(
    readonly w: number,
    readonly h: number,
    readonly repeat = false
  ) {
    this.pixels = new Uint32Array(w * h)
  }
  dot(x: number, y: number, c: number) {
    x = Math.round(x)
    y = Math.round(y)
    if (this.repeat) {
      x = (x + this.w) % this.w
      y = (y + this.h) % this.h
    }
    if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.pixels[x + y * this.w] = c
  }
  line(x: number, y: number, dx: number, dy: number, c: number) {
    const n = Math.ceil(Math.max(1, Math.abs(dx), Math.abs(dy)))
    for (let i = 0; i <= n; i++) this.dot(x + (i * dx) / n, y + (i * dy) / n, c)
  }
  oval(x: number, y: number, rx: number, ry: number, c: number) {
    for (let j = -Math.floor(ry); j <= ry; j++) {
      const r = Math.floor(rx * Math.sqrt(1 - (j * j) / (ry * ry)))
      this.line(x - r, y + j, r * 2, 0, c)
    }
  }
}
export class Registry {
  readonly families = new Map<string, Sprite[]>()
  readonly all: Sprite[] = []
  add(family: string, p: Pen, tag?: string) {
    const list = this.families.get(family) ?? []
    const variant = tag ?? String(list.length + 1).padStart(2, '0')
    const id = family + '_' + variant
    const ctx = surface(p.w, p.h)
    const image = ctx.createImageData(p.w, p.h)
    new Uint32Array(image.data.buffer).set(p.pixels)
    ctx.putImageData(image, 0, 0)
    const group = (family.startsWith('ELV') ? 'TRN' : family.slice(0, 3)) as Group
    const sprite: Sprite = {
      id,
      family,
      group,
      variant,
      w: p.w,
      h: p.h,
      anchor: 'bottom-center',
      canvas: ctx.canvas,
      pixels: p.pixels,
    }
    list.push(sprite)
    this.families.set(family, list)
    this.all.push(sprite)
    return sprite
  }
  get(family: string) {
    const list = this.families.get(family)
    if (!list) throw new Error('Thiếu sprite ' + family)
    return list
  }
}
type Rand = () => number
function tuft(p: Pen, x: number, y: number, h: number, c: number[], r: Rand, leaves = 3) {
  const lean = r() * 1.4
  for (let k = 0; k < leaves; k++) {
    const a = k - (leaves - 1) / 2
    const l = Math.max(1, Math.round(h * (0.62 + r() * 0.38) - Math.abs(a) * 0.5))
    const dx = lean + a * l * 0.57
    const u = x + a * 0.8
    p.line(u + 1, y + 1, dx, -l, c[2])
    p.line(u, y, dx, -l, c[1])
    p.line(u + dx * 0.45 - 0.3, y - l * 0.45, dx * 0.55, -l * 0.55, c[0])
  }
}
export const groundNames = [
  'GRASS_SUNLIT',
  'GRASS_DENSE',
  'GRASS_DEEP',
  'GRASS_OLIVE',
  'DIRT_WARM',
  'DIRT_MOIST',
  'SAND_DRY',
  'SAND_WET',
]
function grounds(a: Registry, r: Rand) {
  const colors = [
    sun,
    [sun[0], sun[1], sun[2], deep[2]],
    deep,
    olive,
    dirt,
    dirt.slice(1),
    sand,
    sand.slice(1),
  ]
  groundNames.forEach((name, type) => {
    const c = colors[type]
    for (let k = 0; k < [4, 3, 3, 2, 3, 2, 3, 2][type]; k++) {
      const p = new Pen(32, 32, true)
      if (type < 4) {
        p.pixels.fill(type === 2 ? deep[0] : c[1])
        const s = type === 2 ? [sun[1], deep[0], deep[1]] : c
        for (let j = 0; j < 18; j++) {
          const x = r() * 32,
            y = r() * 32
          const tone = r() < 0.57 ? s[0] : s[2]
          p.oval(x, y, 1 + r() * 2.6, 1.5, tone)
          p.line(x + 1, y - 1, 1, -1, tone)
        }
        for (let j = 0; j < (type === 1 ? 47 : 26); j++) {
          const x = r() * 32,
            y = r() * 32
          tuft(p, x, y, type === 1 ? 3 + r() * 2 : 1 + r() * 2, s, r, 2 + Math.floor(r() * 2))
        }
      } else {
        const dry = type === 6
        p.pixels.fill(dry || type === 4 ? c[0] : type === 7 ? sand[3] : c[1])
        for (let j = 0; j < 13; j++) {
          const x = r() * 32,
            y = r() * 32
          const tone = dry
            ? sand[1]
            : type === 4
              ? c[1]
              : type === 7
                ? r() < 0.9
                  ? sand[2]
                  : sand[4]
                : r() < 0.55
                  ? c[0]
                  : c[2]
          const w = 2 + r() * 5
          p.oval(x, y, w, 1 + r() * (dry ? 1 : 2.2), tone)
          p.line(x - w, y + 1, w, -1, tone)
          p.line(x + 1, y - 2, w * 0.72, -1, tone)
        }
        for (let j = 0; j < 12; j++)
          p.line(r() * 32, r() * 32, r() * 2, 0, dry ? sand[1] : c[r() < 0.6 ? 0 : 2])
      }
      a.add('GND_' + name, p)
    }
  })
}

// Distance is positive in turf. One open edge, convex quarter circle or concave
// quarter circle is rotated into the four compass positions. The map samples
// these canonical curves in surface coordinates, including the corner pixels.
export const orientations = [
  'S',
  'W',
  'N',
  'E',
  'OUT_SE',
  'OUT_SW',
  'OUT_NW',
  'OUT_NE',
  'IN_SE',
  'IN_SW',
  'IN_NW',
  'IN_NE',
]
export function edgeDistance(x: number, y: number, shape: number) {
  if (!shape) return 15 - y
  return shape === 1 ? 23 - Math.hypot(x - 2, y - 2) : Math.hypot(29 - x, 29 - y) - 19
}
function edges(a: Registry, r: Rand) {
  for (const isSand of [true, false]) {
    const base = isSand ? sand : dirt,
      shade = isSand ? olive : sun
    for (let k = 0; k < 12; k++) {
      const shape = k >> 2
      const p = new Pen(32, 32)
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          const d = edgeDistance(x, y, shape)
          let u = x,
            v = y
          for (let q = 0; q < (k & 3); q++) [u, v] = [31 - v, u]
          const t = shape ? x - y : x
          const j = Math.sin(t * 2.1) * 0.85 + Math.sin(t * 0.74) * 0.55
          const h = d + j + (r() - 0.5) * 1.7
          if (h < -2.5 || h > 4.5) continue
          const col =
            h < -1.2 ? base[2] : h < 0 ? sun[3] : h < 1 ? shade[2] : r() < 0.48 ? shade[0] : shade[1]
          p.dot(u, v, col)
        }
      // Thin tapered tips project over the cut.
      for (let i = 0; i < 26; i++) {
        const t = (r() * Math.PI) / 2
        let x = shape === 0 ? i * 1.25 : shape === 1 ? 2 + 23 * Math.cos(t) : 29 - 19 * Math.cos(t)
        let y = shape === 0 ? 15 : shape === 1 ? 2 + 23 * Math.sin(t) : 29 - 19 * Math.sin(t)
        for (let q = 0; q < (k & 3); q++) [x, y] = [31 - y, x]
        const len = r() * 3 + 1
        p.line(x + 1, y, 1, -len, shade[2])
        p.line(x, y, 1, -len, shade[0])
      }
      a.add('TRN_GRASS_TO_' + (isSand ? 'SAND' : 'DIRT'), p, orientations[k])
    }
    for (let k = 0; k < 3; k++) {
      const p = new Pen(32, 36)
      for (let x = 0; x < 32; x++) {
        const height = 4 + Math.floor(r() * 3)
        const edge = 21 + Math.round(Math.sin(x * 1.4 + k) * 0.75 + r())
        const bottom = 21 + height
        p.line(x, bottom + 1, 0, 1, isSand ? sand[2] : dirt[2])
        p.line(x, edge, 0, bottom - edge, dirt[3])
        if (r() < 0.8) p.line(x, edge, 0, Math.max(0, bottom - edge - 1), r() < 0.7 ? dirt[2] : dirt[1])
        p.line(x, edge - 6, 0, 6, shade[2])
        p.line(x, edge - 6, 0, 4, shade[1])
        p.dot(x, edge, sun[3])
      }
      for (let i = 0; i < 21; i++) {
        const y = 19 + r() * 3,
          x = r() * 32
        p.line(x, y + 1, 0, -3, shade[2])
        p.line(x, y, 1, -3, shade[1])
        p.line(x, y - 2, 1, -2, shade[0])
      }
      a.add('ELV_GRASS_OVERHANG_' + (isSand ? 'SAND' : 'DIRT'), p)
    }
    for (let k = 0; k < 4; k++) {
      const p = new Pen(32, 32)
      for (let x = 0; x < 32; x++)
        for (let y = 0; y < 32; y++) {
          const d = 15 - y + Math.sin(x * 0.38 + k) * 1.7 + Math.sin(x * 0.8 + k)
          const f = d + (r() - 0.5) * (isSand ? 5 : 2)
          if (Math.abs(d) > 5) continue
          if (isSand) p.dot(x, y, f > 1 ? dirt[0] : f > 0 ? sand[2] : sand[1])
          else p.dot(x, y, f > 1 ? sand[1] : f > -1 ? sand[2] : sand[3])
        }
      a.add(isSand ? 'TRN_DIRT_TO_SAND' : 'TRN_SAND_DRY_TO_WET', p)
    }
  }
}

function ocean(a: Registry, rand: Rand) {
  for (const [n, name] of ['WTR_DEEP', 'WTR_MID', 'WTR_SHALLOW'].entries()) {
    const drops = Array.from({ length: 8 }, () => [rand() * 32, rand() * 32, rand() * 6 + 2, rand() * 6])
    for (let f = 0; f < 3; f++) {
      const p = new Pen(32, 32, true)
      p.pixels.fill(sea[n])
      for (let i = 0; i < drops.length; i++) {
        const [x, y, w, t] = drops[i]
        const q = Math.sin(t + (2 * Math.PI * f) / 3)
        const tone = sea[i % 3 === 0 && n > 0 ? n - 1 : n + 1]
        p.line(x + q, y, w + q, -1, tone)
        if (i % 3 === 1) p.line(x + w + 1 + q, y - 1, w * 0.6, 1, tone)
        if (i === 2) p.line(x + 1, y + 1, w * 0.6, 0, tone)
      }
      a.add(name, p, 'F' + f)
    }
  }
  const glass = new Pen(32, 32, true)
  glass.pixels.fill(alpha(sea[3], 0.78))
  for (let i = 0; i < 16; i++)
    glass.line(rand() * 32, rand() * 32, rand() * 6, 0, alpha(sea[3], rand() < 0.5 ? 0.55 : 0.9))
  a.add('WTR_SHORE_TRANSLUCENT', glass, '01')
  // Thin rolling crests with gaps and a lower reflection.
  for (let k = 0; k < 3; k++) {
    const p = new Pen(64, 24),
      r = random(553 + k)
    for (let x = 0; x < 64; x++) {
      const u = x / 64,
        amp = Math.sin(u * Math.PI),
        peak = Math.pow(amp, 7)
      const y = 14 - amp * (k === 2 ? 3 : 5) + Math.sin(u * 10 + k) * 1.35 + (u - 0.5) * (k - 1) * 15
      p.line(x, y + 1, 0, amp * 2, sea[1])
      if (amp > 0.25) p.dot(x, y + 3 + peak * 1.5, sea[2])
      if (r() < amp + 0.14) p.dot(x, y, sea[2])
      if (r() < amp - 0.12) p.dot(x, y - 1, sea[3])
      if (peak > r() * (k === 1 ? 1.6 : 0.84)) p.dot(x, y - 2, sea[5])
      if (peak > 0.78) p.dot(x, y - 2 - r() * 1.5, sea[4])
      if (r() < peak * 0.5) p.dot(x + 1, y - 4 - r() * 2, sea[5])
      if (r() < 0.24) p.line(x, y + 4 + r() * 4, 2, 0, sea[1])
    }
    a.add('WTR_WHITECAP_WAVE', p)
  }
  // Local u is arc length, v is distance across the breaking wave.
  for (let k = 0; k < 4; k++) {
    const p = new Pen(32, 32)
    for (let x = 0; x < 32; x++) {
      const y = 15 + Math.round(0.82 * Math.sin(k + x * 0.39) + 0.26 * Math.sin(x * 1.12))
      const h = Math.sin(k * 3 + x * 0.33) * 1.8 + 2
      p.dot(x, y - 1, sea[5])
      p.dot(x, y, rand() < 0.84 ? sea[4] : sea[5])
      if (rand() < 0.5) p.dot(x, y + 1, sea[5])
      if (h > 1) p.dot(x, y + 1 + rand() * h, sea[5])
      if (rand() < 0.16) p.dot(x, y - 2, sea[4])
      if (k !== 3 && rand() < 0.83) p.dot(x, 19 + h, sea[5])
      if (rand() < 0.28) p.dot(x, 21 + h * 1.5, sea[3])
    }
    a.add('WTR_FOAM_CONTOUR', p)
  }
  for (let k = 0; k < 3; k++) {
    const p = new Pen(32, 32)
    for (let x = 0; x < 32; x++) {
      const y = 14 + Math.sin(k + x * 0.24) * 1.7
      if (rand() < 0.76 - k * 0.13) p.line(x, y, 1, 0, sea[5])
      if (rand() < 0.29) p.dot(x, y + rand() * 4, sea[3])
      if (rand() < 0.15) p.dot(x, y + 5, sea[5])
    }
    a.add('WTR_FOAM_STREAK', p)
  }
}

// Arc from the root to a pointed tip. A narrow lit ridge sits on the left face.
function blade(p: Pen, x: number, y: number, reach: number, h: number, w: number, c: number[]) {
  const seg = Math.ceil((h + Math.abs(reach)) * 1.35)
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const px = x + reach * (0.24 * t + 0.76 * t * t)
    const py = y - h * (1.55 * t - 0.55 * t * t)
    const width = Math.round(w * (1 - t * t))
    const left = px - Math.floor(width * 0.5)
    p.line(left, py, width, 0, c[3])
    if (width > 0) p.line(left, py, width - 1, 0, t < 0.18 ? c[2] : t < 0.56 ? c[1] : c[0])
    if (width > 1 && t > 0.15) p.dot(left, py, t < 0.38 ? c[1] : c[0])
    if (t > 0.92) p.dot(px, py, c[1])
    if (t > 0.63 && t < 0.94 && width > 0) p.dot(left, py, c[0])
  }
}
function foliage(a: Registry, r: Rand) {
  const sizes = [28, 20, 18, 24],
    variants = [3, 4, 3, 3]
  ;['LARGE', 'MEDIUM', 'COASTAL', 'MEADOW_PATCH'].forEach((family, n) => {
    const s = sizes[n]
    for (let k = 0; k < variants[n]; k++) {
      const p = new Pen(s, s)
      const center = (s - 1) / 2
      const coast = n === 2
      const hi = coast || k === 1 ? [olive[0], sun[0], sun[2], deep[2]] : [sun[0], sun[1], deep[1], deep[2]]
      const lo = [sun[1], sun[2], deep[2], deep[3]]
      const count = [13, 10, 7, 17][n]
      const edge = [olive[0], sun[0], sun[1], sun[3]]
      p.oval(center + 1, s - 3, s * 0.43, 2.35, coast ? olive[2] : deep[1])
      p.oval(center + 1, s - 3, s * 0.29, 1.1, deep[2])
      for (let i = 0; i < count; i++) {
        const t = i / count
        const y = s - (t < 0.4 ? 5 : 3)
        const pair = (i >> 1) / Math.floor(count * 0.5)
        const side = i % 2 ? 1 : -1
        const wind = coast ? 0.17 : [0.04, -0.11, 0.09, -0.04][k]
        const h = s * (0.78 + r() * 0.22) * (1 - 0.55 * pair) * (n === 3 ? 0.75 : 1)
        const spread = 0.14 + pair * 0.8 + r() * 0.13
        const x = center + (r() - 0.5) * s * (n === 3 ? 0.56 : 0.24)
        const end = clamp(center + s * (side * spread * 0.48 + wind * (1 - t)), 1, s - 2)
        const height = h * (i === 1 && k === 1 ? 0.68 : 1)
        const color = i === 4 || i === 9 ? edge : i < 3 || (side === 1 && i % 4 === 3) ? lo : hi
        blade(p, x, y, end - x, Math.min(height, y - 1), coast ? 1.3 : 1.55 + r(), color)
      }
      for (let j = 0; j < 4; j++) tuft(p, center - 5 + j * 3, s - 2, 3 + r() * 2, hi, r, 2)
      a.add('VEG_GRASS_' + family, p)
    }
  })
  for (let k = 0; k < 6; k++) {
    const p = new Pen(12, 12)
    const c = k % 2 ? [sun[0], sun[1], sun[2]] : [sun[1], deep[0], deep[1]]
    tuft(p, 5, 10, 3 + (k % 4), c, r, (k % 3) + 1)
    if (k > 2) tuft(p, 8, 9, 3, c, r, 2)
    a.add('MIC_GRASS_SPRIGS', p)
  }
  for (let k = 0; k < 4; k++) {
    const p = new Pen(12, 12)
    p.line(3, 10, 5, 0, olive[2])
    tuft(p, 5, 9, 4 + k, olive, r, 2 + (k % 2))
    a.add('MIC_GRASS_SHOOTS', p)
  }
  for (let k = 0; k < 3; k++) {
    const p = new Pen(12, 12)
    const top = [olive[0], sun[0], sun[1]][k]
    for (const [x, y] of [
      [3, 7],
      [5, 4],
      [8, 6],
      [7, 9],
    ]) {
      p.line(x, y, 5 - x, 10 - y, deep[1])
      p.oval(x + 1, y + 1, 1.6, 1.3, deep[1])
      p.oval(x, y, 1.6, 1.4, sun[1])
      p.line(x - 1, y - 1, 1, 0, top)
      p.dot(x - 1, y, top)
    }
    a.add('MIC_CLOVER_WEED', p)
  }
  for (let k = 0; k < 3; k++) {
    const p = new Pen(16, 12)
    p.line(1, 6, 5, 1, sand[1])
    p.line(6, 7, 7 - k, -2, sand[2])
    p.line(2, 7, 5, 1, sand[0])
    p.line(5 + k, 4, 6, -1, sand[1])
    a.add('MIC_SAND_RIPPLE', p)
    const q = new Pen(16, 12)
    q.oval(6 + k, 6, 5, 2, dirt[1])
    q.line(4, 6, 6, -1, dirt[2])
    q.line(6, 8, 7, -2, dirt[0])
    q.line(1, 8, 4, -1, dirt[1])
    a.add('MIC_DIRT_SMUDGE', q)
  }
}

export function assetBuilder() {
  const registry = new Registry(),
    rand = random(26714)
  grounds(registry, rand)
  edges(registry, rand)
  ocean(registry, rand)
  foliage(registry, rand)
  return registry
}
