import * as THREE from 'three'
import type { Textures } from './assets'

/** Value noise in one texture fetch: G holds R shifted by the offset of the next z slice. */
function noiseTexture() {
  const N = 256, a = new Uint8Array(N * N), d = new Uint8Array(N * N * 4); let s = 7
  for (let i = 0; i < a.length; i++) a[i] = ((s = (s * 48271) % 2147483647) / 2147483647) * 256
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; d[o + 1] = a[y * N + x]; d[o] = a[((y + 239) % N) * N + ((x + 37) % N)]; d[o + 3] = 255 }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t
}
/** Strength of the wind now (-1 lull to 1 gust), and how far it has carried things. One wind for cloth, cords and petals. */
export const gust = (t: number) => ({ now: 0.6 * Math.cos(0.7 * t) + 0.4 * Math.cos(1.57 * t + 1), carried: t + 0.7 * ((0.6 / 0.7) * Math.sin(0.7 * t) + (0.4 / 1.57) * Math.sin(1.57 * t + 1)) })
/** Uniforms shared by every patched material, written once per frame. */
export const shared = {
  tVN: { value: noiseTexture() },
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.6, 0, 0.1) }, // metres per second, felt by cloth and hair
  uGust: { value: 0 },
  uWetY: { value: -10 }, // world height below which surfaces are wet
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, // view space, for the skin's wrapped light
  uRim: { value: 1 },
}

/** Moves p the way the shader below moves cloth of this looseness, so that what is tied to the cloth stays on it. */
export function pushAt(p: THREE.Vector3, loose: number, t: number) {
  const w = shared.uWind.value, { sin } = Math, now = shared.uGust.value, l = Math.min(loose, 1.5) ** 2
  const wave = sin(t * 1.5 - p.x * 4.1 + p.y * 3.7) * 0.7 + sin(t * 2.9 - p.x * 7 + p.y * 6 + p.z * 4) * 0.3, swing = sin(t * 1.1 + p.y * 2.3 + p.z * 3) * 0.75 + sin(t * 2.7 - p.x * 8 + p.y * 9) * 0.25
  const a = 0.08 + 0.13 * now + 0.08 * wave, b = 0.12 * (1 + 0.5 * now) * swing, r = Math.hypot(p.x, p.z) || 1, ox = p.x / r, oz = p.z / r
  let x = w.x * a - w.z * b, z = w.z * a + w.x * b; const in_ = Math.min(0, x * ox + z * oz) * (1 - THREE.MathUtils.smoothstep(r, 0.3, 0.6)); x -= ox * in_; z -= oz * in_
  p.x += x * l; p.y += (w.y * a + 0.03 * wave * (1 + 0.5 * now) * swing) * l; p.z += z * l
}

export interface Extra {
  /** Mesh carries baked occlusion, dust and sway in the `aMask` attribute. */
  mask?: boolean
  dust?: number
  /** Light bleeding past the shadow edge, with a warm tint. */
  skin?: boolean
  /** Thin fibres let light through when lit from behind. */
  through?: number
  wet?: boolean
  /** Colour from world up: moss or dust on top faces. */
  moss?: number
  /** Fuzz that catches light at grazing angles, stronger than sheen alone. */
  fuzz?: number
  /** Woven stripes per metre along u. */
  stripe?: number
  /** Uneven fading and washing of old cloth. */
  worn?: number
  /** Projects the maps from three world axes, repeats per metre. For rock without usable UVs. */
  tri?: number
  /** Displacement map amount in metres (height in the blue channel of dispMap), projected like `tri`. */
  disp?: { map: THREE.Texture; amount: number }
  /** Instanced leaf cards tremble and swing with the shared wind. */
  flutter?: boolean
  /** Alpha mask that frays the last part of a cloth `length` metres long and opens small holes. */
  torn?: number
}

