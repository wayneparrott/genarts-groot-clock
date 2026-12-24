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
- `src/util.ts` has the wobbly line, circle and gradient helpers.
- `src/lines.ts`, `src/circles.ts` and `src/crooked-lines-example.ts` are standalone demos.
- `src/three-component.ts` is the base class with the scene, camera, controls and render loop. It also re-exports three.js, so import three.js classes from it.

## Things to know

- `src/three-component.ts` turns off three.js color management so colors render as written. Turning it on changes the look of the vines and leaves.
- After upgrading three.js or GSAP, compare the clock before and after in a browser, including dragging and zooming, and run `npm audit`.
- Vines are drawn in by growing `dashSize` on a `LineDashedMaterial`, so each line needs its own material and `computeLineDistances()`.
- Hands rotate clockwise with negative angles. They never tween across 12: they tween to just short of a full turn, then reset to 0.
- The hour hand creeps half a degree each minute.
- `NUMBERS` in `src/groot-clock.ts` lists the hours that get a number. `DIGITS` holds the strokes each digit is drawn with.

## Deployment

A push to `master` publishes `dist/` to https://wayneparrott.github.io/genarts-groot-clock/ through `.github/workflows/pages.yml`. Pull requests only run the build.
