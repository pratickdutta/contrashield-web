// node scripts/standins/build.mjs [ronin|props|flora|armour ...]   (all when empty)
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { writeGLB } from './lib.mjs'
const OUT = path.resolve(import.meta.dirname, '../../public/assets/models')
await mkdir(OUT, { recursive: true })
const want = process.argv.slice(2), on = (n) => !want.length || want.includes(n)
const file = (n) => path.join(OUT, `${n}.glb`)
if (on('ronin')) { const { buildRonin } = await import('./ronin.mjs'); const { parts, joints, ties } = buildRonin(); await writeGLB(file(process.env.FAST || process.env.RAYS ? 'ronin-fast' : 'ronin'), parts, {}, joints, { ties }) }
