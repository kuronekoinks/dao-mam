import { build } from 'vite'
import { readdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
await build({base:'./',build:{rollupOptions:{input:['index.html','ban-do.html']},assetsDir:'',chunkSizeWarningLimit:1800}})
for (const f of ['icon.png','app.webmanifest']) copyFileSync(f,'dist/'+f)
const files = readdirSync('dist',{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile()).map(f=>f.parentPath.replaceAll('\\','/').replace(/^dist/,'.')+'/'+f.name).sort()
const hash = createHash('sha256').update(readFileSync('worker.js'))
for(const f of files) hash.update(f).update(readFileSync('dist/'+f))
writeFileSync('dist/sw.js', 'const assets='+JSON.stringify(files)+', revision="'+hash.digest('hex')+'";\n'+readFileSync('worker.js','utf8'))
