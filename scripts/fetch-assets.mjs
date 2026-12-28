// Downloads every asset that needs no account into assets-src/, one folder per asset.
// Poly Haven publishes an MD5 per file, so each file is checked. Nothing downloaded is ever executed.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const OUT = path.resolve(import.meta.dirname, '../assets-src')
const UA = { headers: { 'User-Agent': 'asset-fetch' } }

// Windows ships bsdtar, which reads zip; Git Bash puts GNU tar (no zip) first on PATH.
const TAR = process.platform === 'win32' ? `${process.env.SystemRoot}/System32/tar.exe` : 'bsdtar'

const HDRI = { kloofendal_misty_morning_puresky: '1k' }
const TEXTURES = { mossy_rock: '1k', lacquered_cherry_wood: '2k', weathered_planks: '1k', tatami_mat: '1k', floral_jacquard: '1k', rough_linen: '1k' }
const MAPS = ['Diffuse', 'nor_gl', 'Rough', 'AO', 'Displacement']
const AMBIENTCG = ['ThatchedRoof001A_2K-JPG', 'Rope001_1K-JPG']
// Fonts, SIL Open Font License 1.1. The licence text is kept next to them.
const OFL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/', FONTS = { zenantique: ['ZenAntique-Regular.ttf'], zenkakugothicnew: ['ZenKakuGothicNew-Regular.ttf', 'ZenKakuGothicNew-Medium.ttf', 'ZenKakuGothicNew-Bold.ttf'], mplus1code: ['MPLUS1Code[wght].ttf'] }

const api = async (id) => (await fetch(`https://api.polyhaven.com/files/${id}`, UA)).json()

async function save(url, file, md5) {
  try { const old = await readFile(file); if (!md5 || createHash('md5').update(old).digest('hex') === md5) return 0 } catch {}
  const res = await fetch(url, UA)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (md5 && createHash('md5').update(buf).digest('hex') !== md5) throw new Error(`MD5 mismatch ${url}`)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, buf)
  return buf.length
}
const log = (id, n) => console.log(id.padEnd(36), (n / 1e6).toFixed(2), 'MB')

for (const [id, r] of Object.entries(HDRI)) {
  const f = (await api(id)).hdri[r].hdr
  log(id, await save(f.url, path.join(OUT, 'polyhaven', id, `${id}.hdr`), f.md5))
}
for (const [id, r] of Object.entries(TEXTURES)) {
  const all = await api(id)
  let n = 0
  for (const m of MAPS) {
    const f = all[m]?.[r]?.jpg
    if (f) n += await save(f.url, path.join(OUT, 'polyhaven', id, `${m}.jpg`), f.md5)
  }
  log(id, n)
}
for (const id of AMBIENTCG) {
  const dir = path.join(OUT, 'ambientcg', id)
  const zip = path.join(dir, `${id}.zip`)
  const n = await save(`https://ambientcg.com/get?file=${id}.zip`, zip)
  if (n) execFileSync(TAR, ['-xf', zip, '-C', dir]) // bsdtar refuses absolute and parent paths
  log(id, n)
}
for (const [id, files] of Object.entries(FONTS)) {
  let n = 0
  for (const f of [...files, 'OFL.txt']) n += await save(`${OFL}${id}/${encodeURIComponent(f)}`, path.join(OUT, 'fonts', `${id}_${f.replace('[wght]', '-wght')}`))
  log(id, n)
}
