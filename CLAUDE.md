# Groot Clock

A browser-only analog clock drawn as growing vines and leaves, using TypeScript, three.js and GSAP.

## Commands

- `npm ci` installs dependencies. Needs Node 22.15 or later.
- `npm start` serves the clock at http://localhost:8080.
- `npm run build` type-checks and writes the production build to `dist/`.

There are no automated tests. Check a visual or timing change by looking at it in a browser. The clock takes about 25 seconds to grow in. To check the hands, load the page with a faked `Date`, including at second 0, in minute 0, and just before noon and midnight.

When a change alters what a visitor sees or does, update `README.md` in the same pull request. When it adds a file, an address option or a rule to follow, update this file.

`screenshot-animated.gif` in the README and `screenshot.png` show the forest clearing. Take them again when the look of the clock changes a lot. They were made in headless Chromium with `?leaf-pace=60&wildlife&hour=10&month=7`, by replacing `Date`, `performance.now()`, `requestAnimationFrame()` and `setInterval()` with a clock that moves 0.15 seconds per frame. That gives smooth frames without a graphics card.

## Layout

- `src/index.ts` is the entry point. It starts `GrootClock`; the demos are commented out there.
- `src/groot-clock.ts` is the clock: tuning constants at the top, scene in `populateScene()`, hands in `updateHandPositions()`.
- `src/digits.ts` has the strokes of the digits 0 to 9, for the numbers on the clock and the thermometer.
- `src/leaf-fall.ts` sheds leaves, piles them up, blows part of the pile away and regrows leaves. Its tuning constants are at the top.
- `src/aardvark.ts` is the aardvark that digs in the pile: a GSAP timeline in `visit()` moves its `pose`, and `movePose()` bends the body to match. A visit without a pile takes a shorter path through `visit()`.
- `src/bird.ts` is the bird that perches on the ring. Its parts are stiff and `movePose()` turns them to match `pose`. On the perch `next()` picks one thing to do after another. Add a new one to its list there.
- `src/dial-name.ts` writes the maker's name and the small line above the 6 in vines. `setColors()` recolors them at any time.
- `src/author-mark.ts` signs the picture with the author's initials, WP, in its bottom left corner. It hangs on the camera and is sized in pixels, so it stays put when the clock is moved or zoomed. The link over it is `#author-link` in `src/index.html`, which has to cover the mark if that moves or grows. The mark's colors are `mark` in `THEMES`, or `FOREST_COLORS`.
- `src/vine-lettering.ts` has the handwritten letters, and writes text in vines. The dial name and the author's mark are both made with it.
- `src/visits.ts` decides when a creature visits. `GrootClock.scheduleVisits()` sets how often. Its `Company` keeps animals in the forest most of the time: `QUIET_SECS` after the last one left, whoever is due next comes early, if it is a good time for it. Add a new animal of the forest to `Forest.company`. The butterflies are too small to count and the woodsmen come too often, and the other backdrops stay calm. Its `Parade` has all the animals come soon after each other, for the "Call the animals" button in the panel. Add a new animal to `GrootClock.startParade()`, or to `Forest.shuffleAnimals()` if it lives in the forest.
- `src/vine-tube.ts` draws a bendable tube of thin vines, used for the parts of the aardvark and the legs of the bird.
- `src/vine-strands.ts` draws thick, stiff vines, which the rest of the bird is woven from.
- `src/wood-sound.ts` makes all the sounds live from noise and sine waves: backgrounds, chimes, gusts, crunching leaves, rain and the animals.
- `src/clock-sound.ts` is the leaf button, the Sound tab of its panel with the saved settings, and the timing of the hourly chime. The panel's markup and styles are in `src/index.html`.
- `src/scene-panel.ts` switches between the tabs of the panel, and has the settings of the forest in the Scene tab: rain, snow and mist, the thermometer, and the town whose weather they follow.
- `src/preview.ts` has what someone wants to see instead of the real conditions, and reads `hour`, `month`, `moon`, `wind`, `snow`, `storm` and `fireflies` from the page address. `src/preview-panel.ts` is the Preview tab, which changes the same `Preview` while the clock runs. `Forest.setPreview()` puts it on top of the real conditions.
- `src/themes.ts` holds the colors of each theme, and `ThemePainter` gives them to the vines and leaves.
- `src/gradients.ts` has the gradient helpers for these colors.
- `src/leaf-seasons.ts` decides when leaves bud, turn and fall, and their colors through the year. Its tuning constants are at the top. `GrootClock.updateSeason()` passes the month on to the clock, the leaf fall and the forest.
- `src/theme-picker.ts` switches the theme from the panel and saves the choice.
- `src/forest.ts` is the forest clearing: flat pictures around the clock that always face the camera, and the ropes the clock hangs from. `src/forest-art.ts` paints the pictures. `src/daylight.ts` has the colors of its light through the day, and estimates sunrise and sunset from the date. `src/moonlight.ts` turns the vines of the clock silver at night.
- `src/moon-phase.ts` works out the real phase of the moon from the date. `Forest.createMoon()` draws it, and the `MOON_` constants in `src/forest.ts` set how much a full moon brightens the beams and the woods.
- `src/forest-floor-art.ts` paints the forest floor: grass, ferns, stones and the fallen log, and the tall plants in the corners. `STONES` and `LOG` have their places, which `src/forest-snow-art.ts` covers with snow.
- `src/forest-flowers-art.ts` paints the wildflowers of the forest. `BLOSSOMS` tells the butterflies where they can sit down.
- `src/forest-animals.ts` has the squirrel, the deer, the owl and the butterflies of the forest. Each is made of flat pictures, painted in `src/forest-animals-art.ts`, that turn around their joints: a GSAP timeline in `plan()` moves its `pose`, and `movePose()` moves the parts to match. The owl is painted from the side for its flight and from the front for the perch, and `front` in its pose changes over between them. `Forest.scheduleVisits()` sets how often they come, and at what time of day.
- `src/woodsmen.ts` has the woodsman, a boy of 4 or 5, and his little brother of about 2, who peek out of the forks of the old tree. Both are blond with blue eyes, and the little one has a longer, narrower face. They are built like the animals of the forest, and painted in `src/woodsmen-art.ts`. Either can be in the upper fork, see `LOWER_FORK` and `UPPER_FORK`. They are built twice: `farBig` and `farLittle` are smaller and paler, and lean out from behind the nearest row of far trees, `FAR_SHARE` of the time. `Forest.findHideouts()` picks the trunks in view that are wide enough and do not fade behind the clock, from what `paintWoods()` tells about them, and `planFar()` is what they do there. `Woodsmen.planBoth()` is what they do together in the old tree, and `BOTH_SHARE` how often they come together. Their heads are behind the tree, and their fingers and lanterns are in front of its wood. `Forest.callWoodsmen()` brings both out, for the Preview tab, in the old tree and behind the far ones in turn, and `Forest.pointAt()` has them duck when the pointer comes near.
- `src/forest-weather.ts` is the weather of the forest: mist that thickens now and then, showers, snow, and drips from the branch and the clock after a shower. `snowCover` is how much snow lies, which `Forest.updateLight()` shows. `setPlan()` chooses between random weather, none, and that of a town. Timelines move `now`, which `Forest.updateLight()` also uses to darken the scene. The shaders place each drop from the time, so nothing is moved per frame. `calm` dims the fireflies: none show in any rain, snow or fog, or while snow lies.
- `src/breeze.ts` turns the wind of the town into what blows at one place right now: gusts that cross the view. `src/lightning.ts` times the distant lightning, and the sky shader in `src/forest.ts` draws it.
- `src/forest-snow-art.ts` paints the snow that lies on the ground, the branch and the clock.
- `src/thermometer.ts` is the thermometer on the trunk: a carved scale, and a vine that is painted anew whenever its height or the warmth changes. `TRUNK` in `src/forest-art.ts` has the shape of the trunk.
- `src/local-weather.ts` looks up towns and their weather at Open-Meteo, every 15 minutes while the forest needs it. `SKIES` has how much rain, snow and mist each weather code brings, and `windAcross()` turns the wind into one across the view.
- `src/animal-light.ts` lets the light of the forest fall on the aardvark, the bird and the leaf pile, and turns the pink vines of the aardvark brown there. `Forest.updateLight()` sets it.
- `src/util.ts` has the wobbly line, circle and gradient helpers.
- `src/lines.ts`, `src/circles.ts` and `src/crooked-lines-example.ts` are standalone demos.
- `src/three-component.ts` is the base class with the scene, camera, controls and render loop. It also re-exports three.js, so import three.js classes from it.

