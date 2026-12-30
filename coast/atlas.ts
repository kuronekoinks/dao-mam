import { type Registry, type Sprite, surface } from './assetBuilder'

// A one-pixel gutter on each side keeps adjacent rectangles independent.
export function pack(registry: Registry) {
  const width = 512
  let x = 1,
    y = 1,
    h = 0
  const list = registry.all.map((sprite) => {
    if (x + sprite.w >= width) {
      x = 1
      y += h + 2
      h = 0
    }
    const frame = { x, y, w: sprite.w, h: sprite.h }
    h = Math.max(h, sprite.h)
    x += sprite.w + 2
    return { sprite, frame }
  })
  const ctx = surface(width, y + h + 1)
  const frames: Record<string, object> = {}
  for (const { sprite: s, frame } of list) {
    ctx.drawImage(s.canvas, frame.x, frame.y)
    frames[s.id] = {
      frame,
      family: s.family,
      variant: s.variant,
      anchor: s.anchor,
      pivot: { x: 0.5, y: 1 },
      group: s.group,
    }
  }
  const meta = { image: 'Dao-Mam-atlas.png', scale: 1, size: { w: width, h: ctx.canvas.height } }
  return { canvas: ctx.canvas, json: JSON.stringify({ frames, meta }, null, 2) }
}
export function download(name: string, url: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = url
  document.body.append(link)
  link.click()
  link.remove()
}
export function card(sprite: Sprite) {
  const button = document.createElement('button')
  button.className = 'card'
  button.dataset.group = sprite.group
  button.dataset.sprite = sprite.id
  button.setAttribute('aria-label', 'Tải ' + sprite.id + ' dạng PNG')
  const scale = Math.min(5, Math.floor(133 / sprite.w), Math.floor(102 / sprite.h))
  const sample = document.createElement('div')
  sample.className = 'sample'
  const preview = surface(sprite.w * scale, sprite.h * scale)
  preview.drawImage(sprite.canvas, 0, 0, preview.canvas.width, preview.canvas.height)
  sample.append(preview.canvas)
  const code = document.createElement('code')
  code.textContent = sprite.id
  const meta = document.createElement('div')
  meta.className = 'meta'
  meta.textContent = sprite.w + ' × ' + sprite.h + ' px'
  const tag = document.createElement('b')
  tag.textContent = '↓ PNG'
  meta.append(tag)
  button.append(sample, code, meta)
  button.onclick = () => download(sprite.id + '.png', sprite.canvas.toDataURL('image/png'))
  return button
}
