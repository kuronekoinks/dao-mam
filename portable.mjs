// Optional single-file export, without network dependencies or service workers.
import { build } from 'vite'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const result = await build({
  define: { 'import.meta.env.VITE_PORTABLE': 'true' },
  build: {
    write: false,
    minify: false,
    target: 'es2020',
    lib: { entry: 'coast/main.ts', formats: ['iife'], name: 'Coast' },
  },
})
const script = result[0].output.find((file) => file.type === 'chunk').code
const css = readFileSync('coast/map.css', 'utf8')
const html = readFileSync('ban-do.html', 'utf8')
  .replace('<link rel="stylesheet" href="./coast/map.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./coast/main.ts"></script>', () => '<script>' + script + '</script>')
mkdirSync('export', { recursive: true })
writeFileSync('export/Dao-Mam-2.5D.html', html)
