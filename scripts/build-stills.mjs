// Fallback pictures for visitors without WebGL, taken from the running site.   node scripts/build-stills.mjs [http://localhost:5199]
// Needs Google Chrome and the dev server (npm run dev).
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const base = process.argv[2] ?? 'http://localhost:5199', out = path.resolve(import.meta.dirname, '../public/assets/stills')
await mkdir(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const save = async (p, name, quality = 74) => sharp(await p.screenshot({ type: 'png' })).webp({ quality }).toFile(path.join(out, `${name}.webp`))
const bare = (p) => p.addStyleTag({ content: 'header, main, footer, .gate, .veil { visibility: hidden !important; transition: none !important } .view canvas { visibility: visible !important }' })
for (const [tag, width, height] of [['d', 1600, 1000], ['m', 720, 1280]]) {
  const p = await b.newPage({ viewport: { width, height } })
  await p.goto(`${base}/#top`); await p.waitForFunction('window.__ready === true', { timeout: 90000 }); await bare(p)
  await p.evaluate(() => { stage.still = true; const f = stage.frame.bind(stage); stage.frame = () => {}; window.still = (id) => { stage.shield.u.uMend.value = film.order.indexOf(id) >= film.order.indexOf('mend') ? 1 : 0; const g = film.order.indexOf(id) + film.stillAt[id]; for (let i = 0; i < 12; i++) { film.direct(stage, g, innerWidth, innerHeight, 11); f(0.4) } } })
  for (const id of await p.evaluate(() => film.order.filter((x) => x !== 'armour'))) { await p.evaluate((x) => still(x), id); await p.waitForTimeout(150); await save(p, `${id}-${tag}`) }
  await p.close()
}
for (const [url, name, sel] of [['/trials/', 'hall', '.view'], ['/armour/', 'suit', '.view']]) {
  const p = await b.newPage({ viewport: { width: 1400, height: 1000 }, reducedMotion: 'reduce' })
  await p.goto(base + url); await p.waitForSelector(`${sel} canvas.ready`, { timeout: 90000 }); await bare(p); await p.waitForTimeout(1500)
  await sharp(await p.locator(`${sel} canvas`).first().screenshot({ type: 'png' })).webp({ quality: 76 }).toFile(path.join(out, `${name}.webp`)); await p.close()
}
await b.close()
