/** The visitor's choice to stop ambient motion. Remembered, and shared by every scene on the page. */
const KEY = 'contrashield-motion'
export const motionOff = () => { try { return localStorage.getItem(KEY) === 'off' } catch { return false } }
export function setMotionOff(off: boolean) { try { localStorage.setItem(KEY, off ? 'off' : 'on') } catch { /* private mode: the choice lasts for this page only */ } dispatchEvent(new CustomEvent('motionchange', { detail: off })) }
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export function hasWebGL() { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g } catch { return false } }
