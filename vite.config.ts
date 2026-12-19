import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js with the list of built files, so the whole app works offline after one visit. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const statics = readdirSync('public').filter((f) => !f.startsWith('.'))
    const files = ['/', ...statics.map((f) => `/${f}`), ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `/${f}`)]
    const hash = createHash('sha256').update(files.join()).update(readFileSync('index.html'))
    for (const f of statics) hash.update(readFileSync(`public/${f}`))
    this.emitFile({
      type: 'asset', fileName: 'sw.js',
      source: readFileSync('src/sw.template.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)),
    })
  },
})

export default defineConfig({
  plugins: [react(), offline()],
  build: { assetsInlineLimit: 0 },
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8787' } },
})
