import { clamp, mix, perlin, random } from './noise'
export const W = 640,
  H = 416,
  N = W * H
export const FIRST_SEED = 370

// Low frequency fields are interpolated from small lattices so regenerating an
// island never entails re-baking the registry or running millions of octaves.
function field(size: number, sample: (x: number, y: number) => number) {
  const data = new Float32Array(N)
  for (let y = 0; y < H; y += size)
    for (let x = 0; x < W; x += size) {
      const a = sample(x, y),
        b = sample(x + size, y),
        c = sample(x, y + size),
        d = sample(x + size, y + size)
      for (let j = 0; j < size; j++) {
        const l = mix(a, c, j / size),
          r = mix(b, d, j / size)
        for (let i = 0; i < size; i++) data[(y + j) * W + x + i] = mix(l, r, i / size)
      }
    }
  return data
}

// Two chamfer sweeps give bands measured in pixels even on steep coasts.
function distance(f: Float32Array) {
  const d = new Float32Array(N)
  d.fill(999)
  for (let i = W; i < N - W; i++) {
    const s = f[i] >= 0
    if (s !== f[i - 1] >= 0 || s !== f[i + 1] >= 0 || s !== f[i - W] >= 0 || s !== f[i + W] >= 0) d[i] = 0.5
  }
  for (let i = W + 1; i < N - W - 1; i++)
    d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + 1.414, d[i - W + 1] + 1.414)
  for (let i = N - W - 2; i > W; i--)
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + 1.414, d[i + W - 1] + 1.414)
  for (let i = 0; i < N; i++) if (f[i] < 0) d[i] *= -1
  return d
}

type Point = [number, number, number]
function spline(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - a - 3 * c + d)))
}
function pathField(seed: number) {
  const r = random(seed + 823)
  const data = new Float32Array(N).fill(-80)
  function patch(x: number, y: number, w: number, h: number) {
    for (let j = Math.max(0, Math.floor(y - h - 16)); j <= Math.min(H - 1, y + h + 16); j++) {
      for (let i = Math.max(0, Math.floor(x - w - 22)); i <= Math.min(W - 1, x + w + 22); i++) {
        const d = h - Math.sqrt((i - x) ** 2 * (h / w) ** 2 + (j - y) ** 2)
        const q = j * W + i
        if (d > data[q]) data[q] = d
      }
    }
  }
  const point = (x: number, y: number, w: number): Point => [
    x + (r() - 0.5) * 31,
    y + (r() - 0.5) * 26,
    w * (0.84 + r() * 0.36),
  ]
  const trail = (...p: Point[]) => {
    for (let k = 0; k < p.length - 1; k++) {
      const b = p[k],
        c = p[k + 1],
        a = p[k - 1] ?? b,
        d = p[k + 2] ?? c
      const steps = Math.ceil(Math.hypot(b[0] - c[0], b[1] - c[1]) / 3)
      for (let j = 0; j < steps; j++) {
        const v = (n: number) => spline(a[n], b[n], c[n], d[n], j / steps)
        patch(v(0), v(1), v(2) * 1.38, v(2))
      }
    }
  }
  const fork = point(301, 231, 13),
    east = point(420, 173, 11)
  trail(
    point(87, 200, 7),
    point(165, 185, 10),
    point(220, 202, 7),
    fork,
    point(363, 207, 8),
    east,
    point(475, 175, 7),
    point(531, 200, 11)
  )
  trail(fork, point(263, 263, 9), point(235, 288, 11), point(207, 322, 8))
  trail(east, point(383, 149, 6), point(314, 133, 10), point(266, 151, 7))
  if (r() < 0.62) trail(point(362, 209, 7), point(390, 240, 8), point(447, 266, 11))
  patch(fork[0] - 8, fork[1] + 3, 32, 17)
  for (const [x, y] of [
    [192, 248],
    [337, 286],
    [251, 119],
    [486, 235],
    [318, 129],
    [408, 175],
    [161, 180],
    [408, 275],
  ]) {
    const p = point(x, y, 5 + r() * 6)
    patch(p[0], p[1], p[2] * (1.4 + r()), p[2])
  }
  if (r() < 0.47) for (let y = 0; y < H; y++) data.subarray(y * W, (y + 1) * W).reverse()
  if (r() < 0.47)
    for (let y = 0; y < H / 2; y++) {
      const row = data.slice(y * W, (y + 1) * W)
      data.copyWithin(y * W, (H - y - 1) * W, (H - y) * W)
      data.set(row, (H - y - 1) * W)
    }
  return data
}

