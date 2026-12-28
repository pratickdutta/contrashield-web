# ContraShield: design specification

Status: draft for the owner's review. Frontend only. No backend, no git, no deployment.
Written 2026-12-27 for the 3D specialist who builds it. Values are final unless marked **tune**; those are starting values to adjust by eye.

Contents: 1 Direction, 2 Site map, 3 Tokens, 4 Japanese text, 5 The 3D world, 6 The samurai, 7 Light, water, petals, 8 Home, section by section, 9 Trials page, 10 Armour page, 11 Notes page and 404, 12 Components, 13 Motion and scroll, 14 Responsive, 15 Accessibility, 16 Loading, fallback, reduced motion, 17 Performance, 18 Assets and licences, 19 What realism is achievable, 20 Stack, 21 Content separation, 22 Build order and checks, 23 Open decisions.

---

## 1. Direction

**The idea: the reflection must match.** A samurai stands at a river behind a standing shield. The world above the water is what the contract says. The reflection is what is really there. While the rule holds, they match. When the rule breaks, the water shows something that is not standing on the bank.

This turns the owner's request for real water reflections into the product's actual job. ContraShield compares two things that must stay equal (total supply, sum of balances) and reports when they do not.

**The word: 矛盾 (mujun), "contradiction".** It is written with the characters for spear and shield. It comes from an old tale of a man who sells a spear that pierces any shield and a shield no spear can pierce. The spear is "Challenge every contract". The shield is "Protect every state". The product name says the same thing.

**What we refuse:** a dark page with a glowing red accent, a cream page with a thin serif, falling petals over a stock samurai picture, rows of equal cards, and torii gates used as decoration.

**One bold thing:** the moment the camera goes under the water and the reflection turns out to be the real scene (section 8.6). Everything around it stays quiet.

**Kept from the look test:** the contract on an unrolling emakimono scroll, the samurai with a big kasa, the standing tate shield, and the story Seal, Vow, Trials, Yokai, Trace, Mend. **Dropped:** the flat ink style, the toon shader, the fixed two-column layout, Yuji Syuku.

**Design library:** no concept is close enough to adapt. Two patterns are borrowed: from Concept-16, one ScrollTrigger timeline per chapter on Lenis, with petals that keep off words; from Concept-05, progress shown by an object in the scene rather than a bar.

**Honesty rules for all copy**
- Every result is simulated. Say so where the result is shown, not only in the footer.
- Never write secure, safe, guaranteed, proven, audited, bug-free or unbreakable.
- A held rule is "evidence from these runs", never proof.

---

## 2. Site map

| Page | Path | Job | Identity |
|---|---|---|---|
| Home | `/` | Tell the story in one river walk | Full-screen 3D, light moves from dawn to night to dawn to dusk |
| Trials | `/trials/` | Let the visitor really run a small simulation | A wooden practice hall, frontal view, tool layout |
| Armour | `/armour/` | Explain the parts of the tool through a real suit of armour | Black museum room, one lamp, one object |
| Notes | `/notes/` | Full story as text, word list, limits, credits | Paper reading room, no 3D |
| 404 | `/404.html` | Way back | One still picture of a blocked path |

Four HTML entry points in Vite. No client router. Page changes use the browser's own cross-document view transition: 320ms cross-fade; browsers without it simply load the page.

Header on every page: mark and name (home), **Story** (dropdown), **Trials**, **Armour**, **Notes**, a **Pause motion** button, and a primary button **Run a trial** (hidden on `/trials/`).

---

## 3. Tokens

### 3.1 Colour

Ivory is only used where paper is visible (the scroll, the Notes page) and for text on dark. The page ground is the 3D scene, so there is no cream background.

| Token | Hex | Material | Use |
|---|---|---|---|
| `--sumi` | `#1E1F1D` | ink, charcoal | text on light, dark ground |
| `--sumi-2` | `#2B2D2A` | raised charcoal | panels on dark |
| `--deep` | `#0E1512` | night water | under-water ground, water wipe |
| `--kiri` | `#C9CBC3` | river mist | light ground, fog, text scrim |
| `--kinari` | `#EEE6D5` | warm ivory paper | scroll, Notes ground, text on dark |
| `--kinari-2` | `#E2D8C3` | paper shade | paper bands, table stripes |
| `--ishi` | `#8C8A80` | natural stone | borders, disabled, large shapes. Not for text on light |
| `--ishi-dark` | `#4A4B45` | wet stone | secondary text on light |
| `--ishi-light` | `#B9B7AC` | dry stone | secondary text on dark |
| `--bengara` | `#8E3326` | iron-oxide red lacquer | primary button, seals, the shield mark |
| `--bengara-press` | `#7C2C20` | same, pressed | pressed state |
| `--bengara-light` | `#D98A72` | faded red | red text on dark only |
| `--tokiwa` | `#24402F` | evergreen | held state, water tint, forest |
| `--tokiwa-light` | `#8FB09A` | lichen | held state text on dark |
| `--shinchu` | `#C2A062` | brass | metal edges, focus ring on dark, mended seam |
| `--shinchu-dark` | `#5A4720` | dark brass | brass-coloured text on light |

Petals (3D only): `#F4E4DF` face, `#E6C4C0` shade, `#C98A8C` base.

Measured contrast (WCAG 2.2 formula):

| Pair | Ratio | Allowed for |
|---|---|---|
| sumi on kinari | 13.33 | all text |
| sumi on kiri | 10.10 | all text |
| ishi-dark on kinari / kiri | 7.10 / 5.38 | all text |
| bengara on kinari / kiri | 6.38 / 4.83 | all text |
| shinchu-dark on kiri | 5.44 | all text |
| tokiwa on kinari / kiri | 9.15 / 6.93 | all text |
| kinari on sumi / sumi-2 / deep | 13.33 / 11.19 / 14.91 | all text |
| kinari on bengara / bengara-press | 6.38 / 7.56 | button labels |
| kinari on tokiwa | 9.15 | all text |
| ishi-light on sumi / sumi-2 | 8.22 / 6.90 | all text |
| bengara-light on sumi / deep | 6.17 / 6.90 | all text |
| tokiwa-light on sumi | 6.97 | all text |
| shinchu on sumi / deep | 6.70 / 7.49 | text, focus ring |
| shinchu on bengara | 3.20 | button edge only, not text |
| bengara on sumi | 2.09 | **never** for text or a lone shape. Add the brass edge |
| ishi on kinari | 2.79 | **never** for text |

### 3.2 Type

All three are SIL Open Font License, checked in the Google Fonts repository. Self-host as WOFF2. Subset to Latin plus exactly the Japanese characters in section 4.

| Role | Face | Why |
|---|---|---|
| Display, kanji, large numbers | **Zen Antique** 400 | A Japanese "antique" face: heavy, inked, even strokes. Latin and kanji carry the same weight, so 矛盾 and an English headline sit together. It avoids the thin-serif look |
| Text and interface | **Zen Kaku Gothic New** 400, 500, 700 | Same designer (Yoshimichi Ohira), so it pairs without effort |
| Code, addresses, call logs only | **M PLUS 1 Code** 400, 600 | Japanese-made mono. Never for labels |

Fluid between 360px and 1440px wide:

| Token | Size | Line | Tracking | Use |
|---|---|---|---|---|
| `--t-kanji` | `clamp(11rem, 34vw, 34rem)` | 0.9 | 0 | 矛 and 盾 in section 8.2 only |
| `--t-1` | `clamp(2.25rem, 1.2rem + 4.2vw, 5rem)` | 1.04 | -0.015em | home headline |
| `--t-2` | `clamp(1.875rem, 1.2rem + 2.6vw, 3.5rem)` | 1.1 | -0.01em | section headline |
| `--t-3` | `clamp(1.375rem, 1.15rem + 0.9vw, 1.875rem)` | 1.25 | 0 | card and panel titles |
| `--t-num` | `clamp(2.75rem, 1.6rem + 4.6vw, 5.75rem)` | 1 | -0.01em, tabular | counters |
| `--t-body` | `clamp(1.0625rem, 1rem + 0.25vw, 1.1875rem)` | 1.6 | 0 | body |
| `--t-ui` | `1rem` | 1.3 | 0 | navigation, buttons |
| `--t-small` | `0.875rem` | 1.5 | 0 | notes, captions. Nothing smaller |
| `--t-code` | `clamp(0.8125rem, 0.72rem + 0.4vw, 1rem)` | 1.65 | 0 | contract code |

Sentence case everywhere. No all-caps labels, no small label above a heading, no single coloured or italic word in a headline. Headings `text-wrap: balance`, body `text-wrap: pretty`, body measure 34 to 62 characters. Japanese runs carry `lang="ja"`.

### 3.3 Space, shape, depth

