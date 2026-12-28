import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const NAMES = ['straw_c', 'straw_n', 'straw_o', 'rope_c', 'rope_n', 'linen_n', 'linen_o', 'wood_n', 'stone_c', 'stone_n', 'stone_o', 'silk_c', 'silk_n', 'planks_c', 'planks_n', 'tatami_c', 'tatami_n', 'skin_c', 'skin_n', 'water_n', 'paper_c'] as const
export type TexName = (typeof NAMES)[number]
export type Textures = Record<TexName, THREE.Texture>

const base = `${import.meta.env.BASE_URL}assets/`

export class Assets {
  readonly manager = new THREE.LoadingManager()
  private tex = new THREE.TextureLoader(this.manager)
  private gltf = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder)
  private hdr = new HDRLoader(this.manager)
  private owned = new Set<{ dispose(): void }>()

  constructor(onProgress?: (p: number) => void) {
    this.manager.onProgress = (_u, n, total) => onProgress?.(n / total)
  }
  private keep<T extends { dispose(): void }>(x: T) { this.owned.add(x); return x }

  async textures<K extends TexName>(names: readonly K[], anisotropy: number): Promise<Record<K, THREE.Texture>> {
    const list = await Promise.all(names.map(async (n) => {
      const t = this.keep(await this.tex.loadAsync(`${base}tex/${n}.webp`))
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = anisotropy
      if (n.endsWith('_c')) t.colorSpace = THREE.SRGBColorSpace
      return [n, t] as const
    }))
    return Object.fromEntries(list) as Record<K, THREE.Texture>
  }
  async env(name: 'mist') {
    const t = this.keep(await this.hdr.loadAsync(`${base}env/${name}.hdr`))
    t.mapping = THREE.EquirectangularReflectionMapping
    return t
  }
  async model(name: string) {
    return (await this.gltf.loadAsync(`${base}models/${name}.glb`))
  }
  dispose() { for (const o of this.owned) o.dispose(); this.owned.clear() }
}

/** Frees everything a scene graph holds on the graphics card. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.geometry) return
    m.geometry.dispose()
    for (const mat of [m.material].flat()) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
      mat.dispose()
    }
    ;(o as THREE.InstancedMesh).dispose?.()
  })
}
