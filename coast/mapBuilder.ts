import { type Registry, type Sprite, groundNames, surface } from './assetBuilder'
import { mapGenerator, W, H, N, type World } from './mapGenerator'
import { random, clamp } from './noise'

export type Placement = { sprite: Sprite; x: number; y: number; phase: number }
const pick = (list: Sprite[], u: number) => list[Math.floor(u * list.length)]
// Every base layer selects its 32px sprites independently. Offset the tile
// grid between layers so colour boundaries and texture repeats never line up.
function tiles(a: Registry, family: string, seed: number) {
  const list = a.get(family),
    rand = random(seed)
  const row = W / 32
  const sheet = Array.from({ length: N / 1024 }, () => pick(list, rand()).pixels)
  return (x: number, y: number) => {
    const u = (x + (seed % 32) + W) % W,
      v = (y + ((seed >>> 8) % 32) + H) % H
    return sheet[(v >> 5) * row + (u >> 5)][(u & 31) + (v & 31) * 32]
  }
}
function strip(list: Sprite[], u: number, d: number, center = 15) {
  const row = center - Math.round(d)
  if (row < 0 || row >= list[0].h) return 0
  return list[Math.abs(u >> 5) % list.length].pixels[(u & 31) + 32 * row]
}

// Inverse map for a distance band on each of the 12 edge templates.
// A convex or concave arc is unrolled to the same UV convention as a side.
function edgeUV() {
  const lut = new Uint16Array(12 * 16 * 32)
  for (let n = 0; n < 12; n++)
    for (let d = -8; d < 8; d++)
      for (let u = 0; u < 32; u++) {
        let x = u,
          y = 15 - d
        const t = (Math.PI * (u + 0.5)) / 64
        if (n >= 8) {
          x = 29 - (19 + d) * Math.cos(t)
          y = 29 - (19 + d) * Math.sin(t)
        } else if (n >= 4) {
          x = 2 + (23 - d) * Math.cos(t)
          y = 2 + (23 - d) * Math.sin(t)
        }
        for (let q = 0; q < (n & 3); q++) [x, y] = [31 - y, x]
        lut[(n * 16 + d + 8) * 32 + u] = clamp(Math.round(x), 0, 31) + 32 * clamp(Math.round(y), 0, 31)
      }
  return lut
}
const lut = edgeUV()
function rim(w: World, a: Registry) {
  const edges = ['SAND', 'DIRT'].map((s) => ({
    lip: a.get('ELV_GRASS_OVERHANG_' + s),
    trim: a.get('TRN_GRASS_TO_' + s),
  }))
  return (i: number, x: number, y: number, base: number) => {
    const g = w.grass
    if (g[i] < -9 || g[i] > 7) return base
    const dx = g[i - 2] - g[i + 2],
      dy = g[i - 2 * W] - g[i + 2 * W]
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : dy > 0 ? 0 : 2
    const corner = Math.min(Math.abs(dx), Math.abs(dy)) > 0.39 * Math.max(Math.abs(dx), Math.abs(dy))
    const turn = g[i - 6] + g[i + 6] + g[i - 6 * W] + g[i + 6 * W] - 4 * g[i]
    const quadrant = dy > 0 ? (dx > 0 ? 0 : 1) : dx > 0 ? 3 : 2
    const n = corner ? (turn > 0 ? 8 : 4) + quadrant : dir
    const edge = edges[w.path[i] >= g[i] * -1 - 4 && w.shore[i] > 14 ? 1 : 0]
    const u = (dir % 2 ? y : x) + Math.floor((dir % 2 ? x : y) / 6)
    const d = clamp(Math.round(g[i] + w.grain[i] * 0.75), -8, 7)
    const trim = edge.trim[n].pixels[lut[(n * 16 + d + 8) * 32 + (u & 31)]]
    // Project the vertical thickness onto front-facing cuts only.
    if (dy > 1.3) {
      const band = strip(edge.lip, x, Math.round((g[i] * 4) / Math.min(4, dy)), 21)
      if (band) return band
    }
    return trim || base
  }
}