- Space scale (px): 4, 8, 12, 16, 24, 32, 48, 72, 104, 152. Page gutter `clamp(20px, 4.2vw, 72px)`. Grid: 12 columns, 24px gap, max width 1520px.
- Corners: 2px for lacquer (buttons, panels), 0 for paper, wood and cloth, full round only for the mark and stones.
- Depth is a real light from upper left: `0 1px 0 rgb(255 255 255 / .10) inset, 0 14px 28px -12px rgb(14 21 18 / .45)`. No zero-offset grey halo.
- Layers: canvas 0, scroll content 10, sticky scroll object 20, header 40, dropdown 50, dialog 60, loader 80.

### 3.4 Motion tokens

| Token | Value | Use |
|---|---|---|
| `--out` | `cubic-bezier(.23, 1, .32, 1)` | entering |
| `--inout` | `cubic-bezier(.77, 0, .175, 1)` | moving on screen, scroll unrolling |
| `--press` | 120ms `--out` | button press |
| `--fast` | 180ms | hover, dropdown close |
| `--base` | 240ms | dropdown open, panel change |
| `--slow` | 600ms | headline and seal entrances |
| `--scene` | 1400ms | the one hero entrance |

### 3.5 The mark

The look test used a ring with two horizontal bars. That is the well-known Ashikaga clan crest (futatsu-hikiryō). Replace it: **the same ring with two vertical bars**, which reads as a standing shield made of planks. "Vertical" and "shield" are both *tate* in Japanese.

SVG, viewBox 40 by 40: circle centre 20,20 radius 16.5 stroke 4.6; two vertical lines at x 15.4 and 24.6 from y 8 to y 32, stroke 4.6, clipped to the ring. One colour. Vertical-bar crests also exist in Japanese heraldry, so this is a demo mark, not a cleared trademark.

---

## 4. Japanese text

Nothing else in Japanese may be added. Each string has a job and is explained in English the first time it appears. A native reader must check this table before public use.

| String | Reading | Meaning | Where |
|---|---|---|---|
| 矛盾 | むじゅん, mujun | contradiction (spear + shield) | 8.2, footer, Notes |
| 矛 | ほこ, hoko | spear | 8.2 |
| 盾 | たて, tate | shield | 8.2 |
| 印 | しるし, shirushi | mark, seal | chapter 1 |
| 誓い | ちかい, chikai | vow | chapter 2 |
| 試し | ためし, tameshi | trial, test | chapter 3, Trials page |
| 妖怪 | ようかい, yōkai | spirit from folklore | chapter 4 |
| 跡 | あと, ato | trace, track | chapter 5 |
| 繕い | つくろい, tsukuroi | mending | chapter 6 |
| 合格 | ごうかく, gōkaku | passed (an exam) | the first stamp |
| 試験済 | しけんずみ, shiken-zumi | tested, test completed | the last stamp. Chosen because it does not say "safe" |
| 石橋を叩いて渡る | いしばしをたたいてわたる, ishibashi o tataite wataru | "Knock on a stone bridge before you cross it": a proverb about being careful | 8.9 |
| 笠 | かさ, kasa | wide hat | Notes |
| 楯 | たて, tate | standing battlefield shield (the usual character for this kind) | Armour, Notes |
| 絵巻物 | えまきもの, emakimono | picture scroll | Notes |
| 鎧 | よろい, yoroi | armour | Armour |
| 兜 | かぶと, kabuto | helmet | Armour |
| 面頬 | めんぽお, menpō | face guard (dictionaries also give めんぼお) | Armour |
| 胴 | どう, dō | body armour | Armour |
| 袖 | そで, sode | shoulder guard | Armour |
| 槍 | やり, yari | long spear | Armour |
| 行き止まり | いきどまり, ikidomari | dead end | 404 |

The stone lantern scan has characters carved into it. In the preview they look like 奉獻 (hōken, "offered"), a normal shrine inscription. Confirm after download and add it to Notes.

Markup: `<span lang="ja">誓い</span>` with the reading in visible small text or a `<ruby>`. If the English beside it already says the same thing, the kanji is `aria-hidden="true"`.

---

## 5. The 3D world

Three.js through React Three Fiber. WebGL2 renderer. One unit is one metre. Y is up. The water surface is y = 0. The river flows towards +x. The samurai stands at the origin on a low gravel bank and the camera is out over the water (+z), so his reflection always falls between him and the viewer.

### 5.1 Set A: the riverbank (sections 8.1 to 8.8 and 8.11)

| Object | Position (x, y, z) | Size, notes |
|---|---|---|
| Gravel bank | surface y 0.10, front edge z 0.9, back to z -3 | uneven front edge (noise 0.18m), wet dark band 0.25m wide at the waterline |
| Samurai | 0, 0.10, 0 | 1.78m to the crown, turned 28 degrees towards the text (camera left) |
| Kasa | on his head | radius 0.42, height 0.17. Top at about y 1.95 |
| Tate shield | -0.12, 0.10, 0.55 | 0.86 wide, 1.16 tall, 0.022 thick, leaning back 6 degrees, prop leg behind |
| Yari spear | 0.62, 0.10, 0.35 | 2.6m shaft, 0.28m blade, planted upright, 2 degree lean |
| Stone lantern | -2.9, 0.10, -1.6 | about 1.9m |
| Cherry tree | 3.6, 0.10, -3.2 | 5.5m, branches reach over the river |
| Foreground blossom branch | camera-attached, upper right corner | the scanned blossom, pre-blurred, sways 0.6 degrees |
| Rocks | clusters at (-4.5, 0, -1), (2.4, 0, 1.4), (5.5, 0, -0.5) | moss side faces up |
| Far bank | z -26 | rocks, ferns, pine silhouettes in fog |
| Hills | z -70, -110, -160 | three ridge meshes, 14, 24 and 38m high, coloured by fog only |

The tate is wider than a single real one, on purpose: it hides the model's straight arms (section 6). Do not state its size as historical fact.

### 5.2 Set B: the stone bridge (section 8.9)

Centred at x -18, 18m upstream, so the camera can glide there without a cut. Five flat stone slabs (each about 1.5 by 0.9 by 0.28m) on rock piers cross a 7m channel, tops at y 0.42. Ferns, moss, one lantern, evergreen trunks behind in mist.

### 5.3 Stepping stones (section 8.7)

31 stones from (1.8, 0.05, 1.9) to (12.5, 0.05, -2.5) on a gentle S-curve. Radius 0.26 to 0.38m, three rock shapes, instanced. Stones 7 and 24 stay. The other 29 sink.

### 5.4 Two versions of one figure

Objects use three layers:

| Layer | Holds |
|---|---|
| 0 | everything shared: body, armour, shield, land, light |
| 1 | the calm head: kasa, chin cord, natural eyes |
| 2 | the yokai head: horned kabuto, white mane, tusked mask, amber eyes |

| Scene state | Main camera | Reflection camera | What is seen |
|---|---|---|---|
| Match | 0 + 1 | 0 + 1 | samurai, and his own reflection |
| Tell | 0 + 1 | 0 + 2 | samurai, but a horned figure in the water |
| Under | 0 + 2 | 0 + 1 | the horned figure upright, the calm samurai in the reflection |

This is one mask change per state, with no second scene. Checked in the r188 source of `three/addons/objects/Reflector.js`: `reflector.getReflectionCamera(camera)` is public and returns the camera to set `.layers` on. It is cloned from the main camera on first use, so always set both masks explicitly.

### 5.5 Camera

Field of view is vertical. Between keyframes, position and target follow a Catmull-Rom curve (centripetal), driven by scroll progress. On top: pointer drift of at most 0.06m left-right and 0.03m up-down (damped, lambda 3), fine pointers only.

| Key | Desktop position / target / fov | Phone position / target / fov | Frame |
|---|---|---|---|
| Hero | (-0.60, 1.05, 8.2) / (-1.35, 0.30, 0) / 30 | (-0.15, 1.10, 9.6) / (0, 0.55, 0) / 32 | Figure at 68% across, feet at 55% down, reflected face at 93%. Text left |
| Mujun | (0.62, 1.35, 4.4) / (0.62, 1.25, 0.35) / 30 | same / same / 34 | Spear exactly in the centre, splits the screen |
| Seal | (-2.6, 0.62, 6.4) / (-0.9, 0.75, 0) / 34 | (-1.2, 0.80, 8.4) / (0, 0.20, 0) / 34 | Low over the water, figure at 62%, scroll across the lower half |
| Vow | (-0.62, 1.55, 1.95) / (-0.30, 1.58, 0) / 24 | (-0.30, 1.56, 2.3) / (0, 1.40, 0) / 24 | Face under the brim at 71% across, 45% down |
| Trials | (-0.70, 0.76, 2.9) / (-0.55, 0.70, 0.5) / 34 | (-0.25, 0.80, 4.4) / (-0.12, 0.35, 0.5) / 34 | Shield fills 79% of the height, 50 to 83% across |
| Tell | (-0.20, 2.10, 3.6) / (-0.50, -0.80, 0) / 38 | (-0.10, 2.30, 4.4) / (0, -0.80, 0) / 44 | Tilted down: his feet at the top, the reflection fills the screen |
| Under | (0.60, 1.05, 8.2) / (1.35, 0.30, 0) / 30 | (0.15, 1.10, 9.6) / (0, 0.55, 0) / 32 | The hero frame, mirrored. Figure at 32%, text right |
| Trace | (3.2, 3.4, 6.0) / (6.5, 0, -0.5) / 36, moving to (9.5, 2.2, 5.0) / (10.5, 0, -1.8) | same path, z + 3 / same / 42 | Looking down along the stones |
| Mend | (-0.40, 0.87, 1.75) / (-0.36, 0.84, 0.5) / 26, then back to Hero | (-0.12, 0.87, 1.9) / (-0.12, 0.74, 0.5) / 26 | The crack at 75% across |
| Bridge | (-14, 2.2, 9) / (-18, 0.9, -4) / 36 | (-17, 2.6, 12) / (-18, 0.7, -3) / 44 | Wide, quiet landscape |
| Close | (1.6, 1.6, -3.6) / (-0.6, 1.05, 2) / 36 | (0.7, 1.6, -4.6) / (0, 0.9, 2) / 40 | From behind him, looking over the river |

