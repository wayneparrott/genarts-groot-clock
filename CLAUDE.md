# Groot Clock

A browser-only analog clock drawn as growing vines and leaves, using TypeScript, three.js and GSAP.

## Commands

- `npm ci` installs dependencies. Needs Node 22.15 or later.
- `npm start` serves the clock at http://localhost:8080.
- `npm run build` type-checks and writes the production build to `dist/`.

There are no automated tests. Check a visual or timing change by looking at it in a browser. The clock takes about 25 seconds to grow in. To check the hands, load the page with a faked `Date`, including at second 0, in minute 0, and just before noon and midnight.

## Layout

- `src/index.ts` is the entry point. It starts `GrootClock`; the demos are commented out there.
- `src/groot-clock.ts` is the clock: tuning constants at the top, scene in `populateScene()`, hands in `updateHandPositions()`.
- `src/leaf-fall.ts` sheds leaves, piles them up, blows part of the pile away and regrows leaves. Its tuning constants are at the top.
- `src/aardvark.ts` is the aardvark that digs in the pile: a GSAP timeline in `visit()` moves its `pose`, and `movePose()` bends the body to match. A visit without a pile takes a shorter path through `visit()`.
- `src/bird.ts` is the bird that perches on the ring. Its parts are stiff and `movePose()` turns them to match `pose`. On the perch `next()` picks one thing to do after another. Add a new one to its list there.
- `src/dial-name.ts` writes the maker's name and the small line above the 6 in vines. `setColors()` recolors them at any time.
- `src/visits.ts` decides when a creature visits. `GrootClock.scheduleVisits()` sets how often.
- `src/vine-tube.ts` draws a bendable tube of thin vines, used for the parts of the aardvark and the legs of the bird.
- `src/vine-strands.ts` draws thick, stiff vines, which the rest of the bird is woven from.
- `src/wood-sound.ts` makes all the sounds live from noise and sine waves: backgrounds, chimes, gusts, crunching leaves, and the bird and aardvark.
- `src/clock-sound.ts` is the leaf button and its panel, the saved settings and the timing of the hourly chime. The panel's markup and styles are in `src/index.html`.
- `src/themes.ts` holds the colors of each theme, and `ThemePainter` gives them to the vines and leaves.
- `src/theme-picker.ts` switches the theme from the panel and saves the choice.
- `src/util.ts` has the wobbly line, circle and gradient helpers.
- `src/lines.ts`, `src/circles.ts` and `src/crooked-lines-example.ts` are standalone demos.
- `src/three-component.ts` is the base class with the scene, camera, controls and render loop. It also re-exports three.js, so import three.js classes from it.

## Things to know

- `src/three-component.ts` turns off three.js color management so colors render as written. Turning it on changes the look of the vines and leaves.
- After upgrading three.js or GSAP, compare the clock before and after in a browser, including dragging and zooming, and run `npm audit`.
- The backgrounds are CSS on `body` in `src/index.html`, seen through the transparent canvas. They stay put when the clock is dragged or zoomed. To add a theme, add its background there, an option in the panel's `backdrop` select and its colors in `THEMES`. Without colors in `THEMES` the clock keeps its own. On a dark background, also add it to the `#sound-button` styles.
- A new vine or leaf on the clock needs `painter.addVine()` or `painter.addLeaf()` to follow the theme. The bird and the aardvark keep their own colors, so check that both stand out from a new background.
- Vines are drawn in by growing `dashSize` on a `LineDashedMaterial`, so each line needs its own material and `computeLineDistances()`.
- Hands rotate clockwise with negative angles. They never tween across 12: they tween to just short of a full turn, then reset to 0.
- Add `?leaf-pace=60` to the address to see an hour of falling leaves in a minute. It speeds up shedding, regrowth and browning, not the motion of each leaf. It slows down during a run of gusts, so their effect shows. Check the pile's shape after several gusts too: it should stay a triangle.
- Add `?aardvark` to the address to grow the clock quickly and see the aardvark visit again and again, or `?bird` for the bird. `?aardvark&bird` shows both. The bird flies off when the aardvark digs or a gust blows.
- Leaves on the vines are sprites. Fallen leaves are instances in one `InstancedMesh` with its own shader, so a deep pile stays cheap.
- In a gust the leaves on the clock swing from their stems and falling leaves drift. A new leaf on the clock needs `LeafFall.addVineLeaf()` if it can fall, or else `addWavingLeaf()`, to wave.
- The page stops drawing while its tab is hidden. `LeafFall.catchUp()` adds the leaves that fell in the meantime.
- Sound starts only after a click or key press, as browsers require. `ClockSound` plans the chime up to 90 seconds ahead on the audio clock, since timers slow down in a hidden tab, and plans it again if the two clocks drift apart. To check it, load the page with a faked `Date` just before an hour.
- Scene sounds hang on callbacks such as `LeafFall.onKick`, `Bird.onSing` and `Aardvark.onClick`, connected in `GrootClock.addSound()`. They play only along with a background.
- The hour hand creeps half a degree each minute.
- `NUMBERS` in `src/groot-clock.ts` lists the hours that get a number. `DIGITS` holds the strokes each digit is drawn with. A digit grows from the stroke point nearest to the ring, where its tendril ends, and the rest of its strokes branch from there.
- `SCRIPT` and `CAPITALS` in `src/dial-name.ts` hold only the letters in use. Add the missing ones before changing the words, and check that the lettering stays clear of the numbers.

## Deployment

Browsers keep files from GitHub Pages for 10 minutes. The build adds a hash to the script's address, so a new page never runs with an old script. Do not link to a file of our own from the page without such a hash.

A push to `master` publishes `dist/` to https://wayneparrott.github.io/genarts-groot-clock/ through `.github/workflows/pages.yml`. Pull requests only run the build.
