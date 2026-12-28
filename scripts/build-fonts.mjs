// Subsets the three open fonts to Latin plus exactly the Japanese characters used in src/content/japanese.ts.
import subset from 'subset-font'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
const root = path.resolve(import.meta.dirname, '..'), SRC = path.join(root, 'assets-src/fonts'), OUT = path.join(root, 'public/assets/fonts')
await mkdir(OUT, { recursive: true })
const ja = [...new Set((await readFile(path.join(root, 'src/content/japanese.ts'), 'utf8')).match(/[\u3000-\u30ff\u4e00-\u9fff]/g))].join('')
const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '\u00a0©·×–—‘’“”…āēīōūŌŪ'
const files = await readdir(SRC), find = (s) => path.join(SRC, files.find((f) => f.includes(s)))
for (const [src, out, chars, axes] of [['ZenAntique-Regular.ttf', 'zen-antique', latin + ja], ['ZenKakuGothicNew-Regular', 'zen-kaku-400', latin + ja], ['ZenKakuGothicNew-Medium', 'zen-kaku-500', latin + ja], ['ZenKakuGothicNew-Bold', 'zen-kaku-700', latin], ['MPLUS1Code-wght', 'mplus-code', latin, { wght: { min: 400, max: 600 } }]]) {
  const b = await subset(await readFile(find(src)), chars, { targetFormat: 'woff2', ...(axes ? { variationAxes: axes } : {}) }); await writeFile(path.join(OUT, `${out}.woff2`), b); console.log(out, (b.length / 1024).toFixed(1), 'kB')
}