/** Adds baked occlusion, wind, wetness and light bleed to a stock PBR material. */
export function enrich<T extends THREE.MeshStandardMaterial>(m: T, x: Extra): T {
  const key = JSON.stringify({ ...x, disp: x.disp?.amount })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared); if (x.disp) s.uniforms.dispMap = { value: x.disp.map }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        ${x.mask ? 'attribute vec3 aMask;' : ''}
        varying vec3 vMask; varying vec3 vWPos; varying vec3 vWN; varying vec2 vMapUv0;
        uniform float uTime, uGust; uniform vec3 uWind; ${x.disp ? 'uniform sampler2D dispMap;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMapUv0 = uv;
        vMask = ${x.mask ? 'aMask' : 'vec3(1., 0., 0.)'};
        ${x.disp ? `{ vec3 q = (modelMatrix * vec4(position, 1.)).xyz * ${x.tri!.toFixed(2)}, w = pow(abs(normal), vec3(4.)); w /= w.x + w.y + w.z;
          float hgt = texture2D(dispMap, q.zy).b * w.x + texture2D(dispMap, q.xz).b * w.y + texture2D(dispMap, q.xy).b * w.z; hgt = hgt * .7 + .3 * (texture2D(dispMap, q.zy * 2.7).b * w.x + texture2D(dispMap, q.xz * 2.7).b * w.y + texture2D(dispMap, q.xy * 2.7).b * w.z);
          transformed += normal * (hgt - .5) * ${x.disp.amount.toFixed(3)} * smoothstep(.35, 1., length(position.xz)); }` : ''}
        ${x.flutter ? `{ vec3 o = instanceMatrix[3].xyz; float ph = o.x * 9. + o.y * 7. + o.z * 5., g = .55 + .45 * uGust, w = transformed.y + .5;
          transformed.xz += w * g * (vec2(.16, .1) * sin(uTime * 2.6 - o.x * 4.1 + ph * .15) + vec2(.05, .09) * sin(uTime * 7.3 + ph)); transformed.z += .06 * g * sin(uTime * 9.1 + ph + transformed.x * 5.); }` : ''}
        ${x.mask ? `if (vMask.z > .001) {
          vec3 wp = (modelMatrix * vec4(transformed, 1.)).xyz;
          float wave = sin(uTime * 1.5 - wp.x * 4.1 + wp.y * 3.7) * .7 + sin(uTime * 2.9 - wp.x * 7. + wp.y * 6. + wp.z * 4.) * .3, swing = sin(uTime * 1.1 + wp.y * 2.3 + wp.z * 3.) * .75 + sin(uTime * 2.7 - wp.x * 8. + wp.y * 9.) * .25;
          vec3 push = uWind * (.08 + .13 * uGust + .08 * wave) + vec3(-uWind.z, .25 * wave, uWind.x) * .12 * (1. + .5 * uGust) * swing;
          vec2 off = normalize(wp.xz + 1e-4); push.xz -= off * min(0., dot(push.xz, off)) * (1. - smoothstep(.3, .6, length(wp.xz))); // on the windward side things slide along him, never into him
          push *= vMask.z * vMask.z;
          transformed += (inverse(mat3(modelMatrix)) * push);
        }` : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 q = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            q = instanceMatrix * q; vWN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
          #else
            vWN = mat3(modelMatrix) * objectNormal;
          #endif
          vWPos = (modelMatrix * q).xyz; }`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMask; varying vec3 vWPos; varying vec3 vWN; varying vec2 vMapUv0; uniform float uWetY, uRim; uniform vec3 uKeyDir;
        uniform sampler2D tVN;
        float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 rg = textureLod(tVN, (i.xy + vec2(37., 239.) * i.z + f.xy + .5) / 256., 0.).yx; return mix(rg.x, rg.y, f.z); }
        float wetness = 0.;`)
      .replace('#include <alphatest_fragment>', x.torn ? `{ float hv = vMapUv0.y / ${x.torn.toFixed(3)}, thread = vn(vec3(vMapUv0.x * 230., vMapUv0.y * 8., 3.)), rip = vn(vec3(vMapUv0 * vec2(13., 7.), 7.)), hole = vn(vec3(vMapUv0 * 26., 1.)) * .7 + vn(vec3(vMapUv0 * 90., 2.)) * .3;
          if (thread * .5 + rip * .55 < (hv - .74) / .26 * .72 || hole < .15 * smoothstep(.2, .8, hv)) discard; }` : '#include <alphatest_fragment>')
      .replace('#include <map_fragment>', x.tri ? `
        vec3 tp = vWPos * ${x.tri.toFixed(2)}, tw = pow(abs(normalize(vWN)), vec3(5.)); tw /= tw.x + tw.y + tw.z;
        { vec3 near = texture(map, tp.zy).rgb * tw.x + texture(map, tp.xz).rgb * tw.y + texture(map, tp.xy).rgb * tw.z; vec3 wide = texture(map, tp.zy * .23 + .4).rgb * tw.x + texture(map, tp.xz * .23 + .4).rgb * tw.y + texture(map, tp.xy * .23 + .4).rgb * tw.z;
          diffuseColor.rgb *= near * mix(.45, 1.5, dot(wide, vec3(.5))) ; }` : '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', x.tri ? `
        { vec3 a = texture(normalMap, tp.zy).xyz * 2. - 1., b = texture(normalMap, tp.xz).xyz * 2. - 1., c = texture(normalMap, tp.xy).xyz * 2. - 1.;
          vec3 wn = normalize(normalize(vWN) + (vec3(0., a.y, a.x) * tw.x + vec3(b.x, 0., b.y) * tw.y + vec3(c.xy, 0.) * tw.z) * normalScale.x);
          normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }` : '#include <normal_fragment_maps>')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${x.worn ? `{ float w = vn(vWPos * 5.) * .55 + vn(vWPos * 17.) * .3 + vn(vWPos * 71.) * .15; diffuseColor.rgb *= mix(1. - ${x.worn.toFixed(2)}, 1. + ${x.worn.toFixed(2)}, w); }` : ''}
        ${x.stripe ? `{ float st = abs(fract(vMapUv0.x * ${x.stripe.toFixed(1)}) - .5); float aa = fwidth(vMapUv0.x * ${x.stripe.toFixed(1)}); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2.1 + .01, (1. - smoothstep(.07, .07 + aa, st)) * clamp(1. - aa * 1.6, .15, 1.)); }` : ''}
        ${x.dust ? `{ float d = vMask.y * ${x.dust.toFixed(2)} * (.55 + .6 * vn(vWPos * 38.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .165, .115), clamp(d, 0., .85)); roughnessFactor = mix(roughnessFactor, .96, clamp(d, 0., 1.)); }` : ''}
        ${x.moss ? `{ float up = smoothstep(.35, .85, normalize(vWN).y + .28 * (vn(vWPos * 6.) - .5) + .2 * (vn(vWPos * 23.) - .5)); float n = vn(vWPos * 60.) * .5 + vn(vWPos * 170.) * .5; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.018, .017, .016), vec3(.115, .108, .098), n), up * ${x.moss.toFixed(2)}); roughnessFactor = mix(roughnessFactor, 1., up * ${x.moss.toFixed(2)}); }` : ''}
        ${x.wet ? `wetness = 1. - smoothstep(uWetY - .05, uWetY + .05, vWPos.y + .05 * (vn(vWPos * 9.) - .5)); diffuseColor.rgb *= mix(1., .5, wetness); roughnessFactor *= mix(1., .38, wetness);` : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // baked occlusion: full strength on sky light, partial on direct light in deep creases
          float ao = vMask.x; float nv = saturate(dot(normal, normalize(vViewPosition)));
          reflectedLight.indirectDiffuse *= ao * ao * .4 + ao * .6;
          reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-16. * material.roughness - 1.)) - 1. + ao);
          reflectedLight.directDiffuse *= mix(1., ao, .45);
          reflectedLight.directSpecular *= mix(1., ao, .7);
          ${x.through ? `reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * directLight.color * ${x.through.toFixed(2)} * pow(saturate(dot(-normal, directLight.direction) * .6 + .4 * dot(-geometryViewDir, directLight.direction)), 2.) * ao;` : ''}
          ${x.fuzz ? `reflectedLight.directDiffuse += material.diffuseColor * directLight.color * ${x.fuzz.toFixed(2)} * pow(1. - nv, 3.) * saturate(dot(normal, directLight.direction) * .7 + .3) * ao * uRim;` : ''}
          ${x.skin ? `float w = dot(normal, uKeyDir); vec3 sss = vec3(.85, .32, .22) * (saturate((w + .45) / 1.45) - saturate(w)); reflectedLight.directDiffuse += material.diffuseColor * sss * directLight.color * .55 * ao;` : ''}
        }`)
  }
  m.customProgramCacheKey = () => key
  return m
}

const rep = (t: THREE.Texture, x: number, y = x) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); return c }
const v2 = (n: number) => new THREE.Vector2(n, n)
type P = THREE.MeshPhysicalMaterialParameters
const phys = (p: P, x: Extra) => enrich(new THREE.MeshPhysicalMaterial(p), x)

/** One material per name used inside the coded models. */
export function figureMaterials(t: Textures): Record<string, THREE.Material> {
  const D = THREE.DoubleSide
  // linen weave: threads must stay finer than the folds, so it repeats every 11 cm
  const cloth = (color: string, sheen: string, x: Extra = {}, p: P = {}) => phys({
    color, side: D, roughness: 1, normalMap: rep(t.linen_n, 9), normalScale: v2(0.85), roughnessMap: rep(t.linen_o, 9), metalness: 0,
    sheen: 0.3, sheenColor: sheen, sheenRoughness: 0.6, ...p,
  }, { mask: true, dust: 0.9, through: 0.1, fuzz: 0.3, worn: 0.3, ...x })
  const hair = (color: string, p: P = {}, x: Extra = {}) => phys({ color, side: D, roughness: 0.42, metalness: 0, anisotropy: 0.6, ...p }, { mask: true, through: 0.5, ...x })
  const metal = (color: string, roughness: number) => phys({ color, metalness: 1, roughness }, { mask: true })
  const rope = (color: string) => phys({ color, map: rep(t.rope_c, 2, 40), normalMap: rep(t.rope_n, 2, 40), roughness: 0.85, specularIntensity: 0.4 }, { mask: true })
  return {
    handSkin: phys({ map: t.skin_c, color: '#74899a', normalMap: t.skin_n, normalScale: v2(0.8), roughness: 0.56, ior: 1.4 }, { mask: true, skin: true }),
    nail: phys({ color: '#8d6552', roughness: 0.36, clearcoat: 0.25 }, { mask: true, skin: true }),
    hair: hair('#0a0908', { roughness: 0.8, specularIntensity: 0.15 }, { through: 0.05 }),
    mane: hair('#8a8274', { roughness: 0.6, anisotropy: 0.3 }, { through: 0.45 }),
    blackCloth: cloth('#090808', '#302c2a', { dust: 0.5, through: 0, fuzz: 0.2 }),
    scarf: cloth('#0a0909', '#3d3835', { fuzz: 0.5 }),
    kimono: cloth('#0d0c0c', '#3a3634', { worn: 0.5 }),
    cloak: cloth('#0a0909', '#38332f', { torn: 0.86, worn: 0.5, dust: 0.7, through: 0.16, fuzz: 0.5 }),
    collar: cloth('#070707', '#2e2b2a'),
    obi: cloth('#3a0b07', '#5a2018'),
    hakama: cloth('#0e0d0c', '#35302c', { dust: 0.7, worn: 0.45 }),
    straw: phys({ map: t.straw_c, color: '#0d0a09', normalMap: t.straw_n, normalScale: v2(1.1), roughnessMap: t.straw_o, roughness: 1, specularIntensity: 0.35, side: D }, { mask: true, through: 0.05, fuzz: 0.03 }),
    twine: phys({ color: '#2a1d14', roughness: 0.9 }, { mask: true }),
    bamboo: phys({ color: '#2b2118', roughness: 0.55 }, { mask: true }),
    redCord: rope('#6a0d06'), ito: phys({ color: '#17181b', map: null, normalMap: rep(t.rope_n, 1, 18), roughness: 0.75, sheen: 0.4, sheenColor: '#4a4c52' }, { mask: true }),
    rayskin: phys({ color: '#b9ae97', normalMap: rep(t.skin_n, 3), normalScale: v2(2), roughness: 0.5 }, { mask: true }),
    lacquer: phys({ color: '#0b0a0b', roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09, normalMap: rep(t.wood_n, 0.3), normalScale: v2(0.12) }, { mask: true, dust: 0.25 }),
    iron: metal('#3a3633', 0.48), gold: metal('#B8965A', 0.32), steel: metal('#c6cbd0', 0.2), steelEdge: metal('#eef0f1', 0.34),
    oniLacquer: phys({ color: '#5a1410', roughness: 0.38, clearcoat: 0.85, clearcoatRoughness: 0.16, side: D, normalMap: rep(t.wood_n, 2), normalScale: v2(0.3) }, { mask: true }),
    horn: phys({ color: '#1d1712', roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.3 }, { mask: true }),
  }
}

/** Baked masks arrive as COLOR_0; renaming them keeps three from multiplying them into the albedo. */
export function adoptMasks(g: THREE.BufferGeometry) {
  if (g.attributes.color) { g.setAttribute('aMask', g.attributes.color); g.deleteAttribute('color') }
}
