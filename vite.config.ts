import path from 'node:path'
import react from '@vitejs/plugin-react'
import { createServer, defineConfig, type Plugin, type ViteDevServer } from 'vite'

const root = import.meta.dirname, input = { home: 'index.html', trials: 'trials/index.html', armour: 'armour/index.html', notes: 'notes/index.html', notFound: '404.html' }

/** Puts the finished text of every page into its HTML, in dev and in the build, so it reads without JavaScript. */
function prerender(): Plugin {
  let server: ViteDevServer | undefined, own: Promise<ViteDevServer> | undefined // one promise: the pages are transformed side by side and must share one server
  return {
    name: 'prerender',
    configureServer(s) { server = s },
    transformIndexHtml: { order: 'pre', async handler(html) {
      const page = html.match(/data-page="([^"]+)"/)?.[1]; if (!page) return html
      const s = server ?? (await (own ??= createServer({ root, cacheDir: 'node_modules/.vite-prerender', configFile: false, appType: 'custom', logLevel: 'error', plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } })))
      const m = (await s.ssrLoadModule('/src/server.tsx')) as typeof import('./src/server')
      return html.replace('<div id="root"></div>', () => `<div id="root">${m.html(page as Parameters<typeof m.html>[0])}</div>`)
    } },
    async closeBundle() { await (await own)?.close() },
  }
}
export default defineConfig({
  root, plugins: [react(), prerender()], server: { port: 5199, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false } } },
  build: { license: { fileName: 'licences/libraries.md' }, target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: Object.fromEntries(Object.entries(input).map(([k, f]) => [k, path.join(root, f)])) } },
})