function planting(w: World, a: Registry): Placement[] {
  const rand = random(w.seed + 220),
    plants: Placement[] = []
  const plot = (family: string, x: number, y: number) => {
    const sprite = pick(a.get(family), rand())
    plants.push({ sprite, x, y, phase: rand() * 6.28 })
  }
  const occupied = new Uint8Array(N)
  for (let trial = 0; trial < 7500; trial++) {
    const x = Math.floor(rand() * W),
      y = Math.floor(rand() * H),
      i = x + y * W
    const g = w.grass[i],
      d = w.shore[i],
      t = w.terrain[i]
    const clusters = clamp(0.53 + w.patches[i] * 0.86 - w.shade[i] * 0.24, 0.07, 1)
    if (t === 6 && d > 9 && g < -8 && rand() < 0.09) plot('MIC_SAND_RIPPLE', x, y)
    if (t === 4 && g < -4 && rand() < 0.17) plot('MIC_DIRT_SMUDGE', x, y)
    if (g < 1 && g > -7 && d > 10 && rand() < 0.26) plot('MIC_GRASS_SHOOTS', x, y)
    if (g < 1 || rand() > clusters) continue
    if (rand() < 0.52) plot(rand() < 0.14 ? 'MIC_CLOVER_WEED' : 'MIC_GRASS_SPRIGS', x, y)
    if (occupied[i] || rand() > 0.32) continue
    const margin = g < 14,
      coastal = d < 33
    const corner =
      Math.abs(w.grass[i - W * 6] + w.grass[i + W * 6] + w.grass[i + 6] + w.grass[i - 6] - 4 * g) > 5
    if (!margin && rand() > 0.14) continue
    if (!corner && rand() > 0.39) continue
    const family = coastal ? 'COASTAL' : margin ? (rand() < 0.32 ? 'LARGE' : 'MEDIUM') : 'MEADOW_PATCH'
    const width = family === 'LARGE' ? 24 : 17
    plot('VEG_GRASS_' + family, x, y)
    for (let j = y - 11; j <= y + 11; j++) occupied.fill(1, j * W + x - width, j * W + x + width)
  }
  return plants.sort((a, b) => a.y - b.y || a.x - b.x)
}