Percentages for Hero, Mujun, Seal, Vow and Close were calculated at 16:9 and 390 by 844. Recheck all of them with the real model.

---

## 6. The samurai

### 6.1 The model

**"Saumurai" by fletcherkinnear, CC BY 4.0** (asset A1, section 18). I viewed it from four sides in the public viewer. It has a realistic male face with painted skin, full lacquered armour with brass edges, dark red woven cloth, separate eyes and lashes, and hair under the helmet. 53,213 triangles, eight materials, 4096px textures, no skeleton, arms straight and slightly out.

Its parts are separate nodes, which is why it can move without a skeleton: `Head`, `Eyes001`, `Eyes_Outer`, `Teeth_Top`, `Teeth_Bottom`, `Tongue`, `Kabuto`, `Mane`, `Chinstrap`, `Torso`, `Shoulder_Plates`, `Arms`, `Legs`, `Cloth_Shirt`, `Leg_Plates_Sides`, `Leg_Plates_Groin`, `Leg_Plates_Rear`.

With `Kabuto`, `Mane` and `Chinstrap` hidden, a complete head with hair remains. So the kasa replaces the helmet, and the helmet and mane become the yokai.

### 6.2 Level A: no skeleton (required for the draft)

Regroup the nodes and set pivots at build time. All movement is small, so joins never open.

| Group | Pivot (x, y, z) | Idle movement | Reaction |
|---|---|---|---|
| Chest (torso, shirt) | 0, 1.05, 0 | breathing: scale z 1 to 1.008, y +2mm, 4.4s per breath, in 1.8s, out 2.6s | none |
| Shoulder plates | 0, 1.42, 0 | rise 3mm with the breath, 120ms late | tremble 0.4 degrees when an arrow hits |
| Head and hat | 0, 1.50, -0.01 | slow drift: yaw 1.2, pitch 0.6 degrees, 7s and 11s sines | turns to the pointer: at most 7 yaw, 4 pitch, lambda 2.2 |
| Eyes | each eyeball centre | small jumps 0.3 to 0.8 degrees every 1.2 to 3.5s | look at the pointer: at most 14 yaw, 8 pitch, lambda 9. Eyes lead, head follows |
| Hip plates | 0, 0.98, 0 | sway 0.6 degrees, 3.8s | wind adds up to 2.5 degrees |
| Arms | split left and right at x = 0, pivots at the shoulders | rotate 10 degrees in towards the body, once | none |
| Kasa cord, mane | root | vertex sway by distance from the root, 0.02 to 0.06m | wind |

Rules that keep it believable:
- The hands stay behind the shield. Never frame the hands, elbows or knees.
- He never swings a weapon. In Trials the arrows act, the shield takes them, he holds still. That is also what a standing shield was for.
- He cannot blink, because the model has no eyelid shapes. Keep the brim shadow over his eyes until the vow is spoken and hold the close-up for no more than 1.2 screens of scroll.
- With no pointer movement for 4s, his gaze returns to the river.

### 6.3 Level B: posed (only if the owner allows a Blender install)

Blender is not on this machine. If allowed: a 22-bone skeleton, right hand on the shield's top edge, left hand on the spear, a blink shape and a slow bow for the ending. Export three poses and two short clips. Everything else in this spec stays the same. If a free motion clip is wanted, Quaternius' Universal Animation Library 2 is CC0.

### 6.4 Materials

All physically based. Convert specular-gloss to metal-rough if the download uses it (inspect first).

| Surface | Settings (**tune**) |
|---|---|
| Skin | `MeshPhysicalMaterial`, metalness 0, roughness map (range 0.38 to 0.62), ior 1.4, normal scale 0.9, sheen 0.15 with `#E7B9A0`. Add a wrap-light term in the shader: wrap 0.35, scatter tint (0.85, 0.32, 0.22), stronger at the shadow edge and on the ears |
| Eyes | Iris roughness 0.25. Cornea shell: transparent, opacity 0.12, roughness 0.03, clearcoat 1. He must have a small bright reflection in each eye in the close-up; raise only the cornea's environment light to 2.2 to get it |
| Lashes, mane | alpha-tested cards, `alphaToCoverage` on, double-sided, no transparency sorting |
| Lacquer plates | clearcoat 0.65, clearcoat roughness 0.16, base roughness from map, base colour multiplied towards `#1C2226` to calm the blue |
| Brass | metalness 1, roughness 0.28 to 0.45, colour `#B8965A` |
| Cloth, cord | roughness 0.85, sheen 0.35, sheen colour `#7A3A30` |
| Kasa | ambientCG ThatchedRoof001A laid so the straw runs from the crown outwards (u is the angle, repeated 10 times; v is the radius), tint `#B39A6B`, roughness 0.9. 24 thin bamboo ribs inside, rim bound with a 6mm cord, red chin cord. The camera sees the inside in the reflection, so model it |
| Tate wood | three vertical planks, joints 3mm deep. Poly Haven lacquered_cherry_wood, darkened to `#2A2320`, clearcoat 0.35. Edges worn to bare wood by an edge mask |
| Shield mark | 0.42m across, `--bengara`, slightly raised (normal map), rubbed away 12% by noise |
| Mended seam | metalness 1, roughness 0.22, `--shinchu`, raised 1.5mm |
| Blade | metalness 1, roughness 0.12, with a cloudy temper line at roughness 0.3 |
| Wet band | below y 0.35 on bank, shield and boots: roughness times 0.45, colour times 0.72 |

Small life on the set: 24 still petals rest on the kasa and the top of the shield. A fast scroll lifts six of them. His breath shows as faint mist in the dawn scenes (one soft sprite per breath, opacity 0.06).

---

## 7. Light, water, petals

### 7.1 Renderer

- `WebGLRenderer`, `antialias: true`, `outputBufferType: HalfFloatType`, sRGB output, tone mapping `AgXToneMapping`. If the reds go grey, try `NeutralToneMapping` before touching textures.
- One shadow light: `DirectionalLight`, `PCFShadowMap`, 2048 map, `shadow.radius` 4, `normalBias` 0.02, `bias` -0.0001. Shadow area 5 by 5m around the samurai. Everything else uses baked occlusion.
- r188 removed the ambient occlusion passes for this renderer. Bake occlusion into the model textures, and put a soft contact shadow texture under the figure, shield, lantern and rocks.
- Effects through `renderer.setEffects`: a light bloom (strength 0.18, radius 0.5, threshold 1.0, high tier only) and one grading pass: vignette 0.16, film grain 0.022, saturation 1.06. No depth of field, no colour fringing, no light streaks.

### 7.2 Image-based light

| Id | File | Used in |
|---|---|---|
| Mist | `kloofendal_misty_morning_puresky` 1K HDR | Hero to Trials, Mend, Bridge |
| Dusk | `belfast_sunset_puresky` 1K HDR | Tell, Under, Trace, Close |

Swap between them only while the screen is covered (the water wipe) or while `environmentIntensity` is below 0.08. The visible sky is a separate gradient dome matched to the fog, so 1K files are enough.

### 7.3 Light by scene (**tune**)

Fog is `FogExp2`. The key light always comes from the upper left behind him (-5, 4.5, -3.5) unless noted, so his edge is lit and his front is soft.