// Select an exact fraction of the remaining pixels by ranking a smooth field.
// Histograms keep the selection linear. The four grass indices map to groundNames.
function groundMix(
  terrain: Uint8Array,
  grass: Float32Array,
  shore: Float32Array,
  patches: Float32Array,
  shade: Float32Array
) {
  const cells: number[] = []
  for (let i = 0; i < N; i++) if (grass[i] > 0) cells.push(i)
  const score = new Uint16Array(N)
  const place = (type: number, ratio: number, fn: (i: number) => number) => {
    const counts = new Uint32Array(4096)
    for (const i of cells)
      if (terrain[i] === 0) {
        const v = clamp(Math.floor(2048 + fn(i) * 1024), 0, 4095)
        score[i] = v
        counts[v]++
      }
    let cutoff = 0,
      remain = Math.round(ratio * cells.length)
    while (cutoff < 4095 && remain > counts[cutoff]) remain -= counts[cutoff++]
    for (const i of cells)
      if (terrain[i] === 0 && (score[i] < cutoff || (score[i] === cutoff && remain-- > 0)))
        terrain[i] = type
  }
  place(3, 0.1, (i) => shore[i] / 80 + patches[i] * 0.12)
  place(2, 0.2, (i) => shade[i] + Math.max(0, 26 - grass[i]) * 0.016 + 0.15 * patches[i])
  place(1, 0.25, (i) => patches[i] + 0.14 * shade[i])
}

export function mapGenerator(seed: number) {
  const noise = perlin(seed),
    r = random(seed),
    theta = r() * 6.28,
    phase = r() * 6.28
  const patches = field(
    4,
    (x, y) => noise(x / 42, y / 30) + 0.33 * noise(x / 12, y / 9) + 0.13 * noise(x / 4, y / 4)
  )
  const shade = field(4, (x, y) => noise(x / 69 + 11, y / 44) + 0.42 * noise(x / 29, y / 26 + 3))
  const grain = field(2, (x, y) => noise(x / 6, y / 5))
  const cape = r() * 6.28,
    bend = r() - 0.5,
    power = 1.85 + r() * 0.72
  const coastline = field(4, (x, y) => {
    const u = (x - W * 0.5) / 249,
      v = (y - H * 0.505) / 135 + 0.14 * bend * u
    const t = Math.atan2(v, u)
    const d = Math.pow(Math.abs(u) ** power + Math.abs(v) ** power, 1 / power)
    const cove = Math.pow(0.5 + 0.5 * Math.cos(t - cape), 48)
    const bays =
      0.083 * Math.sin(3 * t + theta) +
      0.071 * Math.cos(5 * t + phase) +
      0.046 * Math.cos(9 * t + theta) -
      0.18 * cove
    const folds =
      noise(x / 94, y / 69) * 0.087 + noise(x / 53, y / 29) * 0.039 + noise(x / 21, y / 17) * 0.016
    const edge = (1 - d + bays + folds) * 135
    const limit = Math.min(x, W - x, y, H - y) - 26
    return Math.min(edge, limit) - Math.max(0, 30 - Math.abs(edge - limit)) ** 2 / 120
  })
  const shore = distance(coastline)
  const paths = pathField(seed)
  const terrain = new Uint8Array(N).fill(8)
  const grassy = new Float32Array(N).fill(-64)
  const border = new Float32Array(N)
  const path = new Float32Array(N).fill(-40)
  const wet = new Float32Array(N)
  const bounds = { left: W, right: 0, top: H, bottom: 0 }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      wet[i] = shore[i] - 5.5 - 2.8 * shade[i] - grain[i] * 0.75
      if (shore[i] <= 0) continue
      bounds.left = Math.min(bounds.left, x)
      bounds.right = Math.max(bounds.right, x)
      bounds.top = Math.min(bounds.top, y)
      bounds.bottom = Math.max(bounds.bottom, y)
      // Warp the entire trail network continuously, including shared junctions.
      const j = Math.round(y + patches[i] * 5 + shade[i] * 7) * W + Math.round(x + shade[i] * 6)
      const wear = paths[j] + grain[i] * 1.55 + patches[i] * 1.7
      const beach = shore[i] - 23 + shade[i] * 12 + patches[i] * 6.6 + grain[i] * 1.5
      const worn = beach + clamp(4 + wear * 0.35, 0, 9)
      border[i] = worn
      path[i] = Math.min(worn, wear)
      grassy[i] = Math.min(beach, -wear)
      if (grassy[i] > 0) terrain[i] = 0
      else if (path[i] > 0) terrain[i] = wear > 9.5 + shade[i] * 4.5 + patches[i] * 3 ? 5 : 4
      else terrain[i] = wet[i] > 0 ? 6 : 7
    }
  const grass = distance(grassy)
  groundMix(terrain, grass, shore, patches, shade)
  return { seed, terrain, shore, grass, path, wet, border, patches, shade, grain, bounds }
}
export type World = ReturnType<typeof mapGenerator>
