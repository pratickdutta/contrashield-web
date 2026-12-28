/** The one sound of this site: the owner's track when the file is there, otherwise the tone made for this project. */
const KEY = 'contrashield-sound', FILES = ['/audio/preloader.mp3', '/sound/tadum-v1.wav']
let off = false, track: HTMLAudioElement | null = null, rings = 0
if (typeof localStorage !== 'undefined') try { off = localStorage.getItem(KEY) === 'off' } catch { /* storage blocked: sound starts on */ }

export const muted = () => off
export const hush = () => track?.pause()
export function setMuted(m: boolean) { off = m; if (m) hush(); try { localStorage.setItem(KEY, m ? 'off' : 'on') } catch { /* the choice lasts for this page only */ } dispatchEvent(new CustomEvent('soundchange', { detail: m })) }
/** Length of the track in seconds. */
export const seconds = () => (track && Number.isFinite(track.duration) ? track.duration : 5.9)
/** Fetches the track. The browser moves on to the second file by itself when the first is missing. */
function prepare() {
  if (track) return track
  const a = (track = new Audio()); a.preload = 'auto'; for (const f of FILES) { const s = document.createElement('source'); s.src = f; a.append(s) }
  // Browsers block sound until the visitor touches the page. The first click, tap or key unlocks this element for later, without a sound.
  const unlock = () => { removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); if (!a.paused) return; const n = rings, back = () => { if (n === rings) { a.pause(); a.muted = false } }; a.muted = true; a.play().then(back, back) } // unless the same click has started the track for real
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock); return a
}
/** Plays from the start. Settles when the track ends or is stopped, with true, or with false when it could not be heard. Never hangs. */
export function ring(): Promise<boolean> {
  if (off) return Promise.resolve(false)
  const a = prepare(); rings++; a.pause(); a.muted = false; a.currentTime = 0
  return new Promise((done) => {
    let t = 0; const end = (heard: boolean) => { clearTimeout(t); a.removeEventListener('ended', yes); a.removeEventListener('pause', yes); done(heard) }, yes = () => end(true)
    t = window.setTimeout(() => { a.pause(); end(false) }, 4000) // still not started: give up, so it cannot begin late
    a.play().then(() => { clearTimeout(t); t = window.setTimeout(yes, seconds() * 1000 + 1200); a.addEventListener('ended', yes); a.addEventListener('pause', yes) }, () => end(false))
  })
}
