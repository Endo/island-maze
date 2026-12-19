# Custom Audio Overrides (`public/audio/`)

Island Steps comes with built-in Web Audio sound effects that work out of the box with zero audio files required.

If you want to customize any sound effect or add background music, drop `.mp3` files into this `public/audio/` folder using the exact filenames below. Missing files are automatically skipped and fall back to the built-in synthesizer.

## Background Music
- `music-menu.mp3` — Looping music on the Start Screen and Story Islands Overworld (volume `0.30`).
- `music-game.mp3` — Looping music during early island chapters 1–3 (volume `0.30`).
- `music-ruins.mp3` — Looping mysterious runic/crystal music during chapters 4–6 (volume `0.30`).
  *(Tip: missing tracks automatically fall back to whichever music file is present, with smooth 350ms crossfading!)*

## Optional Sound Effect Overrides
- `fox.mp3` — Voice cue when selecting the Fox explorer.
- `cat.mp3` — Voice cue when selecting the Cat explorer.
- `capybara.mp3` — Voice cue when selecting the Capybara explorer.
- `gem.mp3` — Chime when picking up a bonus crystal gem.
- `level-enter.mp3` — Flourish when entering a level.
- `delete-swoosh.mp3` — Airy swoosh when removing or clearing steps.
- `victory.mp3` — Celebratory fanfare when winning a level.
- `splash.mp3` — Water splash when falling into water.
- `click.mp3` — Tactile UI button click.