| Scene | Env (intensity) | Key colour, intensity | Fog colour, density | Exposure | Feeling |
|---|---|---|---|---|---|
| Hero | Mist 0.85 | `#FFE3C4` 2.2 | `#C9CBC3` 0.038 | 1.05 | first light, cool mist, warm edge |
| Mujun | Mist 0.95 | `#FFE9D2` 1.8 | `#CFD0C8` 0.060 | 1.10 | almost only mist |
| Seal | Mist 0.90 | `#FFDDB8` 2.8 | `#C5C6BC` 0.030 | 1.05 | sun through mist |
| Vow | Mist 0.55 | `#FFD9B0` 3.4 from (-3, 2.6, 1.8) | `#6F736A` 0.045 | 0.95 | half the face in shadow |
| Trials | Mist 0.40 | `#F2E2C8` 2.6 from (-2.5, 5, 3) | `#54584F` 0.050 | 0.90 | flat grey before a storm |
| Tell | Dusk 0.22 | `#B9C4C0` 1.0 | `#1B2421` 0.055 | 0.85 | light drains away |
| Under | Dusk 0.14 | `#A9BDB4` 1.6 from (4, 3, -4) | `#0E1512` 0.060 | 0.90 | cold edge light, amber eyes |
| Trace | Dusk 0.35 | `#D8C9A8` 1.4 | `#26302B` 0.040 | 0.95 | clearing |
| Mend | Mist 0.90 | `#FFDCA8` 3.0 | `#D3CEBE` 0.030 | 1.08 | sunrise, brass seam catches it |
| Bridge | Mist 1.00 | `#FFF0D6` 2.4 from (6, 7, 4) | `#BCC4B4` 0.022 | 1.05 | clear, green, midday |
| Close | Dusk 0.60 | `#FFB98A` 1.8 from (-6, 1.6, 8) | `#4B4A46` 0.034 | 0.95 | low sun ahead, lantern lit |

Lantern: point light `#FFC27A`, 14 candela, range 6m, slow 6% flicker. On in Under, Trace and Close.

### 7.4 Water

A real mirrored render of the scene, not a looped video. One plane, 80 by 60m, using `Reflector` with a custom shader.

1. **Reflection:** the reflected scene, sampled with an offset from the surface normal. Offset grows with distance from the object's base, so reflections are steady at the waterline and break up further away.
2. **Normals:** three layers of one 512px tiling normal texture that we generate ourselves (sum of 24 sine waves), at scales 0.35, 1.1 and 3.2 per metre. The first two follow the current in two alternating phases, so the flow never visibly repeats. Plus the ripple map.
3. **Depth:** bed colour from Poly Haven `ganges_river_pebbles`, bent by the normal, fading into `#16241D` over 0.9m of depth. Near the bank you see stones; further out only reflection.
4. **Mix:** Schlick Fresnel, base 0.02, power 5, with a minimum mirror amount per scene.
5. **Light:** one sharp sun glint (roughness 0.07), broken by the normals.
6. **Edge:** a thin moving wet line on the gravel and around stones and shield foot, from depth difference. No white foam.
7. **Ripples (high and medium tiers):** 256 by 256 height field over an 8 by 8m area in front of him, 30 updates a second. Sources: pointer on the water, petals landing, arrows that miss, knocks on the bridge.

| Scene | Flow (m/s) | Normal strength | Distortion | Minimum mirror |
|---|---|---|---|---|
| Hero, Seal | 0.10 | 0.35 | 0.018 | 0.18 |
| Trials | 0.16 | 0.50 | 0.026 | 0.18 |
| Tell | 0.02 | 0.10 | 0.005 | 0.72 |
| Under | 0.02 | 0.08 | 0.004 | 0.60 |
| Trace, Bridge | 0.22 | 0.45 | 0.022 | 0.15 |
| Close | 0.08 | 0.25 | 0.014 | 0.35 |

In Tell the water goes still. A still river is the warning.

### 7.5 Petals

One `InstancedMesh`, one draw call. Shape: a cupped petal with a notched tip (4 by 6 grid), coloured from the scanned blossom. Lit from behind they glow slightly.

- Count: 420 high, 260 medium, 120 phone. Plus 40 floating on the water that drift with the current.
- Fall 0.35 to 0.6 m/s, flutter 0.8 to 1.6 Hz, wind 0.25 m/s to the right. Scroll speed adds wind, up to 1.4 m/s.
- They keep out of text: each visible text block sends its rectangle, and petals shrink to nothing inside it.
- Story: light rain of petals in Hero; one splits on the spear blade in Mujun; none at all in Tell (they stop in the air for 0.6s, then are gone); dark and rising in Under; gathered on two stones in Trace; full fall in Mend; few in Bridge; drifting away in Close.
- They fall on all four pages. Trials: 24, near the open door. Armour: 14, through the light cone. Notes: 10 plain CSS petals in the margin only.

---

## 8. Home, section by section

Eleven sections, about 18 screens of scroll on desktop. Phone lengths are 80% of these. Each has its own composition.

| # | Id | Length (svh) | Composition |
|---|---|---|---|
| 1 | `top` | 100 | figure right, text low left |
| 2 | `mujun` | 160 | screen split by a spear, two giant characters |
| 3 | `seal` | 180 | scroll across the lower half |
| 4 | `vow` | 140 | portrait close-up, one sentence |
| 5 | `trials` | 220, then 80 for the Tell | shield fills the right, counter left |
| 6 | `yokai` | 160 | mirrored hero, two numbers across the waterline |
| 7 | `trace` | 200 | view from above, text follows the stones |
| 8 | `mend` | 200 | macro, one line of code |
| 9 | `bridge` | 160 | open landscape, five stones to knock |
| 10 | `armour` | 110, no canvas | laced plates, full width |
| 11 | `evidence` | 120 plus footer | seen from behind, text on dark water |

### 8.1 Hero

```
+----------------------------------------------------------------+
| (mark) ContraShield    Story  Trials  Armour  Notes  [Run a trial]
|                                                 ___             |
|                                               /_____\    |      |
|                                                (face)    |      |
|  Challenge every contract.                    [armour]   |      |
|  Protect every state.                        | shield |  |      |
|  ContraShield tests the rules a...           |  mark  |  |      |
|  [Run a trial]  Follow the story             |________|  |      |
|~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~|
|  Demo site. Every result is simulated.        (reflection)      |
+----------------------------------------------------------------+
```

- Text block: columns 1 to 6, baseline of the buttons at 74% of the height. A mist scrim behind it (`--kiri`, 0 to 0.7, a wide soft ellipse) keeps contrast at 4.5:1 or better.
- **H1:** Challenge every contract. Protect every state. (two lines, one per sentence)
- **Text:** ContraShield tests the rules a Soroban smart contract on Stellar must never break.
- **Buttons:** Run a trial (to `/trials/`). Follow the story (scrolls to `mujun`, 1.4s).
- **Note:** Demo site. Every result is simulated.
- **Interaction:** he looks at the pointer; moving over the water makes ripples; the shield catches light as the pointer passes.

Entrance (plays once, after the first 3D frame is ready; the poster image shows until then):

| Element | Role | Start | Length | Motion | Relation |
|---|---|---|---|---|---|
| Mist | Lead | 0 | 1400ms | fog density 0.11 to 0.038 | uncovers him |
| Camera | Support | 0 | 1400ms | moves in 0.5m | with the mist |
| H1 line 1 | Lead of the text | 250ms | 600ms | characters rise 0.35em and fade, 14ms apart, shrinking gaps | overlaps the mist |
| H1 line 2 | Support | 420ms | 600ms | same | overlaps line 1 |
| Paragraph and buttons | Support | 640ms | 400ms | fade, 8px rise, together | clickable at once |
| Header, note | Static | | | already there | |

### 8.2 矛盾, spear and shield

- The spear stands exactly in the middle of the screen. 矛 in the left half, 盾 in the right, `--t-kanji`, `--sumi`, set behind the spear and in front of the mist.
- Scroll 0 to 40%: the characters are apart, each with its sentence below. 40 to 75%: they move together until they touch behind the spear. 75 to 100%: the closing text appears under them.
- Left: "One man sells a spear that pierces any shield."
- Right: "He also sells a shield that no spear can pierce."
- **H2:** What happens when they meet?
- **Text:** In Japanese, spear and shield together make one word: mujun, contradiction. ContraShield looks for the contradiction in a contract, the moment its state breaks its own rule.
- **Small:** From an old Chinese tale in the book Han Feizi.
- **Interaction:** hovering or focusing either character shows its reading and meaning. Tap on touch. One petal is cut by the blade as the characters meet.
- Phone: 矛 above, 盾 below, spear between them.

### 8.3 Seal, 印

- The emaki unrolls from left to right over the water as you scroll: 12 to 94% of the width, 46% of the screen height, resting low. The full contract is readable at the end.
- The stamp 合格 lands at 70% of the section, slightly tilted (-4 degrees). The scroll dips 6px under it and settles.
- **H2:** It already passed
- **Text:** Six unit tests, all green. None of them sends tokens from an account to itself.
- **Stamp:** 合格, with "Passed" beside it.
- **Contract:** the 18-line Rust token from the look test, unchanged, captioned "Simplified example". `mint` and `transfer` in weight 600. The guilty line looks like any other here.

### 8.4 Vow, 誓い

- Portrait of his face under the brim. The scroll has rolled up to a narrow vertical strip at the far left (72px wide) with 誓い written on it.
- The rule stands alone, columns 1 to 7: `--t-2`, `--kinari` on the darkened mist.
- **H2:** He swears to one rule
- **The rule:** Total supply = sum of all balances
- **Text:** After any call, in any order, from anyone.
- The light crosses his face from the jaw up to the eyes between 20 and 60%. When it reaches the eyes, he looks at the viewer.

### 8.5 Trials, 試し, and the Tell

