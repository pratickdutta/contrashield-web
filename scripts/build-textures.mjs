// Turns assets-src/ into the small WebP files the site ships, and paints the procedural ones.
import sharp from 'sharp'
import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { clamp, fbm, lerp, noise, rng, smoothstep, TAU } from './standins/lib.mjs'

const root = path.resolve(import.meta.dirname, '..'), SRC = path.join(root, 'assets-src'), OUT = path.join(root, 'public/assets')
await mkdir(path.join(OUT, 'tex'), { recursive: true }); await mkdir(path.join(OUT, 'env'), { recursive: true })
const ph = (id, m) => path.join(SRC, 'polyhaven', id, `${m}.jpg`), acg = (id, m) => path.join(SRC, 'ambientcg', id, `${id}_${m}.jpg`)
const tex = (n) => path.join(OUT, 'tex', `${n}.webp`)
const only = process.argv.slice(2), want = (n) => !only.length || only.some((o) => n.startsWith(o))

const color = (src, name, size, q = 80) => want(name) && sharp(src).resize(size, size).webp({ quality: q, effort: 6 }).toFile(tex(name))
const normal = (src, name, size) => want(name) && sharp(src).resize(size, size).webp({ quality: 88, smartSubsample: true, effort: 6 }).toFile(tex(name))
/** occlusion, roughness, height packed as R, G, B */
async function orh(ao, rough, disp, name, size) {
  if (!want(name)) return
  const ch = async (f, d) => (f ? sharp(f).resize(size, size).greyscale().raw().toBuffer() : Buffer.alloc(size * size, d))
  const [r, g, b] = await Promise.all([ch(ao, 255), ch(rough, 200), ch(disp, 128)]), out = Buffer.alloc(size * size * 3)
  for (let i = 0; i < size * size; i++) { out[i * 3] = r[i]; out[i * 3 + 1] = g[i]; out[i * 3 + 2] = b[i] }
  await sharp(out, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 86, smartSubsample: true, effort: 6 }).toFile(tex(name))
}
const paint = async (name, w, h, f, opts = { quality: 90, smartSubsample: true }, ch = 3) => {
  if (!want(name)) return
  const b = Buffer.alloc(w * h * ch)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f((x + 0.5) / w, (y + 0.5) / h); for (let k = 0; k < ch; k++) b[(y * w + x) * ch + k] = clamp(Math.round(c[k]), 0, 255) }
  await sharp(b, { raw: { width: w, height: h, channels: ch } }).webp({ effort: 6, ...opts }).toFile(tex(name))
}
/** tangent-space normal from a height function in 0..1 uv */
const nrm = (H, s, e) => (u, v) => { const dx = (H(u + e, v) - H(u - e, v)) * s, dy = (H(u, v + e) - H(u, v - e)) * s, l = Math.hypot(dx, dy, 1); return [(-dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5] }

const ST = 'ThatchedRoof001A_2K-JPG', RP = 'Rope001_1K-JPG'
await Promise.all([
  color(acg(ST, 'Color'), 'straw_c', 1024), normal(acg(ST, 'NormalGL'), 'straw_n', 1024), orh(acg(ST, 'AmbientOcclusion'), acg(ST, 'Roughness'), null, 'straw_o', 512),
  color(acg(RP, 'Color'), 'rope_c', 512), normal(acg(RP, 'NormalGL'), 'rope_n', 512),
  normal(ph('rough_linen', 'nor_gl'), 'linen_n', 1024), orh(ph('rough_linen', 'AO'), ph('rough_linen', 'Rough'), ph('rough_linen', 'Displacement'), 'linen_o', 1024),
  normal(ph('lacquered_cherry_wood', 'nor_gl'), 'wood_n', 1024),
  color(ph('mossy_rock', 'Diffuse'), 'stone_c', 1024), normal(ph('mossy_rock', 'nor_gl'), 'stone_n', 1024), orh(ph('mossy_rock', 'AO'), ph('mossy_rock', 'Rough'), ph('mossy_rock', 'Displacement'), 'stone_o', 1024),
  color(ph('floral_jacquard', 'Diffuse'), 'silk_c', 1024), normal(ph('floral_jacquard', 'nor_gl'), 'silk_n', 1024),
  color(ph('weathered_planks', 'Diffuse'), 'planks_c', 1024), normal(ph('weathered_planks', 'nor_gl'), 'planks_n', 1024),
  color(ph('tatami_mat', 'Diffuse'), 'tatami_c', 1024), normal(ph('tatami_mat', 'nor_gl'), 'tatami_n', 1024),
])

// ---- weathered skin: planar over x -0.08..0.08, y 1.575..1.775 (v up)
const hash = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h) }
const cell = (x, y) => { let m = 9; const X = Math.floor(x), Y = Math.floor(y); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const px = X + i + hash(X + i, Y + j, 1), py = Y + j + hash(X + i, Y + j, 9); m = Math.min(m, Math.hypot(px - x, py - y)) } return m }
await paint('skin_c', 1024, 1024, (u, v0) => {
  const v = 1 - v0, x = (u - 0.5) * 0.16, y = 1.575 + v * 0.2, n = fbm(u * 6, v * 6, 2, 5), m = fbm(u * 40, v * 40, 5, 4), pore = smoothstep(cell(u * 150, v * 150), 0, 0.35)
  const nose = Math.exp(-((x / 0.013) ** 2) - ((y - 1.645) / 0.025) ** 2), fore = smoothstep(y, 1.69, 1.73)
  const base = [146, 98, 70], spot = smoothstep(fbm(u * 26 + 9, v * 26, 8, 3), 0.2, 0.42) * 0.1
  let c = base.map((b, i) => b * (1 + 0.13 * n + 0.09 * m) * (0.9 + 0.1 * pore) + [16, 1, -4][i] * nose + [7, 6, 5][i] * fore)
  return c.map((q, i) => q * (1 - spot * [0.32, 0.45, 0.5][i]))
}, { quality: 90, smartSubsample: true })
await paint('skin_n', 1024, 1024, nrm((u, v) => 0.55 * smoothstep(cell(u * 150, v * 150), 0, 0.42) + 0.5 * fbm(u * 60, v * 60, 3, 4) + 0.35 * Math.abs(noise(u * 190, v * 60, 4)), 0.55, 1 / 1024 * 1.4))

