export interface Credit { what: string; by: string; url: string; licence: string; licenceUrl: string; note?: string }
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/', OFL = 'https://openfontlicense.org/', MIT = 'https://opensource.org/license/mit'
const ph = (id: string, what: string): Credit => ({ what, by: 'Poly Haven', url: `https://polyhaven.com/a/${id}`, licence: 'CC0 1.0', licenceUrl: CC0, note: 'resized and packed' })
export const made = 'The ronin, his yokai double, the swords, hat, scroll, shield, arrows, crag, mountains, spider lilies, maple, pagoda, bridge, lantern and the armour are modelled in code for this site. No scan, photo or bought model of a person is used.'
export const music = 'Opening track: a file supplied by the site owner. Its author and licence are not known, so it is not cleared for public use and is kept out of the repository. When it is missing the site plays tadum-v1, a tone synthesised for this project.'
export const credits: Credit[] = [
  ph('kloofendal_misty_morning_puresky', 'Sky light (HDR)'), ph('rough_linen', 'Linen weave'), ph('mossy_rock', 'Rock surface'), ph('weathered_planks', 'Shield planks'), ph('floral_jacquard', 'Silk border of the scroll'), ph('lacquered_cherry_wood', 'Lacquer grain'), ph('tatami_mat', 'Floor mats'),
  { what: 'Straw of the hat (Thatched Roof 001 A)', by: 'ambientCG', url: 'https://ambientcg.com/a/ThatchedRoof001A', licence: 'CC0 1.0', licenceUrl: CC0, note: 'resized' }, { what: 'Cord (Rope 001)', by: 'ambientCG', url: 'https://ambientcg.com/a/Rope001', licence: 'CC0 1.0', licenceUrl: CC0, note: 'resized' },
  { what: 'Zen Antique, Zen Kaku Gothic New', by: 'Yoshimichi Ohira', url: 'https://fonts.google.com/?query=Yoshimichi+Ohira', licence: 'SIL OFL 1.1', licenceUrl: OFL, note: 'subset' }, { what: 'M PLUS 1 Code', by: 'The M+ FONTS Project', url: 'https://fonts.google.com/specimen/M+PLUS+1+Code', licence: 'SIL OFL 1.1', licenceUrl: OFL, note: 'subset' },
]
export const libraries: [string, string, string, string][] = [
  ['three.js', 'https://threejs.org', 'MIT', MIT], ['React', 'https://react.dev', 'MIT', MIT], ['Lenis', 'https://github.com/darkroomengineering/lenis', 'MIT', MIT], ['Base UI', 'https://base-ui.com', 'MIT', MIT], ['Phosphor Icons', 'https://phosphoricons.com', 'MIT', MIT],
]
