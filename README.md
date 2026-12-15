# bloom.

A quiet typing game. Every word you type grows a small garden at dusk.

**Play it:** https://bloom-typing.vercel.app

![The title screen: the word bloom. beside a single pink cosmos on a deep green-black background](docs/menu.jpg)

The game opens on a single flower. Press **begin** and the flower walks into the garden as a line of words drifts in. There is one mode, with no timer and no rules: type the word in front of you and keep going for as long as you like.

Each correct keystroke lifts a stem a little further. Leaves unfold as the word takes shape, and the moment you finish it the bud opens, in step with the next word gliding into place. Mistakes turn a letter soft rose and make the plant shiver; they never take anything away.

![Typing: three words on one line above a growing garden](docs/play.jpg)

## Design

- **One line of words.** Only two or three words are visible at a time, on a single horizontal track. The active word is nearly opaque white, the next one sits at about a third of that, and a finished word drifts left and dissolves. Every word keeps the same element for its whole life, and positions come from measured widths, so short and long words never make the line jump.
- **Botanical drawing.** Daisies, tulips, cosmos, poppies, wildflower clusters and arching bellflowers, all drawn procedurally in Canvas 2D. Petals have base-to-tip gradients and fine creases, leaves are two-toned either side of the midrib, stems carry a lit edge, and back rows dissolve into the dusk. A rare ranunculus turns up now and then.
- **Organic growth.** The stem extends along its own curve, leaves open from against the stem, a bud forms with colour at its tip, and the petals unfold one after another before settling with a breath of overshoot. Growth and bloom are driven by damped springs; the typing line uses exact critically damped motion, so it never bounces.
- **Composition.** Flowers keep to the lower part of the screen in a gentle dip beneath the words, with blue-noise spacing, drifts and varied heights. Clean words often bring a small companion wildflower that opens alongside, so the understorey fills in quickly. Older plants are retired gracefully, so the garden grows dense without ever crowding the line.
- **Sound.** Every effect is synthesized with the Web Audio API and tuned to F♯ major pentatonic, the key of the music, so nothing ever clashes. Keystrokes are a rounded wooden thock with a faint glass note that climbs the scale as the word fills, panned from left to right across it. The space bar adds a soft low thump and a kalimba note, and successive words walk a small melody, so a run of words sounds like a phrase. A bloom is a breath of petals and then a slow chord in a dark room reverb. Mistakes are a muted knock. Listen to [a short preview](docs/sound-preview.mp3).
- **Ambient music.** A calm, seamless 104-second loop fades in when you begin and can be switched off on its own. It is "Not To Notice" by Andrewkn, a CC0 track found through Openverse; see [public/audio/CREDITS.md](public/audio/CREDITS.md).
- **End of session.** Press <kbd>Esc</kbd> or **end**. The line fades, the camera eases back, and a few small numbers appear above the garden. Keep growing, save the garden, download a 2880×1800 image, or start a new one. Saved gardens live in the browser and open from **your gardens** on the title screen.

![The end of a session: name, five small statistics and a full garden](docs/results.jpg)

## How scores work

- **wpm** counts the characters of words typed correctly, plus their spaces, divided by five, per minute. Words submitted with mistakes don't count.
- **Accuracy** is correct keystrokes out of all keystrokes. A mistake you fix still counts against it.
- Pauses longer than three seconds stop the clock, so stepping away doesn't lower your speed.

Keys: <kbd>Enter</kbd> begins, <kbd>Esc</kbd> ends a session, <kbd>Ctrl</kbd>/<kbd>⌥</kbd> + <kbd>Backspace</kbd> deletes a word. Backspace can step back into the previous word only if it has a mistake.

## Accessibility and performance

- Reduced motion follows the system setting: transitions become instant and the garden stops swaying.
- Keyboard-only play, visible focus, and a live region that announces the current word.
- Works on phones with the native keyboard; the line shows fewer words on narrow screens.
- Keystrokes never re-render React. The word line is drawn imperatively and only animates while something is moving, and the garden runs in its own `requestAnimationFrame` loop that lowers resolution and detail if frames start to drop. In testing it held 120 fps at over 400 wpm with 70 flowers on screen.

![A long session: a full garden of daisies, poppies, cosmos and tulips beneath the line](docs/garden.jpg)

## Technology

- TypeScript, React 19 and Vite
- HTML Canvas 2D for the garden, with a dithered backdrop so the dark gradient never bands
- Web Audio API for sound
- `localStorage` for saved gardens and the sound and music settings

```
src/engine/   typing state machine, metrics, word list, seeded RNG
src/garden/   layout and growth simulation, plant geometry and shading, renderer
src/audio/    synthesized sound
src/store/    saved gardens and settings
src/ui/       React components and the imperative word stream
```

Gardens are deterministic: every plant comes from a seed, so a saved garden is a few kilobytes of JSON that can be redrawn at any size.

## Running it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

```bash
npm test          # unit tests (typing engine, metrics, garden determinism)
npm run build     # type-check and build to dist/
npm run preview   # serve the production build locally
```

## Deployment

The site is a static build. On Vercel, keep the detected Vite settings (build command `npm run build`, output directory `dist`). Any static host works.

## Acknowledgements

- Music: "Not To Notice" by [Andrewkn](https://freesound.org/people/Andrewkn), dedicated to the public domain under CC0 1.0 and found through [Openverse](https://openverse.org). Trimmed and looped for bloom.
- Typefaces, both under the SIL Open Font License and bundled through Fontsource:
  [Quicksand](https://github.com/andrew-paglinawan/QuicksandFamily) by Andrew Paglinawan, and
  [Fraunces](https://github.com/undercasetype/Fraunces) by Undercase Type.
- All flowers are drawn procedurally in code and all sound effects are synthesized. The only media files are the music loop, the screenshots and the sound preview in `docs/`.

## License

MIT. See [LICENSE](LICENSE).