- The shield fills the right side. Arrows arrive from behind the camera, one per group of simulated calls, and stay in the wood. 96 on desktop, 48 on phones, instanced. Flight 260ms, then a 180ms shiver of the shaft.
- Left, bottom-aligned: the counter in `--t-num`, below it three lines of log in `--t-code`.
- **H2:** Then he attacks it
- **Text:** Each arrow stands for random calls. After every call, the rule is checked again.
- **Counter:** 0 to 12,415, tied to scroll, caption "random calls, simulated".
- **Log lines** (cycle): `transfer(B, C, 12)`, `mint(C, 7)`, `transfer(A, D, 55)`, `transfer(D, B, 3)`, `mint(A, 90)`, `transfer(C, A, 21)`.
- At the last call one arrow splits a plank. The crack stays until Mend.
- **Tell (last 80svh):** text leaves, petals stop, the river goes still, the camera tilts down to the water. The state changes to Tell. The reflection has horns. Only two words on screen: **Look down.**

The number is consistent: 387 runs of 32 calls (12,384), then a break at call 31 of the next run.

### 8.6 Yokai, 妖怪

- **The dive:** dark water (`--deep`) rises over the screen with a curved, rippling edge, 0 to 18% of the section. While it is covered: state changes to Under, light changes to Dusk, camera jumps to the mirrored hero frame. 18 to 30%: it drains away downwards.
- Now the horned figure stands upright on the bank, white mane moving, amber eyes, and the calm samurai is the reflection.
- The waterline divides the information. On the right: above the line "Sum of balances" **140** in `--bengara-light`; below the line "Total supply" **100** in `--kinari`. Both upright and readable.
- One strip of the scroll floats between them: `write(&e, &to, b + amt);`
- **H2:** The reflection is wrong
- **Text:** An account paid itself, and 40 tokens came from nowhere. In folklore, a yokai is a spirit that hides in ordinary things. This one hid in one line.
- Eyes: `#D9A24A`, emissive 1.6, no large glow. The figure breathes slower (6s) and turns its head to the pointer 0.4s late.
- No screams, no blood, no sudden flash. No flashing above 3 per second anywhere.

### 8.7 Trace, 跡

- The camera follows 31 stepping stones from above. As you scroll, stones that are not needed sink with a ripple (29 of them, nearest first, uneven gaps). Two remain, each with a call on a paper slip.
- The text sits on the upper right on desktop and moves to the lower left when the camera reaches the last stone.
- **H2:** Thirty-one calls. Two matter.
- **Text:** Every call that is not needed sinks. What is left is the shortest way to break the rule.
- **Stone 1:** `mint(A, 100)`, supply 100, balances 100.
- **Stone 2:** `transfer(A, A, 40)`, supply 100, balances 140.
- **Button:** Copy the two calls. Copies both lines. Then says "Copied" for 2s.

### 8.8 Mend, 繕い

- Water wipe upwards, back to Match and Mist light. Close on the crack. The seam fills with brass lacquer from the bottom up as you scroll.
- Beside it, only the guilty line on a piece of the scroll, in large code type (`clamp(1rem, 0.7rem + 1.4vw, 1.75rem)`).
- Before: `write(&e, &to, b + amt);` After: `write(&e, &to, read(&e, &to) + amt);`
- **Two-state switch:** Before / After. It really swaps the line and the seam, by click or arrow keys, whatever the scroll position.
- **H2:** One line is mended
- **Text:** The balance is now read after the debit. The same trials run again. In 20,000 simulated calls, the rule holds.
- Then the camera pulls back to the hero frame at sunrise. The reflection matches again. Stamp: 試験済, "Tested".

### 8.9 The stone bridge

- The nature section. Open landscape, little text, the clearest light of the page. The river is loud here only in how it moves; there is no sound.
- 石橋を叩いて渡る set vertically (`writing-mode: vertical-rl`) at the right edge, `--t-3`, with the reading beside it.
- **H2:** Knock on a stone bridge before you cross it
- **Text:** A Japanese proverb about being careful, even with things that look solid. Knock on a stone to see a rule you could test.
- **Interaction:** five stones, five real buttons placed over them (minimum 48 by 48px, labels "Knock on stone 1" to 5). A knock lifts dust, sends ripples and writes the rule:
  1. The supply always equals the balances.
  2. No balance goes below zero.
  3. Only the owner can move their tokens.
  4. A paused contract moves nothing.
  5. No one spends more than they were allowed.
- Caption: "Example rules. Yours depend on your contract."

### 8.10 Armour preview

- The canvas is paused and hidden. Ground `--sumi`. A rest for the eyes and the graphics card.
- **H2:** Every piece guards something
- Five full-width lacquer plates overlap like the rows of real lamellar armour (component 12.5). Each is a link to that part on `/armour/`: Kabuto, Menpō, Dō, Sode, Yari, with a cropped picture of the museum scan sliding out on hover or focus.
- **Link:** See the armour

### 8.11 What a held rule means, and the footer

- He is seen from behind, facing the low sun. The lantern is lit. Petals leave with the current. The text stands on the dark water in the lower half.
- **H2:** What a held rule means
- **Text:** The rule held in every call that ran. That is evidence, not proof. A bug can still hide in a call nobody tried.
- **Button:** Run a trial
- **Footer** on the same water: mark and name, the four pages, "Credits" (to `/notes/#credits`), 矛盾 with "mujun, contradiction", and "Demo site. Every result is simulated. Not a security audit."

---

## 9. Trials page

Identity: a wooden practice hall. Frontal, symmetrical, warm grey daylight from an open side door on the left. The shield stands on the floor in the centre, an empty stand waits beside it. No samurai: the visitor is the one testing.

```
+--------------------------------+-------------------------------+
|                                |  Try to break it              |
|        (shield, arrows)        |  Contract   [Token|Allowance] |
|                                |  Version    [As written|Mended]
|      floor, light, petals      |  Rule       text              |
|                                |  Calls      ---o--- 5,000     |
|                                |  Seed       [ 1467 ] New seed |
|                                |  [Start the trial]            |
+--------------------------------+-------------------------------+
|  Result: headline, two numbers, shortest calls, Copy, Run again |
+-----------------------------------------------------------------+
```

- **H1:** Try to break it
- **Text:** This page runs a small JavaScript model of a contract in your browser. It does not run Soroban or touch any network.
- Canvas 7 columns, panel 5 columns on `--sumi-2`. Tablet: canvas on top, 46svh. Phone: canvas 34svh, controls below, Start button fixed at the bottom with safe-area padding.

**The model really runs.** Results come from it, never from a script.

| Contract | Calls | Rule checked after every call | As written | Mended |
|---|---|---|---|---|
| Token | `mint`, `transfer` | total supply equals the sum of balances | the receiver's balance is read before the debit, so paying yourself creates tokens | read after the debit |
| Allowance | `approve`, `transfer_from` | nobody has spent more than was approved for them in total | the allowance is not lowered after use | it is lowered |

- 24 accounts, whole amounts from 1 to 120, runs of 32 calls, fresh state for each run. Seeded random generator, so the same seed gives the same result.
- Calls: slider 500 to 20,000, step 500, default 5,000. Seed: whole number 0 to 999,999.
- On a break: remove calls one at a time while the rule still breaks, repeat until nothing can be removed, show the short list.
- Work in slices of at most 6ms per frame so the page stays responsive. Arrows show progress, at most 96.

| State | Panel | Scene |
|---|---|---|
| Ready | "Choose a contract and start." | shield whole, calm |
| Running | count, "Stop the trial" replaces Start | arrows land |
| Broke | "The rule broke at call N." both numbers, the shortest calls, Copy the calls, Run again, Try the mended version | plank splits |
| Held | "The rule held in N simulated calls. This is evidence, not proof." Run again, New seed | arrows stay, light warms |
| Stopped | "Stopped after N calls. No result." Run again | arrows stop |
| Bad seed | "Use a whole number from 0 to 999999." next to the field | none |

"Try the mended version" switches the version, keeps the seed and starts again.

---

## 10. Armour page

Identity: a dark museum room. One object, one lamp. The object is a photo scan of a real suit of armour (asset A2), including its red stand and long spear.

- Ground `#141513`. One spot light from the upper right (`#FFE8CC`, cone 24 degrees, soft edge 0.8), environment 0.12, polished dark floor with a faint reflection.
- The suit stands at 60% across, full height. Drag turns it (left-right free with momentum, up-down 12 degrees). Arrow keys turn it 15 degrees. At rest it turns 2 degrees a second until first touched.
- Left: a list of five parts. Choosing one moves the camera to it (700ms, `--inout`), dims the rest by 45% and opens its text in place.
- **H1:** The armour
- **Text:** Each part answers one question about how a rule is tested.

| Part | Text |
|---|---|
| 兜 Kabuto, helmet | **The rule.** What must always be true. Nothing else matters if this is wrong. |
| 面頬 Menpō, face guard | **The callers.** Many accounts take part, not only the friendly ones. |
| 胴 Dō, body armour | **The state.** What the contract stores: balances, supply, permissions. |
| 袖 Sode, shoulder guards | **The limits.** Zero, one, the largest number, the same account twice. |
| 槍 Yari, spear | **The trials.** Random calls in random order, until the rule breaks or the run ends. |