// ---- one tiling water normal: a sum of 24 sines with whole wave numbers
{
  const r = rng(77), W = []; for (let k = 0; k < 24; k++) { const a = r() * TAU, f = lerp(2, 17, r() ** 1.5); W.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * TAU, 1 / (1 + f)]) }
  await paint('water_n', 512, 512, (u, v) => { let dx = 0, dy = 0; for (const [a, b, p, A] of W) { const s = Math.cos((a * u + b * v) * TAU + p) * A; dx += a * s; dy += b * s } const l = Math.hypot(dx * 0.16, dy * 0.16, 1); return [(-dx * 0.16 / l) * 127.5 + 127.5, (-dy * 0.16 / l) * 127.5 + 127.5, 255 / l] }, { quality: 95, smartSubsample: true })
}
// ---- washi paper: long fibres over soft mottling. R = tone, G = height
{
  const r = rng(12), N = 1024, f = new Float32Array(N * N)
  for (let k = 0; k < 2600; k++) { let x = r() * N, y = r() * N, a = r() * TAU; const n = 30 + r() * 120, w = 0.25 + 0.75 * r(), b = (r() - 0.5) * 0.06; for (let i = 0; i < n; i++) { const q = ((Math.floor(y) + N) % N) * N + ((Math.floor(x) + N) % N); f[q] = Math.min(1.6, f[q] + w * 0.5 * Math.sin((i / n) * Math.PI)); x += Math.cos(a); y += Math.sin(a); a += b + (r() - 0.5) * 0.12 } }
  await paint('paper_c', N, N, (u, v) => { const q = f[Math.floor(v * N) * N + Math.floor(u * N)], s = Math.sin(u * TAU), c = Math.cos(u * TAU), n = fbm(s * 1.5 + 9, c * 1.5, Math.sin(v * TAU) * 1.5 + Math.cos(v * TAU), 5); const k = 1 + 0.05 * n - 0.05 * q; return [238 * k, 230 * k - 2 * q, 213 * k - 7 * q] }, { quality: 84 })
}
if (want('env')) for (const [a, b] of [['kloofendal_misty_morning_puresky', 'mist']]) await copyFile(path.join(SRC, 'polyhaven', a, `${a}.hdr`), path.join(OUT, 'env', `${b}.hdr`))
const { readdir, stat } = await import('node:fs/promises'); let t = 0; for (const f of await readdir(path.join(OUT, 'tex'))) t += (await stat(path.join(OUT, 'tex', f))).size; console.log('textures', (t / 1e6).toFixed(2), 'MB')
