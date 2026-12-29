import { PerspectiveCamera, MathUtils as ThreeMath } from "./three-component";
import { drawTitle } from "./about";
import { gsap } from "gsap";

const STORAGE_KEY = 'groot-clock-opening';
const SEEN = 'seen';
const AGAIN = 'again';                    // someone asked to see it once more

// of the page address, that show something of their own
const OTHER_OPTIONS = ['aardvark', 'bird', 'wildlife', 'woodsman', 'flowers', 'fireflies', 'leaf-pace', 'new-year',
    'hour', 'month', 'moon', 'weather', 'wind', 'snow', 'storm', 'temperature', 'trust'];

const DEPART_SECS = 7.3;                  // the joke is over: a leaf blows away to the clearing, and the view follows it
const LAND_SECS = 10.3;                   // it lands, and the clock sprouts there
const WIDE_SECS = 14;                     // the view shows the whole scene
const SETTLE_SECS = [16.5, 20];           // a narrow view goes from there to where it starts otherwise
const SKIP_SECS = 1.4;

/** How much faster the clock grows than on other visits. It is done after about 26 seconds, just as without the opening. */
export const OPENING_GROW_SPEED = 1.5;

/** The times of the opening, for the brothers. */
export const OPENING = { depart: DEPART_SECS, land: LAND_SECS, wide: WIDE_SECS };

// what the view shows as the joke is played: the middle, and at least this much up and across
const CLOSE_X = [29.2, 27.6];             // on an upright phone, and on a wide screen
const CLOSE_Y = 20.2;
const CLOSE_HEIGHT = 15.4;
const CLOSE_WIDTH = 9.8;
const DRIFT = 1.07;                       // it starts this much farther away, and slowly moves in

const TREE_VIEW = { x: 9.5, width: 50 };  // shows both the clock and the brothers

type View = { x: number, y: number, height: number };

/** Whether to play the opening: on the first visit, or when someone asked for it. */
export function isOpeningDue(): boolean {
    const options = new URLSearchParams(location.search);
    if (options.has('opening')) return true;
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved == AGAIN) return true;
        // who follows a link to see something else gets to see that
        return saved != SEEN && !OTHER_OPTIONS.some(option => options.has(option));
    } catch {
        return false;                     // it would play each time
    }
}

/** Call once it plays. As long as it can't, as on another background, it still waits for its first time. */
export function markOpeningSeen(): void {
    try {
        localStorage.setItem(STORAGE_KEY, SEEN);
    } catch {
        // see isOpeningDue()
    }
}

/** Start the page over with the opening. */
export function watchOpeningAgain(): void {
    try {
        localStorage.setItem(STORAGE_KEY, AGAIN);
    } catch {
        // see isOpeningDue()
    }
    location.reload();
}

/**
 * The view of the opening, which plays on the first visit: close to the brothers in the old tree, where the
 * little one drops leaves on the big one. One leaf blows away to the clearing. The view follows it and pulls
 * back, and where the leaf lands the clock begins to grow. Woodsmen.playOpening() is what the brothers do.
 */
export class Opening {

    private time = { value: 0 };          // seconds
    private skipped = { value: 0 };       // how far the view has gone to its end, from 0 to 1
    private clock = gsap.timeline();
    private hasSprouted = false;
    private title = document.getElementById('opening-title');

    /**
     * @param distance - of the camera on other visits
     * @param sprout - has the clock grow
     * @param onEnd - called when the view is where it starts on other visits
     */
    constructor(private distance: number, private sprout: () => void, private onEnd: () => void) {
        const end = SETTLE_SECS[1];
        // the name of the app, so that people know where they are. It leaves along with the joke
        this.title.innerHTML = drawTitle();
        this.title.hidden = false;
        this.clock.call(() => this.hideTitle(), undefined, DEPART_SECS);
        this.clock.to(this.time, { value: end, duration: end, ease: 'none' }, 0);
        this.clock.call(() => this.grow(), undefined, LAND_SECS);
        this.clock.call(() => this.onEnd(), undefined, end);
    }

    /** Go to the clock at once. */
    skip(): void {
        if (this.skipped.value > 0) return;
        this.grow();
        this.hideTitle();
        gsap.to(this.skipped, { value: 1, duration: SKIP_SECS, ease: 'sine.inOut', onComplete: () => {
            this.clock.kill();
            this.onEnd();
        } });
    }

    private hideTitle(): void {
        this.title.classList.add('leaving');
        gsap.delayedCall(1, () => {
            this.title.hidden = true;
            this.title.innerHTML = '';
        });
    }

    private grow(): void {
        if (this.hasSprouted) return;
        this.hasSprouted = true;
        this.sprout();
    }

    /** Point the camera. Call before each frame, with the size of the canvas. */
    place(camera: PerspectiveCamera, width: number, height: number): void {
        const slope = 2 * Math.tan(camera.fov * Math.PI / 360);
        const view = this.viewAt(this.time.value, width / height, this.distance * slope);
        // Close up the camera stays where it is, and only a part of its picture shows. So the ring
        // looks the same as later on, and the forest is not seen from nearer than it is painted for
        const z = Math.max(this.distance, view.height / slope);
        const full = z * slope;
        const share = view.height / full;
        const pixels = height / full;
        camera.position.z = z;
        camera.filmOffset = 0;
        camera.setViewOffset(width, height, width / 2 + view.x * pixels - width * share / 2, height / 2 - view.y * pixels - height * share / 2,
            width * share, height * share);
    }

    private viewAt(time: number, aspect: number, usual: number): View {
        const ease = gsap.parseEase('sine.inOut');
        const share = (from: number, to: number) => ease(ThreeMath.clamp((time - from) / (to - from), 0, 1));
        const wideness = ThreeMath.clamp((aspect - 0.5) / 0.9, 0, 1);
        const close = Math.max(CLOSE_HEIGHT, CLOSE_WIDTH / aspect) * ThreeMath.lerp(DRIFT, 1, share(0, DEPART_SECS));
        // where the brothers would be out of view it goes farther away first, to show them with the clock
        const isNarrow = usual * aspect / 2 < TREE_VIEW.x + TREE_VIEW.width / 2;
        const settled = share(SETTLE_SECS[0], SETTLE_SECS[1]);
        const wide = isNarrow ? Math.max(usual, TREE_VIEW.width / aspect) : usual;
        const aside = isNarrow ? TREE_VIEW.x * share(LAND_SECS - 0.5, WIDE_SECS) * (1 - settled) : 0;

        const pan = share(DEPART_SECS, LAND_SECS);
        const pull = share(DEPART_SECS, WIDE_SECS);
        const x = ThreeMath.lerp(ThreeMath.lerp(CLOSE_X[0], CLOSE_X[1], wideness), 0, pan) + aside;
        const y = ThreeMath.lerp(CLOSE_Y, 0, pan);
        const height = ThreeMath.lerp(close * Math.pow(wide / close, pull), usual, settled);

        const rest = 1 - this.skipped.value;
        return { x: x * rest, y: y * rest, height: usual * Math.pow(height / usual, rest) };
    }
}
