import { assetBuilder } from './assetBuilder'
import { FIRST_SEED } from './mapGenerator'
import { mapBuilder } from './mapBuilder'
import { renderer } from './renderer'
import { card, download, pack } from './atlas'
import { version } from '../package.json'

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = byId<HTMLCanvasElement>('sea')
const library = byId<HTMLDialogElement>('library')
const input = byId<HTMLInputElement>('seed')
const search = byId<HTMLInputElement>('query')
const lens = byId('lens'),
  scales = byId('scales')
const zoomButtons = Array.from(scales.querySelectorAll('button[data-z]'))
const grid = byId('grid')
const renew = byId<HTMLButtonElement>('renew')
const groups = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-group]'))

const args = new URLSearchParams(location.search)
function valid(s: string | null): s is string {
  return s !== null && /^\d{1,10}$/.test(s) && Number(s) <= 4294967295
}
const start = args.get('seed')
let seed = valid(start) ? Number(start) : FIRST_SEED
// Two stages. The immutable catalogue is shared across every island.
const registry = assetBuilder()
const camera = renderer(canvas, registry, mapBuilder(registry, seed), (z) => {
  byId('level').textContent = z + '×'
  for (const button of zoomButtons)
    button.setAttribute('aria-pressed', String(Number(button.getAttribute('data-z')) === z))
})
function report() {
  canvas.dataset.seed = String(seed)
  input.value = String(seed)
  document.title = 'Đảo Mầm · Bờ biển · v' + version
}
report()
function generate(next: number) {
  renew.disabled = true
  renew.setAttribute('aria-busy', 'true')
  requestAnimationFrame(() => {
    try {
      camera.replace(mapBuilder(registry, next))
      seed = next
      report()
      if (location.protocol.startsWith('http')) {
        const url = new URL(location.href)
        url.searchParams.set('seed', String(seed))
        try {
          history.replaceState(null, '', url)
        } catch {
          /* Embedded previews may disallow history updates. */
        }
      }
    } finally {
      renew.disabled = false
      renew.removeAttribute('aria-busy')
    }
  })
}
function menu(open: boolean) {
  scales.hidden = !open
  lens.setAttribute('aria-expanded', String(open))
}
lens.onclick = () => menu(scales.hidden)
for (const button of zoomButtons)
  button.addEventListener('click', () => {
    camera.scale(Number(button.getAttribute('data-z')))
    menu(false)
  })
byId('center').onclick = () => {
  camera.reset()
  menu(false)
}
window.addEventListener('pointerdown', (e) => {
  if (!byId('tools').contains(e.target as Node)) menu(false)
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') menu(false)
})
renew.onclick = () => {
  menu(false)
  let next
  do next = crypto.getRandomValues(new Uint32Array(1))[0]
  while (next === seed)
  generate(next)
}
input.oninput = () => input.setCustomValidity('')
byId('seedForm').onsubmit = (e) => {
  e.preventDefault()
  if (!valid(input.value)) {
    input.setCustomValidity('Nhập số từ 0 đến 4294967295')
    input.reportValidity()
    return
  }
  library.close()
  generate(Number(input.value))
}

let group = 'all',
  cards: HTMLButtonElement[] = []
function filter() {
  let total = 0
  const query = search.value.trim().toUpperCase().replace(/\s+/g, '_')
  for (const button of cards) {
    button.hidden =
      !(group === 'all' || button.dataset.group === group) || !button.dataset.sprite!.includes(query)
    if (!button.hidden) total++
  }
  byId('total').textContent = total + ' / ' + registry.all.length + ' sprite'
  byId('empty').hidden = total !== 0
  grid.scrollTop = 0
}
byId('browse').onclick = () => {
  menu(false)
  if (!cards.length) {
    cards = registry.all.map(card)
    const empty = document.createElement('p')
    empty.id = 'empty'
    empty.textContent = 'Không tìm thấy sprite.'
    grid.append(...cards, empty)
    filter()
  }
  report()
  input.setCustomValidity('')
  camera.pause(true)
  library.showModal()
}
library.onclose = () => camera.pause(false)
byId('close').onclick = () => library.close()
library.onclick = (e) => {
  const b = library.getBoundingClientRect()
  if (
    e.target === library &&
    (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
  )
    library.close()
}
for (const button of groups)
  button.onclick = () => {
    group = button.dataset.group!
    for (const b of groups) b.setAttribute('aria-pressed', String(button === b))
    filter()
  }
search.oninput = filter
let atlas: ReturnType<typeof pack> | undefined
byId('atlas').onclick = () => {
  atlas ??= pack(registry)
  download('Dao-Mam-atlas.png', atlas.canvas.toDataURL('image/png'))
}
byId('metadata').onclick = () => {
  atlas ??= pack(registry)
  const url = URL.createObjectURL(new Blob([atlas.json], { type: 'application/json' }))
  download('Dao-Mam-atlas.json', url)
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
if (location.protocol.startsWith('http') && !import.meta.env.VITE_PORTABLE) {
  byId('game').hidden = false
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const sw = navigator.serviceWorker
    let active = !!sw.controller
    sw.addEventListener('controllerchange', () => {
      if (active) location.reload()
      active = true
    })
    sw.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) void reg.update().catch(() => {})
        })
      })
      .catch(() => {})
  }
}
