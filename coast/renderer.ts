import { surface, type Registry } from './assetBuilder'
import { clamp } from './noise'
import { W, H } from './mapGenerator'
import type { MapData } from './mapBuilder'

const wrap = (n: number, period: number) => ((n % period) + period) % period
function seaBackdrop(a: Registry) {
  const deep = a.get('WTR_DEEP')
  const width = 384,
    height = 288
  return deep.map((_, phase) => {
    const s = surface(width, height),
      image = s.createImageData(width, height)
    const pixels = new Uint32Array(image.data.buffer)
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const block = (j >> 5) * 12 + (i >> 5)
        const shift = Math.imul(block + 731, 0x45d9f3b) >>> 8
        const u = (i + shift) & 31
        const v = (j + Math.round(1.4 * Math.sin(i * 0.115)) + (shift >> 8)) & 31
        pixels[j * width + i] = deep[(phase + shift) % 3].pixels[u + v * 32]
      }
    s.putImageData(image, 0, 0)
    return s.canvas
  })
}

// The visible canvas is a compositor only. Positions are snapped after camera
// transformation; source texels are never interpolated.
export function renderer(
  canvas: HTMLCanvasElement,
  a: Registry,
  initial: MapData,
  notify: (zoom: number) => void
) {
  const ctx = canvas.getContext('2d', { alpha: false })!
  let map = initial
  const ocean = seaBackdrop(a)
  let zoom = 1,
    cx = W / 2,
    cy = H / 2,
    ratio = 1
  let focused = true,
    dirty = true,
    prev = 0,
    paused = false
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function reset() {
    const b = map.world.bounds
    const w = b.right - b.left + 36,
      h = b.bottom - b.top + 35
    const room = canvas.height - Math.min(60 * ratio, canvas.height * 0.12)
    zoom = clamp(Math.floor(Math.min(canvas.width / w, room / h)), 1, 4)
    cx = (b.left + b.right) / 2
    cy = (b.top + b.bottom) / 2 - ((canvas.height - room) * 0.37) / zoom
    dirty = true
    focused = true
    notify(zoom)
  }
  function resize() {
    // Use physical pixels for a narrow phone, and cap the backing store on
    // high-density desktop screens so even the widest frame is inexpensive.
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    ratio = Math.max(
      width < 610 || height < 338 ? 2 : 1,
      Math.min(3, Math.round(devicePixelRatio), Math.floor(Math.sqrt(3100000 / (width * height))))
    )
    canvas.width = Math.max(1, width * ratio)
    canvas.height = Math.max(1, height * ratio)
    ctx.imageSmoothingEnabled = false
    if (focused) reset()
    dirty = true
  }
  function move(x: number, y: number) {
    cx = clamp(x, 0, W)
    cy = clamp(y, 0, H)
    dirty = true
    focused = false
  }
  function scale(next: number, x = canvas.width / 2, y = canvas.height / 2) {
    next = clamp(Math.round(next), 1, 4)
    if (next === zoom) return
    const delta = 1 / zoom - 1 / next
    move(cx + (x - canvas.width / 2) * delta, cy + (y - canvas.height / 2) * delta)
    zoom = next
    notify(zoom)
  }
  function draw(time: number) {
    const left = Math.round(canvas.width / 2 - cx * zoom),
      top = Math.round(canvas.height / 2 - cy * zoom)
    const x0 = Math.floor(-left / zoom),
      y0 = Math.floor(-top / zoom)
    const x1 = x0 + Math.ceil(canvas.width / zoom) + 2,
      y1 = y0 + Math.ceil(canvas.height / zoom) + 2
    ctx.setTransform(zoom, 0, 0, zoom, left, top)
    const tile = ocean[Math.floor(time / 380) % 3]
    for (let y = y0 - wrap(y0, tile.height); y < y1; y += tile.height) {
      for (let x = x0 - wrap(x0, tile.width); x < x1; x += tile.width) {
        if (x >= 0 && y >= 0 && x + tile.width <= W && y + tile.height <= H) continue
        ctx.drawImage(tile, x, y)
      }
    }
    ctx.drawImage(map.frame(time), 0, 0)
    // A drifting front of wind moves the tips one pixel, roots stay fixed.
    for (const { sprite: s, x, y, phase } of map.plants) {
      if (y < y0 || y - s.h > y1 || x + s.w < x0 || x - s.w > x1) continue
      const u = x - s.w / 2,
        v = y - s.h
      const bend =
        s.group === 'VEG'
          ? Math.round(
              Math.sin(time * 0.0024 - x * 0.032 + phase * 0.23) *
                (0.76 + 0.24 * Math.sin(time * 0.001 + y * 0.04))
            )
          : 0
      if (!bend) ctx.drawImage(s.canvas, u, v)
      else {
        const k = Math.floor(s.h * 0.54)
        ctx.drawImage(s.canvas, 0, 0, s.w, k, u + bend, v, s.w, k)
        ctx.drawImage(s.canvas, 0, k, s.w, s.h - k, u, v + k, s.w, s.h - k)
      }
    }
    for (const { sprite: s, x, y, phase } of map.waves) {
      const t = time * 0.0012 + phase
      const d = Math.sin(t * 0.83)
      const u = Math.round(x - 32 + Math.sin(t) * 7),
        v = Math.round(y - 22 + Math.cos(t) * 3)
      const cut = Math.round((1 - d) * 7)
      ctx.drawImage(s.canvas, cut, 0, 64 - cut * 2, 24, u + cut, v, 64 - cut * 2, 24)
    }
    // Extend open water beyond the island map when zoomed out.
    const crest = a.get('WTR_WHITECAP_WAVE')
    for (let j = Math.floor(y0 / 102) - 1; j * 102 < y1 + 24; j++) {
      for (let k = Math.floor(x0 / 161) - 1; k * 161 < x1 + 64; k++) {
        const hash = Math.sin(j * 31 + k * 581)
        if (Math.cos(j * 817 + k * 877) > 0.32) continue
        const x = Math.round(k * 161 + hash * 42 + Math.sin(time * 0.0009 + j + k) * 6)
        const y = Math.round(j * 102 + Math.sin(j * 145 + k * 178) * 36 + Math.cos(time * 0.001 + k) * 3)
        if (x > -70 && x < W + 20 && y > -40 && y < H + 12) continue
        ctx.drawImage(crest[wrap(j + k, 3)].canvas, x, y)
      }
    }
    ctx.resetTransform()
  }
  function animate(now: number) {
    if (!paused && (dirty || (!motion.matches && now - prev >= 65))) {
      draw(motion.matches ? 0 : now)
      prev = now
      dirty = false
    }
    requestAnimationFrame(animate)
  }
  const points = new Map<number, { x: number; y: number }>()
  const point = (e: PointerEvent) => ({ x: e.clientX * ratio, y: e.clientY * ratio })
  function gesture() {
    const [a, b] = Array.from(points.values())
    if (!a) return { x: 0, y: 0, d: 0 }
    return b
      ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y) }
      : { ...a, d: 0 }
  }
  let origin = gesture(),
    start = zoom
  function restart() {
    origin = gesture()
    start = zoom
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || points.size === 2) return
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId, point(e))
    restart()
  }
  canvas.onpointermove = (e) => {
    if (!points.has(e.pointerId)) return
    const was = gesture()
    points.set(e.pointerId, point(e))
    const p = gesture()
    if (p.x !== was.x || p.y !== was.y) move(cx - (p.x - was.x) / zoom, cy - (p.y - was.y) / zoom)
    if (origin.d > 0) scale((start * p.d) / origin.d, p.x, p.y)
  }
  canvas.onlostpointercapture =
    canvas.onpointerup =
    canvas.onpointercancel =
      (e) => {
        points.delete(e.pointerId)
        restart()
      }
  let wheelTime = -1000
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (e.timeStamp - wheelTime < 115 || !e.deltaY) return
      scale(zoom - Math.sign(e.deltaY), e.clientX * ratio, e.clientY * ratio)
      wheelTime = e.timeStamp
    },
    { passive: false }
  )
  canvas.ondblclick = reset
  window.addEventListener('keydown', (e) => {
    if (paused || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === '+' || e.key === '=') scale(zoom + 1)
    if (e.key === '-') scale(zoom - 1)
    if (e.key === '0') reset()
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      move(
        cx + ((Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')) * 24) / zoom,
        cy + ((Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')) * 24) / zoom
      )
    }
  })
  new ResizeObserver(resize).observe(canvas)
  resize()
  requestAnimationFrame(animate)
  return {
    reset,
    scale,
    replace(next: MapData) {
      map = next
      reset()
    },
    pause(value: boolean) {
      paused = value
      dirty = true
    },
  }
}