## Things to know

- `src/three-component.ts` turns off three.js color management so colors render as written. Turning it on changes the look of the vines and leaves.
- After upgrading three.js or GSAP, compare the clock before and after in a browser, including zooming, and run `npm audit`.
- The backgrounds are CSS on `body` in `src/index.html`, seen through the transparent canvas. They stay put when the clock is moved or zoomed. The option marked `selected` in the panel's `backdrop` select is the theme for anyone who has not picked one. To add a theme, add its background there, an option in the panel's `backdrop` select and its colors in `THEMES`. Without colors in `THEMES` the clock keeps its own. On a dark background, also add it to the `#sound-button` styles.
- A new vine or leaf on the clock needs `painter.addVine()` or `painter.addLeaf()` to follow the theme. The bird and the aardvark keep their own colors, except in the forest, so check that both stand out from a new background.
- The forest clearing is the one backdrop that is part of the three.js scene. `GrootClock.setBackdrop()` shows it, and it draws its own sky. It hides the ground vines, as it has grass. It zooms along with the clock, so check it zoomed all the way out. `START_DISTANCE` in `src/forest.ts` sets how far away the view starts, for every backdrop. `PAINTED_FROM` is the distance the pictures are painted for, so leave that one alone.
- On touch screens the canvas is drawn at least 980 pixels across, by `getPixelRatio()` in `src/three-component.ts`, so the vines stay fine and sharp. So `canvas.width` can differ from `canvas.clientWidth`. Check a change to the panel at phone size, upright and sideways, with the thermometer on. Keep its text fields at 16 pixels or more, as iPhones zoom in on smaller ones.
- The clock always faces the viewer. `GrootClock.createControls()` turns off the rotation of `OrbitControls`, and the forest is painted for that one view. The controls move `viewpoint`, and `placeCamera()` keeps the camera itself in front of the clock and shifts its picture for a slide to the side. Do not move the camera sideways, or one side of the ring looks thicker than the other.
- The far trees fade behind the clock, so that the dial stays calm wherever they stand. `CLEARED` and `CLEARING_EDGE` in `src/forest.ts` set how much and how far. The ground under them is a picture of its own, `paintWoodsFloor()`, and does not fade. Paint trees only in `paintWoods()`.
- The leaves of the trees and the plants on the ground are painted anew when the month changes, see `LeafyPicture` in `src/forest-art.ts`. Pick random places for them once, outside of `paint()`, or they would jump.
- Things on the forest floor are larger the lower they are in the view, by `nearness()` in `src/forest-floor-art.ts`. `CLEARING` there keeps the ground under the clock free. `CORNERS` in `src/forest.ts` places the tall plants in the corners of the start view and of the farthest one, so in between they stand in the meadow: check all three, and a phone.
- The forest pictures are painted as by day, and their shader tints them. A new picture needs `woodsLight` or `nearLight` as its `light`. Add `?hour=21.5` to the address to see the forest at that hour, and check that the hands are easy to read at dawn, noon, sunset, dusk and night. The dial is dark at night, so a new vine on it needs `moonlight.shineOn()`, or `moonlight.shade()` if it should stay in the background.
- What is drawn behind the clock has to count as opaque and use `CustomBlending`, as in `Forest.addPicture()`. three.js draws transparent things after the opaque vines, so they would cover the clock.
- Vines are drawn in by growing `dashSize` on a `LineDashedMaterial`, so each line needs its own material and `computeLineDistances()`.
- Hands rotate clockwise with negative angles. They never tween across 12: they tween to just short of a full turn, then reset to 0.
- Add `?leaf-pace=60` to the address to see an hour of falling leaves in a minute. It speeds up shedding, regrowth and browning, not the motion of each leaf. It slows down during a run of gusts, so their effect shows. Check the pile's shape after several gusts too: it should stay a triangle.
- Add `?aardvark` to the address to grow the clock quickly and see the aardvark visit again and again, or `?bird` for the bird. `?aardvark&bird` shows both. The bird flies off when the aardvark digs or a gust blows.
- Add `?wildlife` to the address to see the animals of the forest again and again. Together with `?hour=12` it shows the squirrel, the deer and the butterflies, and with `?hour=23` the owl and the deer.
- Add `?woodsman` to the address to see the woodsmen again and again. Check them with `?hour=12`, `?hour=23`, `?month=1` and `?snow`, as they have lanterns at night and hats and scarves in winter, and drop snow instead of leaves while it lies. Check each brother in each fork. `LOWER_FORK_PLACE` and `UPPER_FORK_PLACE` in `src/forest-art.ts` are where their faces are: keep leaves and twigs away from there. They come only while the lower fork or a hideout is in view, which is not so on an upright phone until it is zoomed out. Among the far trees, check each brother on both sides of a trunk, and that nothing of him shows on the other side. `hiddenBelow` hides what would show under a limb as they slide down, so check that after changing `BRANCH` or `CROWN`.
- Call them the woodsmen, and keep them characters of our own. The brothers always get along: they smile and laugh, and never frown at each other.
- Add `?moon=0.25` to the address to see the moon at that share of its month: 0 is new, 0.25 the first quarter, 0.5 full and 0.75 the last quarter. By day it needs `?hour=22` too. `light.moon` in `src/daylight.ts` tells how much it is night, whatever the phase, and the clock and the animals go by that. So check that both are easy to see at new moon.
- The flowers and the butterflies are also gone in winter, by `isWinter()` in `src/daylight.ts` and the latitude of the town. Add `?month=7` to the address to see the forest and the leaves in July. Check a change to the leaves in months 1, 4, 7, 10 and 11, and with a theme that has its own colors. In winter `?wildlife` needs it to show the butterflies.
- The fireflies stay away until the town and its weather are known, and suit them: `isFireflySeason()` in `src/daylight.ts` and `suitsFireflies()` in `src/local-weather.ts`. Then `Forest.updateFireflies()` lets out one after another. Add `?fireflies` to the address to see them on any dry night, quickly. Together with `?hour=22` it works by day.
- To add an effect to the preview, add it to `Preview` and to `previewFromAddress()` in `src/preview.ts`, and give it a control in the Preview tab. A preview is never saved, and changes within seconds: `ForestWeather.setPlan()` takes a tenth of its usual time for it. The moon stays tonight's in a preview of another season. The leaves are painted anew only once the slider rests, as that takes a moment.
- Add `?weather` to the address to see a shower within seconds, and again and again. `Forest.onRain` passes how hard it rains on to the sound.
- Add `?snow` to the address to see the forest in snow. It follows the snowfall and the depth of the snow in the town, and never comes at random. The flowers and the butterflies are gone while any snow falls or lies.
- Add `?wind=25` to the address to see a wind of 25 miles per hour, or `?wind=-25` for one to the left. It goes together with `?snow`, `?wildlife` and `?leaf-pace=20`. Wind goes from -1 to 1 in the code, and above 0 it blows to the right. It comes only from the town, never at random.
- Add `?storm` to the address to see a thunderstorm. Keep the lightning to at most three flashes within a second, as faster ones can cause seizures. With reduced motion set on the device it is a single soft glow.
- The wind of the town can blow for hours, unlike the gusts that wear down a tall pile. So it does not count for `LeafFall.isWindy()`, which keeps the bird and the aardvark away, and the pile still has to grow and stay a triangle in it.
- `CROWN` in `src/forest-art.ts` has the limbs of the old tree above the branch, and its first one carries the trunk on to the treetop. Their leaves are the clusters in `paintFoliage()`, and their snow is in `paintBranchSnow()`. From `CROWN_BASE` up the wood, the leaves and the snow lean together in the wind. When changing the crown, zoom all the way out and look at it in January too, when it is bare.
- The branch moves in the wind by `branchDip` and `branchShape()`. What is on the branch has to move along: set `onBranch` for a picture, or add it to the height as for the squirrel.
- Add `?temperature=88` to the address to see that temperature, in Fahrenheit, on the tree without asking the weather service. Check a cold, a warm and a night view, and Celsius with its numbers below 0.
- The clock contacts no other server until someone enters a town. Keep it that way. The coordinates sent are rounded. The free service is for non-commercial use, and its license asks for the link in the panel.
- Leaves on the vines are sprites. Fallen leaves are instances in one `InstancedMesh` with its own shader, so a deep pile stays cheap.
- In a gust the leaves on the clock swing from their stems and falling leaves drift. A new leaf on the clock needs `LeafFall.addVineLeaf()` if it can fall, with the seed from `painter.addLeaf()`, or else `addWavingLeaf()`, to wave.
- The page stops drawing while its tab is hidden. `LeafFall.catchUp()` adds the leaves that fell in the meantime.
- Sound starts only after a click or key press, as browsers require. `ClockSound` plans the chime up to 90 seconds ahead on the audio clock, since timers slow down in a hidden tab, and plans it again if the two clocks drift apart. To check it, load the page with a faked `Date` just before an hour.
- Scene sounds hang on callbacks such as `LeafFall.onKick`, `Bird.onSing` and `Aardvark.onClick`, connected in `GrootClock.addSound()`. They play only along with a background.
- The birds sing by `Forest.birdsong`: in full, only single calls in winter or while snow lies, and hardly at all while it snows or rains hard. The season counts for every backdrop, by the same `isWinter()` as the flowers. To compare, add `?bird&month=7`, `?bird&month=1` or `?bird&snow` to the address and turn on the sound. The owl is not affected.
- The hour hand creeps half a degree each minute.
- `NUMBERS` in `src/groot-clock.ts` lists the hours that get a number. `DIGITS` in `src/digits.ts` holds the strokes each digit is drawn with, also on the thermometer. A digit grows from the stroke point nearest to the ring, where its tendril ends, and the rest of its strokes branch from there.
- `SCRIPT` in `src/vine-lettering.ts` and `CAPITALS` in `src/dial-name.ts` hold only the letters in use. Add the missing ones before changing the words, and check that the lettering stays clear of the numbers.

## Deployment

Browsers keep files from GitHub Pages for 10 minutes. The build adds a hash to the script's address, so a new page never runs with an old script. Do not link to a file of our own from the page without such a hash.

A push to `master` publishes `dist/` to https://wayneparrott.github.io/genarts-groot-clock/ through `.github/workflows/pages.yml`. Pull requests only run the build.
