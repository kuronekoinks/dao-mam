// Each generator owns its stream. Rebuilding the catalogue never consumes a map seed.
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
export function perlin(seed: number) {
  const rand = random(seed)
  const perm = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1))
    const t = perm[k]
    perm[k] = perm[i]
    perm[i] = t
  }
  const grad = (i: number, j: number, x: number, y: number) => {
    const n = perm[(perm[i & 255] + j) & 255] & 7
    switch (n) {
      case 0:
        return x
      case 1:
        return y
      case 2:
        return -x
      case 3:
        return -y
      case 4:
        return (x + y) * 0.7071
      case 5:
        return (x - y) * 0.7071
      case 6:
        return (y - x) * 0.7071
      default:
        return -(x + y) * 0.7071
    }
  }
  return (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    x -= i
    y -= j
    const f = fade(x)
    return (
      1.65 *
      mix(
        mix(grad(i, j, x, y), grad(i + 1, j, x - 1, y), f),
        mix(grad(i, j + 1, x, y - 1), grad(i + 1, j + 1, x - 1, y - 1), f),
        fade(y)
      )
    )
  }
}