- Below, a second section on the shield: **H2** "Why a standing shield". Text: "A tate was a wooden shield that stood on its own, so the people behind it had both hands free. A test suite should do the same." The shield turns slowly to show the prop leg.
- Always visible: "Scan of a suit in the Biblioteca Museu Víctor Balaguer, by Giravolt, CC BY 4.0", linked.
- Treat it as a museum object: no recolouring, no damage, no jokes, not used as the yokai.

---

## 11. Notes page and 404

**Notes.** Static HTML, works without JavaScript. Ground `--kinari` with a faint fibre texture, `--sumi` text, 62-character column. This is the one place where ivory fills the page, because it is paper.

1. **H1:** Notes
2. **The story as text.** All home sections in plain words, including what each picture shows.
3. **The words.** Table 4 as a word list: Japanese large, reading, meaning. On wide screens each term is set vertically.
4. **What this demo does and does not do.** The results are simulated. The Trials page runs a small model, not Soroban. A held rule is evidence, not proof. This is not a security audit.
5. **Credits** (`#credits`). Every CC BY asset with title, author, source link, licence link and "changed: parts separated, textures resized, colours adjusted". CC0 sources thanked. Fonts and libraries listed.

**404.** One still render: the stepping stones ending in mist. 行き止まり small. **H1:** This path ends here. **Text:** The page may have moved, or the address has a typo. **Button:** Back to the river (`/`).

---

## 12. Components

Use Base UI for behaviour (menu, dialog, slider, switch, toggle group) and style it here. No component keeps a default look.

### 12.1 Lacquer button (primary)

- Height 52px, padding 0 26px, radius 2px, `--t-ui` weight 700, `--kinari` on `--bengara`, 1px edge in `--shinchu` at 70%.
- **The glow is light on lacquer.** Hover: a soft highlight (`#D9A24A` at 0.35, 120px wide) follows the pointer inside the button, the brass edge brightens to 100% nearest the pointer, and a warm shadow opens below: `0 10px 30px -8px rgb(194 122 72 / .55)`. 180ms in, 240ms out.
- Focus: same light, centred, plus the ring. Press: scale 0.97, `--bengara-press`, 120ms. Disabled: `--ishi` fill, `--sumi` label, no light. Busy: label changes, width is kept.

### 12.2 Quiet button and text link

- Quiet: same size, transparent, 1px border in the current text colour at 45%. On hover a brush-dry fill wipes in from the left (`clip-path`, 220ms).
- Link: 1px underline, offset 4px. On hover the line thickens to 2px. No arrows after labels.

### 12.3 Header

72px desktop, 60px phone. Transparent over the scene, text colour switches between `--sumi` and `--kinari` per section (200ms). After 80px of scroll it gets a thin mist backing (`--kiri` or `--sumi` at 82%). It hides on scroll down and returns on scroll up or focus. Current page: 2px `--bengara` line below (`--bengara-light` on dark).

### 12.4 Noren dropdown ("Story")

A noren is the split cloth that hangs in a doorway. The menu is six cloth strips side by side, 104px wide, 212px tall, `--tokiwa` cloth texture, kanji on top, English name below, hanging from a thin rod.

- Opens in 240ms: the whole cloth drops as one (`clip-path` from the top, `--out`). Strips sway 1.5 degrees once and settle. No item-by-item delay. Closes in 180ms.
- Hover or focus: the strip lifts at its hem 6px and lightens. Current chapter: `--bengara` hem.
- Opens on click, Enter, Space or Down. Left and Right move, Home and End jump, Escape closes and returns focus. Keyboard opening has no animation. Hover alone never opens it.
- A last row: "Read the story as text" (to `/notes/`).
- Phone: a full-screen sheet with strips stacked as rows, 64px each, plus the page links.

### 12.5 Laced plates (cards)

Five bars, 100% wide, 92px tall, overlapping by 14px, lacquer surface, a row of lacing holes with red cord along the top edge. Left: English name in `--t-3`. Middle: one line of text. Right: kanji.

Hover or focus: the plate slides 10px out from the stack, the next ones move down, a picture appears at the right (220 by 150px, `clip-path` reveal, 260ms). The whole bar is one link. Phone: 116px tall, text below the name, picture always visible at 96px.

### 12.6 Emaki scroll

- Real text in the page, so it can be selected, copied and read aloud. The paper, silk border and rollers are pictures rendered from 3D with the site's light.
- Rollers 28px wide (16px on phones), dark lacquer ends, brass caps. Border: 10px of patterned silk in `--tokiwa`. Paper `--kinari` with fibre texture. Shadow on the water below.
- Unrolling: the right roller moves and turns (the texture scrolls 3.14 times the roller width per turn) and the paper is uncovered with `clip-path`. Tied to scroll and reversible.
- Code never wraps in the middle of a name. On phones it shows only `transfer` (10 lines) at 11.5px or larger with sideways scroll inside the paper, `tabindex="0"`, `data-lenis-prevent-horizontal`.

### 12.7 Seal stamp

`--bengara`, square, radius 3px, dry-ink texture, kanji in Zen Antique with the English word beside it. Lands once: scale 1.2 to 1, opacity 0 to 1, 220ms `--out`, then the paper settles 90ms.

### 12.8 Others

- **Two- and three-way switch:** the selected label sits on a sliding lacquer tile, 200ms. Radio group semantics.
- **Slider:** 4px track of cord, a 28px round stone handle, value always visible, 44px touch height.
- **Status line:** one line under the panel, `role="status"`. No pop-up toasts.
- **Pause motion:** icon button with a text label from 1100px up. Remembers the choice.
- **Icons:** Phosphor, Regular weight, 20px. Only copy, check, pause, play, menu, close.

### 12.9 What every button does

| Button | Result |
|---|---|
| Run a trial | opens `/trials/` |
| Follow the story | scrolls to `mujun` |
| Story strips | scroll to the chapter; from other pages, open home at that chapter |
| Pause motion / Resume motion | stops or starts petals, water, idle movement |
| Copy the two calls, Copy the calls | clipboard; if refused, selects the text and says "Press Ctrl+C to copy" |
| Before / After | swaps the line and the seam |
| Knock on stone 1 to 5 | shows a rule |
| Start, Stop, Run again, New seed, Try the mended version | control the model |
| Armour parts | move the camera and show text |
| Back to the river | home |

---

## 13. Motion and scroll

- **One scroll system.** Lenis (`autoRaf: false`, `lerp` 0.09, `anchors: true`, `stopInertiaOnNavigate: true`) driven by `gsap.ticker`. `lenis.on('scroll', ScrollTrigger.update)`, `gsap.ticker.lagSmoothing(0)`. No scroll snapping, no scroll listeners elsewhere, no CSS `scroll-behavior`.
- **Order in one frame:** Lenis, ScrollTrigger, scene update, render. R3F runs with `frameloop="never"` and is advanced from the same ticker.
- **Pinning** with `position: sticky` and `overflow: clip`, not JavaScript.
- Each section owns one scrubbed timeline (`scrub: true`) that writes to one shared, non-React scene state object. No React state changes per frame.
- Camera follow is damped with lambda 10, enough to hide wheel steps without feeling late.
- **Text reveals.** Only H1 and the six chapter headlines reveal by character (rise 0.35em, fade, 14ms apart with shrinking gaps, at most 320ms in total). Split text keeps the full sentence for screen readers. Body text fades once with its headline. Text never waits more than 0.3s after its section arrives, and it does not replay.
- **Scene changes** are always caused by something visible: mist (1 to 4), storm light (5), the dive (6), clearing water (7), surfacing (8), the glide upstream (9), the plates closing over the view (10), dusk (11).
- **Hover** effects only on buttons, dropdown strips, plates, bridge stones, the two kanji and the shield. Gate with `(hover: hover) and (pointer: fine)`.
- **Interruption:** every scrubbed state must be correct when scrolling backwards, when jumping by the menu, and when the page is reloaded in the middle. State is worked out from progress, never from "entered" events. The dive's layer and light change depends on progress being above or below 9% of section 6.

Does not move, on purpose: header content on load, menu items one by one, log lines (they replace each other), body paragraphs letter by letter, plate order.

---

## 14. Responsive

| Width | Layout |
|---|---|
| 1100px and up | as described |
| 720 to 1099px | gutter 32px, text columns 1 to 7, camera between the two keyframe sets by aspect ratio, plates without the middle text, menu sheet below 900px |
| up to 719px | one column. Figure centred. Text at the top or the bottom, never across his face |

