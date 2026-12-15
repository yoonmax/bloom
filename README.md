# bloom.

A quiet typing game. Every word you type grows a living garden.

**Play it:** https://bloom-typing.vercel.app

![bloom. in light mode: a passage of words above a meadow of procedural flowers](docs/play-light.png)

Each correct keystroke lifts a stem a little further. Leaves unfold as the word takes shape, and when you finish it the bud opens into a flower. Mistakes make a plant shiver; they never take anything away. Over a session the flowers settle into a garden that is yours alone, and you can keep it.

## Features

- **Three modes.** *Zen* has no timer. *Sprint* runs for 15, 30, 60 or 120 seconds. *Garden* lets you write anything you like and choose the plant and palette as you go.
- **A procedural garden.** Daisies, tulips, cosmos, poppies, wildflower clusters and arching bellflowers, each with its own way of growing: poppy buds nod until the word is done and then lift their heads, cosmos branch, tulips ripen from green. A rare ranunculus turns up now and then.
- **Real motion.** Growth is driven by damped springs and keystroke impulses. A slow breeze moves across the garden, and each plant also sways on its own phase. Pollen drifts up from fresh blooms during a streak.
- **Honest metrics.** Net wpm, raw wpm, keystroke accuracy, corrected and uncorrected mistakes, and streaks. See *How scores work* below.
- **Your garden collection.** Save gardens to the browser, rename them, replay their growth and download them as clean, high-resolution images (2880×1800).
- **Soft, synthesized sound.** Built with the Web Audio API. Nothing is sampled, so there are no audio licences to worry about.
- **Light and dark themes**, five palettes (Meadow, Spring, Dusk, Autumn, Frost), three garden densities, three caret styles and three text sizes.
- **Accessible.** Keyboard navigation, visible focus, reduced-motion support (system setting or manual), mistakes marked by underlines as well as colour, and screen-reader labels.
- **Responsive.** Works on phones and tablets with the native keyboard. The garden adapts its resolution and detail if frames start to drop.

![Dark mode with the Dusk palette](docs/play-dark.png)

![Results after a session](docs/results.png)

## How scores work

- **wpm** counts the characters of words typed correctly, plus their spaces, divided by five, per minute. Words submitted with mistakes don't count.
- **Raw wpm** counts every keystroke.
- **Accuracy** is correct keystrokes out of all keystrokes. A mistake you fix still counts against it.
- In Zen and Garden, pauses longer than three seconds stop the clock. Sprint uses the wall clock.

Keys: <kbd>Tab</kbd> restarts, <kbd>Esc</kbd> finishes a session, <kbd>Ctrl</kbd>/<kbd>⌥</kbd> + <kbd>Backspace</kbd> deletes a word.

## Technology

- TypeScript, React 19 and Vite
- HTML Canvas 2D for the garden: a single `requestAnimationFrame` loop, kept apart from React
- GSAP for the results choreography
- Web Audio API for sound
- `localStorage` for settings and saved gardens

The code is split so gameplay and rendering never depend on each other:

```
src/engine/   typing state machine, metrics, word lists, seeded RNG
src/garden/   garden layout and growth simulation, plant geometry, renderer
src/audio/    synthesized sound
src/store/    settings and saved gardens
src/ui/       React components
```

Gardens are deterministic: every plant comes from a seed, so a saved garden is a few kilobytes of JSON that can be redrawn at any size.

## Running it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

### Other commands

```bash
npm test          # unit tests (typing engine, metrics, garden determinism)
npm run build     # type-check and build to dist/
npm run preview   # serve the production build locally
```

## Deployment

The site is a static build. On Vercel, import the repository and keep the detected Vite settings (build command `npm run build`, output directory `dist`). Any static host works.

## Acknowledgements

- Typefaces, all under the SIL Open Font License, bundled through Fontsource:
  [Fraunces](https://github.com/undercasetype/Fraunces) by Undercase Type,
  [Newsreader](https://github.com/productiontype/Newsreader) by Production Type, and
  [Figtree](https://github.com/erikdkennedy/figtree) by Erik Kennedy.
- Passages are from public-domain works by Emerson, Whitman, Muir, Thoreau, Blake, Dickinson, Wordsworth, Shakespeare, Keats, Rossetti, Burnett and Tennyson.
- All flowers are drawn procedurally in code. There are no image or audio assets apart from the screenshots in `docs/`.

## License

MIT. See [LICENSE](LICENSE).
