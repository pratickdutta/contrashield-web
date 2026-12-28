# Frontend specification

- **Routes:** `/` (scroll story), `/trials/`, `/armour/`, `/notes/`, 404. All prerendered; text works without scripts or WebGL.
- **Colours:** ink `#0d0c0c`, off-white `#f3ede6`, vermilion `#c4120a`, light vermilion `#ff6a55`, brass `#d3a35a`, paper `#ece2cf`.
- **Type:** Zen Antique (display), Zen Kaku Gothic New (text), M PLUS 1 Code (code). Self-hosted.
- **Motion:** Lenis is the only scroll system. Reduced motion and "Pause motion" give still pictures.
- **Opening screen:** lifts when the scene is ready (1.5 s minimum, 3 s maximum, still picture until then); the sound plays on behind it.
- **Trials states:** ready, running, broke, held, stopped, error.
- **Accessibility:** keyboard operable, visible focus, 44px targets, usable at 320px.
