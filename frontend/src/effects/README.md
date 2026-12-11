# Manga effects and Linkcraft theme

This folder contains the optional visual effects, the On/Off control, and the Light/Dark/Auto theme control. It does not own application routes, data, or API behavior.

- `EffectsProvider.jsx` stores preferences safely and disables motion effects for reduced-motion or low-power devices.
- `PageTransition.jsx` adds a non-blocking route wipe, the once-per-session home intro, and success banners.
- `CustomCursor.jsx` and `ClickBurst.jsx` add optional pointer-only decoration.
- `SpeedLines.jsx`, `useReveal.js`, and `effects.css` provide shared visual pieces and scroll reveals.

Remove the imports and provider in `App.jsx` and `main.jsx` if the effects layer needs to be removed. The Linkcraft color tokens live in `src/index.css`.