function land(w: World, a: Registry) {
  const sample = groundNames.map((n, i) => tiles(a, 'GND_' + n, (w.seed + i * 29173) >>> 0))
  const sand = a.get('TRN_SAND_DRY_TO_WET'),
    soil = a.get('TRN_DIRT_TO_SAND')
  const grass = rim(w, a),
    base = new Uint32Array(N)
  for (let i = 0; i < N; i++) {
    if (w.shore[i] < -14) continue
    const x = i % W,
      y = Math.floor(i / W),
      t = w.terrain[i]
    let px = sample[t > 7 ? 7 : t](x, y)
    const u = x + Math.round(y * 0.72)
    if (Math.abs(w.wet[i]) < 7) px = strip(sand, u, w.wet[i]) || px
    if (Math.abs(w.border[i]) < 5 && w.path[i] >= w.border[i] - 1 && w.grass[i] < 0 && w.shore[i] > 7)
      px = strip(soil, u, w.border[i]) || px
    base[i] = grass(i, x, y, px)
  }
  return base
}
function wavelets(w: World, a: Registry) {
  const waves: Placement[] = []
  const r = random(w.seed + 315)
  for (let k = 0; k < 200; k++) {
    const x = Math.floor(r() * W),
      y = Math.floor(r() * H)
    if (w.shore[y * W + x] > -42 || waves.some((o) => Math.abs(o.x - x) < 82 && Math.abs(o.y - y) < 29))
      continue
    waves.push({ sprite: pick(a.get('WTR_WHITECAP_WAVE'), r()), x, y, phase: r() * Math.PI * 2 })
    if (waves.length >= 19) break
  }
  return waves
}
function seaLayers(w: World, a: Registry, landPixels: Uint32Array) {
  const layers = ['DEEP', 'MID', 'SHALLOW'].map((n) => a.get('WTR_' + n))
  const water = a.get('WTR_SHORE_TRANSLUCENT')[0]
  const frames = [0, 1, 2].map(() => new Uint32Array(landPixels))
  const ring: number[] = [],
    indices = new Int16Array(N),
    drift = new Float32Array(N)
  // Transparent swash is composited by the browser using only the two sprites.
  const under = surface(32, 32)
  const glass = a.get('GND_SAND_WET').map((s) => {
    under.drawImage(s.canvas, 0, 0)
    under.drawImage(water.canvas, 0, 0)
    return new Uint32Array(under.getImageData(0, 0, 32, 32).data.buffer)
  })
  for (let i = 0; i < N; i++) {
    const x = i % W,
      y = Math.floor(i / W),
      d = w.shore[i]
    const n = w.grain[i],
      m = w.patches[i],
      z = w.shade[i]
    const stripe = Math.sin(x * 0.32 + y * 1.9 + n * 2)
    // Compress wide water bands progressively at a tight headland rather than
    // clipping them to a rectangular border in the ocean.
    const margin = Math.min(x, y, W - 1 - x, H - 1 - y)
    const fraction = d < 0 ? -d / (margin - d) : 0
    const v = d + n * 1.7 + m * 4 + stripe - 60 * fraction ** 3
    const h = v + z * 14 + stripe * 3
    const layer = h < -62 || !margin ? 0 : v + z * 6 < -33 ? 1 : 2
    if (d < 0) {
      const shift = (x >> 5) * 7 + (y >> 5) * 3
      const uv = ((y + Math.round(m * 2) + shift) & 31) * 32 + ((x + shift * 5) & 31)
      for (let f = 0; f < 3; f++) {
        frames[f][i] = layers[layer][(f + shift) % 3].pixels[uv]
      }
    }
    if (d >= -23 && d <= 7) {
      ring.push(i)
      const u = Math.round((Math.atan2((y - H / 2) * 1.8, x - W / 2) * 1248) / (Math.PI * 2)) + 640
      indices[i] = u
      drift[i] = Math.sin((u * Math.PI) / 104) * 0.82 + Math.sin((u * Math.PI) / 24) * 0.38
    }
  }
  const foam = a.get('WTR_FOAM_CONTOUR'),
    mist = a.get('WTR_FOAM_STREAK')
  const field = surface(W, H),
    image = field.createImageData(W, H)
  const pixels = new Uint32Array(image.data.buffer)
  let last = -1
  function frame(ms: number) {
    const tick = Math.floor(ms / 95)
    if (tick === last) return field.canvas
    last = tick
    const t = (tick * Math.PI) / 24
    pixels.set(frames[Math.floor(tick / 4) % 3])
    for (let k = 0; k < ring.length; k++) {
      const i = ring[k],
        u = indices[i],
        v = drift[i],
        g = w.grain[i]
      const splash = 1.9 * Math.sin(t + v) + 0.65 * Math.sin(2 * t + v * 3)
      const d = w.shore[i] + 1 - splash
      if (d > 0) pixels[i] = landPixels[i]
      else if (d > -10 + g * 3 + v * 2)
        pixels[i] = glass[(u >> 5) & 1][(i % 32) + (Math.floor(i / W) & 31) * 32]
      const crawl = u + Math.round(1.5 * Math.cos(t + v))
      const lip = d > -10 ? strip(foam, crawl, d) : 0
      const scallop = d + 13 + 3 * Math.sin(t + v * 4) + g * 2
      if (lip) pixels[i] = lip
      else if (d < -6 && scallop > -6 && scallop < 5 && Math.sin(t + v + u * 0.12) > -0.28)
        pixels[i] = strip(mist, crawl, scallop) || pixels[i]
    }
    field.putImageData(image, 0, 0)
    return field.canvas
  }
  return frame
}
export function mapBuilder(a: Registry, seed: number) {
  const world = mapGenerator(seed)
  const base = land(world, a)
  const frame = seaLayers(world, a, base)
  const plants = planting(world, a)
  const waves = wavelets(world, a)
  return { world, frame, plants, waves }
}
export type MapData = ReturnType<typeof mapBuilder>