- Choose the camera set by aspect ratio, not width: phone keys below 0.75, desktop keys above 1.5, blend between.
- **Phone hero:** headline from 84px below the top, two to four lines, above the hat (the hat starts at 24% of the height). Paragraph and buttons at the bottom over the water with a mist scrim. Buttons full width, 52px.
- Phone Yokai: numbers stacked at the right edge, headline at the bottom.
- Phone Trace: the text stays at the bottom, stones run upwards.
- Heights in `svh`. `viewport-fit=cover` and safe-area padding. Inputs at 16px or larger. `touch-action: pan-y` on every canvas that can be dragged sideways.
- Landscape phones below 480px high: no pinned text blocks, headline `--t-3`, header hidden while scrolling.
- Check at 320, 390, 768, 1024, 1440 and 1920px, and at 200% zoom.

---

## 15. Accessibility (WCAG 2.2 AA)

- **Structure:** one H1 per page, sections with headings in order, landmarks, "Skip to content" first. Real HTML text for everything that matters.
- **Canvas:** `aria-hidden="true"`. Each section has a short visually hidden description of the picture, for example: "The water shows a horned figure where the samurai stands."
- **Contrast:** table 3.1. Text over the scene must be 4.5:1 against the worst pixel behind it, measured on screenshots at the start, middle and end of each section. Raise the scrim until it passes.
- **Focus:** 2px solid ring, 3px offset. `--sumi` on light, `--shinchu` on dark (6.7:1). Never removed. Nothing focusable is hidden behind the header: `scroll-padding-top: 96px`.
- **Keyboard:** all actions in 12.9 work with keys. Tab order equals reading order. Focusing something inside a pinned section scrolls to the point where it is visible.
- **Targets:** at least 44 by 44px on touch, never below 24 by 24px.
- **Moving content (2.2.2):** Pause motion is always in the header.
- **Dragging (2.5.7):** the armour also turns with arrow keys and two buttons, "Turn left" and "Turn right".
- **Status:** the trial result is announced once with `role="status"`, not on every count.
- **Colour is never alone:** Broke and Held also differ in words, icon and scene.
- **Language:** page `en`, Japanese runs `lang="ja"`.
- No audio in this draft, so no captions are needed.

---

## 16. Loading, fallback, reduced motion

**Loading.** The page is readable before the 3D exists.
1. HTML, CSS and text show at once over the hero poster (AVIF, matched to the first 3D frame).
2. The 3D code and hero assets load after first paint. A thin waterline under the header fills with real progress, with "Loading the river" in small text after 1.5s.
3. Compile shaders (`compileAsync`), render one hidden frame, then cross-fade poster to canvas in 600ms and play the entrance.
4. Later assets load two sections ahead. If the visitor arrives early, the mist holds until they are ready. Never an empty frame.
5. After 12s without a result, or on any error, keep the poster and the stills. The page stays complete.

No full-screen loader and no percentage counter.

**Fallback levels**

| Level | When | What |
|---|---|---|
| 1 | normal | full scene, tier by measurement (section 17) |
| 2 | no WebGL2, context lost twice, or below 24fps at the lowest tier for 3s | one still per section (AVIF and JPEG, 1920 and 900px wide), cross-fading on scroll, all text and controls work |
| 3 | no JavaScript | the text, the poster, links to Notes |

The stills are rendered from the finished scene, 11 desktop and 11 phone. Trials works without WebGL: the model runs and the picture is a still.

**Reduced motion** (`prefers-reduced-motion: reduce` or Pause motion):

| Normal | Reduced |
|---|---|
| smooth scrolling | native scrolling, instant jumps (Lenis does this itself) |
| camera follows scroll | one fixed view per section, 200ms cross-fade |
| petals, idle, flow, ripples | still. One frame is drawn per change |
| the dive | cross-fade to the Under view |
| arrows, stones, seam | shown in their final state |
| character reveals | text is simply there |
| counters | final number |

---

## 17. Performance

**Targets.** LCP 2.5s or less on a mid-range phone over 4G (the LCP element is the headline or poster), CLS 0.02 or less, INP 200ms or less. 60fps on a laptop with integrated graphics at 1440 by 900, 40fps or better on a mid-range phone. These are goals to measure, not results.

| Budget | Desktop | Phone |
|---|---|---|
| HTML, CSS, fonts, first JavaScript (compressed) | 220KB | 200KB |
| 3D code, loaded later (compressed) | 380KB | 380KB |
| Assets until the hero is live | 9MB | 4.5MB |
| All home assets | 22MB | 11MB |
| Triangles, main view | 380k | 160k |
| Triangles, reflection | 200k | 90k |
| Draw calls per frame, all passes | 140 | 80 |
| Texture memory | 220MB | 90MB |

**Quality tiers.** Start at medium, measure 90 frames after the entrance, then move at most one step at a time. Wait 3s before changing again.

| | High | Medium | Low |
|---|---|---|---|
| Pixel ratio cap | 1.75 | 1.35 | 1.0 |
| Reflection size | 0.6 of the canvas, 4 samples | 0.45, 2 samples | 0.33, 0 samples, every second frame |
| Shadow map | 2048 | 1024 | 1024, updated only when he moves |
| Ripples | 256 at 30Hz | 128 at 30Hz | off |
| Petals | 420 | 260 | 120 |
| Bloom | on | off | off |

The reflection stays on in every tier because the story needs it. The Tell and Under states must be checked on Low.

**Rules**
- Only one canvas per page. Stop rendering when the tab is hidden, when section 10 covers the scene and when Pause motion is on.
- The reflection skips grass, floating petals, the far bank and the foreground branch (put them on layer 3, main camera only).
- Instance arrows, petals, rocks, stones and ferns. Merge static land per set.
- Dispose geometry, materials, textures and targets on unmount. Kill timelines, remove listeners.
- No allocations inside the frame loop, no layout reads in scroll callbacks.
- Models: meshopt geometry. Textures: KTX2 (UASTC for normal maps, ETC1S for the rest). KTX2 needs the free KTX-Software tool. If it is not installed, use WebP and halve the texture sizes.

---

## 18. Assets and licences

Licences checked on 2026-12-27. For Sketchfab I read the licence field of each model's own API record. For Poly Haven, ambientCG and Google Fonts I read their licence pages or files. A licence shows what the uploader declares; it cannot prove that they made the model.

**Sketchfab needs a signed-in (free) account to download.** The API answers 401 without one. The owner, or someone with the owner's permission, must download A1 to A6. Do not work around the login.

### 18.1 Required, from Sketchfab

