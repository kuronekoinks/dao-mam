// Development harness. Open /tests/coast.html on the Vite dev server.
import { assetBuilder } from '../coast/assetBuilder'
import { pack } from '../coast/atlas'
import { palette } from '../coast/palette'
import { mapBuilder } from '../coast/mapBuilder'
import { W, H, FIRST_SEED } from '../coast/mapGenerator'
const result = document.getElementById('result')
function assert(ok, what) {
  if (!ok) throw new Error(what)
}
const a = assetBuilder()
const counts = {
  GND_GRASS_SUNLIT: 4,
  GND_GRASS_DENSE: 3,
  GND_GRASS_DEEP: 3,
  GND_GRASS_OLIVE: 2,
  GND_DIRT_WARM: 3,
  GND_DIRT_MOIST: 2,
  GND_SAND_DRY: 3,
  GND_SAND_WET: 2,
  TRN_GRASS_TO_SAND: 12,
  TRN_GRASS_TO_DIRT: 12,
  TRN_DIRT_TO_SAND: 4,
  TRN_SAND_DRY_TO_WET: 4,
  ELV_GRASS_OVERHANG_DIRT: 3,
  ELV_GRASS_OVERHANG_SAND: 3,
  WTR_DEEP: 3,
  WTR_MID: 3,
  WTR_SHALLOW: 3,
  WTR_SHORE_TRANSLUCENT: 1,
  WTR_WHITECAP_WAVE: 3,
  WTR_FOAM_CONTOUR: 4,
  WTR_FOAM_STREAK: 3,
  VEG_GRASS_LARGE: 3,
  VEG_GRASS_MEDIUM: 4,
  VEG_GRASS_COASTAL: 3,
  VEG_GRASS_MEADOW_PATCH: 3,
  MIC_GRASS_SPRIGS: 6,
  MIC_GRASS_SHOOTS: 4,
  MIC_CLOVER_WEED: 3,
  MIC_SAND_RIPPLE: 3,
  MIC_DIRT_SMUDGE: 3,
}
const dimensions = {
  VEG_GRASS_LARGE: [28, 28],
  VEG_GRASS_MEDIUM: [20, 20],
  VEG_GRASS_COASTAL: [18, 18],
  VEG_GRASS_MEADOW_PATCH: [24, 24],
  WTR_WHITECAP_WAVE: [64, 24],
  MIC_DIRT_SMUDGE: [16, 12],
  MIC_SAND_RIPPLE: [16, 12],
}
const colors = new Set(palette.map((c) => c & 0xffffff))
assert(a.families.size === Object.keys(counts).length, 'family count')
for (const [key, n] of Object.entries(counts)) {
  const sprites = a.get(key)
  assert(sprites.length === n, key)
  assert(new Set(sprites.map((s) => s.canvas.toDataURL())).size === n, 'duplicate ' + key)
}
assert(new Set(a.all.map((s) => s.id)).size === a.all.length, 'ID collision')
const { canvas, json } = pack(a)
const atlas = JSON.parse(json),
  ctx = canvas.getContext('2d')
for (const s of a.all) {
  const [width, height] =
    dimensions[s.family] ??
    (s.group === 'MIC' ? [12, 12] : s.family.startsWith('ELV') ? [32, 36] : [32, 32])
  assert(s.w === width && s.h === height && s.anchor === 'bottom-center', s.id)
  assert(!s.canvas.getContext('2d').imageSmoothingEnabled, 'smoothing ' + s.id)
  assert(
    s.pixels.some((p) => p !== 0),
    'empty ' + s.id
  )
  assert(
    s.pixels.every((p) => !p || colors.has(p & 0xffffff)),
    'palette ' + s.id
  )
  const { x, y, w, h } = atlas.frames[s.id].frame
  const pixels = ctx.getImageData(x, y, w, h).data
  const original = s.canvas.getContext('2d').getImageData(0, 0, s.w, s.h).data
  assert(w === s.w && h === s.h && pixels.every((v, i) => v === original[i]), 'atlas ' + s.id)
}
const read = (c) => c.getContext('2d').getImageData(0, 0, W, H).data
const seeds = [FIRST_SEED, 0, 1, 4294967295, 731, 27418, 899, 15033, 3476, 120930, 2718, 41]
let reference
const stats = []
for (const seed of seeds) {
  const start = performance.now()
  const m = mapBuilder(a, seed)
  const elapsed = performance.now() - start
  const n = new Array(9).fill(0)
  for (const t of m.world.terrain) n[t]++
  const total = n[0] + n[1] + n[2] + n[3]
  assert(
    n.every((count) => count > 0),
    'missing ground ' + seed
  )
  const mix = n.slice(0, 4).map((v, i) => {
    assert(Math.abs(v / total - [0.45, 0.25, 0.2, 0.1][i]) < 0.0001, 'grass ratio ' + seed)
    return ((100 * v) / total).toFixed(2)
  })
  assert(
    m.plants.every((p, i) => !i || p.y >= m.plants[i - 1].y),
    'depth ' + seed
  )
  const first = read(m.frame(0))
  assert(
    first.every((v, i) => i % 4 !== 3 || v === 255),
    'hole ' + seed
  )
  const later = read(m.frame(800))
  assert(
    first.some((p, i) => p !== later[i]),
    'water ' + seed
  )
  if (!reference) reference = first
  else
    assert(
      reference.some((p, i) => p !== first[i]),
      'seed unchanged'
    )
  stats.push({ seed, ms: Math.round(elapsed), plants: m.plants.length, mix })
  await new Promise((r) => setTimeout(r, 0))
}
const again = read(mapBuilder(a, FIRST_SEED).frame(0))
assert(
  again.every((p, i) => p === reference[i]),
  'determinism'
)
result.textContent =
  'PASS · ' + a.all.length + ' sprites · ' + seeds.length + ' seeds\n' + JSON.stringify(stats)
result.dataset.passed = 'true'