| Id | Use | Asset and author | Licence | Source size | Target |
|---|---|---|---|---|---|
| A1 | The samurai | [Saumurai](https://sketchfab.com/3d-models/saumurai-150603038ee6476a9a4b173c682ff8d5), fletcherkinnear | CC BY 4.0 | 94MB GLB, 53,213 tris, 12 textures at 4096 | 6MB: body and face 2048, rest 1024 or less. Phone 3MB |
| A2 | Armour page | [Armadura Samurai Do-maru, BMVB](https://sketchfab.com/3d-models/armadura-samurai-do-maru-bmvb-b35366f45556412d98b70276e03853af), Giravolt | CC BY 4.0 | 95MB, 1,055,313 tris, 8192 textures | 180k tris, 4096: 9MB. Phone 60k, 2048: 3.5MB |
| A3 | Yokai mask | [Samurai oni mask](https://sketchfab.com/3d-models/samurai-oni-mask-73e67d7be4ec490fa6cfb1380748151f), aid2901 | CC BY 4.0 | 17.7MB, 41,488 tris, 2048 | 14k tris, 1024: 0.8MB |
| A4 | Foreground branch, petal colour | [CC0 Youko Sakura](https://sketchfab.com/3d-models/cc0-youko-sakura-prunus-yoko-428f55efa9734c0b8524430bb7e4c114), ffishAsia-and-floraZia | CC0 | 47MB, 309,247 tris, 8192 | 30k tris, 1024: 1.2MB. Remove the colour chart cube |
| A5 | Cherry tree, middle distance | [Japanese Cherry tree](https://sketchfab.com/3d-models/japanese-cherry-tree-ca5a9449555e490cbe726671ed8f95a4), Nice2meetU2 | CC BY 4.0 | 26.7MB, 76,796 tris, 2048 | 40k tris, 1024: 2MB. Never closer than 6m |
| A6 | Stone lantern | [Remeshed Japanese Stone Lantern Scan](https://sketchfab.com/3d-models/remeshed-japanese-stone-lantern-scan-f080ea127a364a35988f87772ccc39a5), Dawnstar-Chronicles | CC BY 4.0 | 8.8MB, 4,162 tris, 2048 | 0.9MB |

### 18.2 Required, direct download, no account

All Poly Haven assets are CC0 ([licence](https://polyhaven.com/license)). All ambientCG assets are CC0 ([licence](https://docs.ambientcg.com/license/)).

| Use | Asset | Source size |
|---|---|---|
| Light, mist | [kloofendal_misty_morning_puresky](https://polyhaven.com/a/kloofendal_misty_morning_puresky) | 1K HDR 0.7MB |
| Light, dusk | [belfast_sunset_puresky](https://polyhaven.com/a/belfast_sunset_puresky) | 1K HDR 1.2MB |
| Tree line in fog (rendered to a flat picture) | [misty_pines](https://polyhaven.com/a/misty_pines) | 4K HDR 27MB, working file only |
| Rocks, stepping stones | [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01), [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02) | 1.9MB each at 1K. 58k to 63k polygons: reduce to 1.5k per stone |
| Ferns | [fern_02](https://polyhaven.com/a/fern_02) | 1.2MB at 1K |
| River bed, bank | [ganges_river_pebbles](https://polyhaven.com/a/ganges_river_pebbles) | 5.3MB at 1K |
| Bridge slabs | [mossy_rock](https://polyhaven.com/a/mossy_rock) | 5.3MB at 1K |
| Shield wood | [lacquered_cherry_wood](https://polyhaven.com/a/lacquered_cherry_wood) | 3.7MB at 1K |
| Practice hall | [weathered_planks](https://polyhaven.com/a/weathered_planks), [tatami_mat](https://polyhaven.com/a/tatami_mat) | 3.9MB each at 1K |
| Silk border | [floral_jacquard](https://polyhaven.com/a/floral_jacquard) | 8.2MB at 1K |
| Kasa straw | [ThatchedRoof001A](https://ambientcg.com/view?id=ThatchedRoof001A) | 9.0MB at 1K |
| Cords | [Rope001](https://ambientcg.com/view?id=Rope001) | 4.2MB at 1K |
| Optional short sword | [antique_katana_01](https://polyhaven.com/a/antique_katana_01) | 0.65MB at 1K, 6,670 polygons |

Do not use Poly Haven's `pine_tree_01` or `pine_sapling_medium`: they are 958MB and 268MB.

### 18.3 We make these

Kasa, tate, yari, arrows, hills, bank, bridge slabs, water normals, petal shape, seals, mark, emaki parts. Simple shapes with the textures above. No outside licence.

### 18.4 Looked at and not used

| Asset | Reason |
|---|---|
| [Traditional Armored Samurai](https://sketchfab.com/3d-models/traditional-armored-samurai-a7cb0c2ca1cd439d8168a46b9754a34f) (CC0, 29k tris) | Marked as AI-generated. Softer detail, one single mesh. Kept as the **backup figure** at a distance |
| Jin Sakai mask, other game and anime characters | copies of commercial designs, whatever the licence says |
| "Mask" by muru (CC BY) | its page names another artist as the original author |
| PBR Rattan Hat (CC BY) | blood stains in the texture |
| Edo armour of the Spanish Army Museum | a search result lists it as non-commercial |
| Mixamo | needs an Adobe account, and its files may not be shared as raw assets, so they cannot go into the design library |
| Poly Haven `chinese_garden`, `xiequ_yuan` | Chinese gardens, wrong place |

### 18.5 Credit and care

- Credits for A1, A2, A3, A5 and A6 on `/notes/#credits`, plus the museum line on the Armour page. The credits must travel with the project into the design library.
- **A1:** the author's page has no description, and the same account also holds studies of film and game characters. I found no sign that this one is a copy, but I could not confirm that it is original. Do a reverse image search, or ask the author, before any public launch.
- Keep a `CREDITS.md` and the original licence text next to the files.

---

## 19. What realism is achievable

**Honest expectation:** the look of a good recent video game, not a film. In stills, the hero, the vow and the armour page can look close to photographic, thanks to a real face model, scanned objects, real light data and a true reflection. In motion, the river, light, fog, petals and small movements will carry it.

**What will not be fully real**
- He breathes, looks and turns his head, but he does not walk, fight, blink or bow (Level A).
- The face is a painted game model. It holds at the distance in section 5.5, not closer.
- Hair and mane are flat strands, fine in mist, weak in hard light.
- The cherry tree is average. Distance, mist and the scanned branch in front hide that.
- Phones get smaller textures and a softer reflection.

**If assets are missing**

| Missing | Do this |
|---|---|
| A1 refused or withdrawn | **The absent samurai:** the kasa hangs on the planted spear behind the standing shield, sword on a stand, no person. All CC0 or our own. In the water, a figure stands beside them (the backup figure, dark, seen only as a reflection). The story still works |
| A3 | the helmet and mane alone, with the face in shadow |
| A2 | the Armour page uses A1 with its helmet, and the text says it is a model |
| A5 | only the foreground branch and falling petals |
| All Sketchfab | the absent samurai without the reflected figure. Yokai is told by the numbers and a dark, empty reflection |

Never fill a gap with a toon or flat figure. The owner asked for realism.

---

## 20. Stack

Versions read from npm on 2026-12-27. Node 24 is installed.

| Package | Version | For |
|---|---|---|
| react, react-dom | 19.3.1 | pages. React Three Fiber 9.8 needs a version below 19.4 |
| three | 0.188.0 | 3D |
| @react-three/fiber | 9.8.2 | 3D in React |
| gsap, @gsap/react | 3.15.1, 2.1.2 | ScrollTrigger, SplitText |
| lenis | 1.3.32 | smooth scrolling |
| @base-ui/react | 1.10.0 | accessible behaviour |
| @phosphor-icons/react | current | six icons |
| vite, typescript | 8.4.6, 7.1.2 | build |
| @gltf-transform/cli | 4.5.1, development only | asset preparation |

- **Do not add `postprocessing` or `@react-three/postprocessing`.** Version 6.39.6 requires three below 0.188. The built-in effects are enough.
- Not needed: drei, a router, a state library, a second animation library.
- `renderer.setEffects` together with `Reflector` inside React Three Fiber is not tested. Try it in step 1 of the build. If it fails, use three's own `EffectComposer` with a half-float target and 4 samples.
- Self-host everything. No calls to other servers at run time.

---

## 21. Content separation

So this can later become a generic demo for the design library.

| File | Holds |
|---|---|
| `content/brand.ts` | name, tagline, mark, page titles, "Soroban", "Stellar", demo notice, footer text |
| `content/story.ts` | every headline, paragraph, number, call and code line of the home page |
| `content/japanese.ts` | table 4: string, reading, meaning |
| `content/armour.ts`, `content/rules.ts` | part texts, bridge rules, trial messages |
| `content/credits.ts` | asset credits (these stay) |

- No brand word, number or Japanese string inside components, shaders or file names.
- The shield mark is a texture made from the brand SVG at build time, so changing the SVG changes the shield, header and icon.
- Internal names follow the design, not the brand: `riverbank`, `tate`, `emaki`, `noren`.
- To make it generic: replace `brand.ts`, swap the token example in `story.ts`, change the mark. Scenes, tokens and Japanese stay.

---

## 22. Build order and checks

**Order.** Stop and compare with this file after each step.
1. **Proof of the idea.** Grey shapes, water, reflection, the three layer states, camera path on Lenis. Test the effects question from section 20 here.
2. **Hero to final quality.** Samurai, kasa, shield, light, water, petals. This is the gate: if the hero does not look real, fix it before building anything else.
3. Vow close-up (skin and eyes), then the Tell and the dive.
4. Remaining home scenes, text, scroll, dropdown, buttons.
5. Trials, Armour, Notes, 404.
6. Tiers, phone, stills, reduced motion, accessibility.

**The hero is ready when**
- A screenshot shown without comment reads as a render or photo, not a drawing.
- Feet, shield and stones touch the ground with visible contact shadows.
- The reflection moves with him and is steady at the waterline.
- Lacquer, brass, cloth, straw and skin can be told apart by their highlights alone.
- Nothing is pure black or pure white.

**Checks before showing the owner**
- [ ] Reflection matches in Match, differs in Tell, swapped in Under. Also when scrolling backwards, jumping by menu, and reloading in the middle.
- [ ] Every control in 12.9 works with mouse, touch and keyboard.
- [ ] The Trials model: Token as written breaks, mended holds over 20,000 calls for 20 seeds. Same for Allowance. The shortened calls still break the rule when replayed. Keep this as a small automated test.
- [ ] No console errors on any page. No request to another server.
- [ ] Contrast measured on screenshots, start, middle and end of each section.
- [ ] 320, 390, 768, 1024, 1440 and 1920px, and 200% zoom: no overlap, no sideways scrolling.
- [ ] Reduced motion, Pause motion, no WebGL and no JavaScript each give a complete page.
- [ ] Frame rate, transfer size, draw calls and texture memory measured and written down, with the device named.
- [ ] Japanese strings match table 4 exactly, in the right font.
- [ ] The words secure, safe, guaranteed and proven appear nowhere as a claim.
- [ ] Credits complete.
- [ ] Tested on at least one real phone, or clearly reported as not tested.

---

## 23. Open decisions

| # | Question | Default if nobody answers |
|---|---|---|
| 1 | Who downloads A1 to A6 with a Sketchfab account? | Build step 1 with grey shapes and wait |
| 2 | May Blender (free) be installed for real poses and a blink? | No. Use Level A |
| 3 | May KTX-Software (free) be installed for smaller textures on the graphics card? | No. Use WebP |
| 4 | Is the horned figure in the water acceptable as the yokai? | Yes |
| 5 | Is the new mark (vertical bars) accepted? | Yes, because the old one is a real clan crest |
| 6 | Who checks the Japanese? | Marked as unchecked until a native reader has seen it |
