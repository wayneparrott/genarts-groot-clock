import { MathUtils } from "./util";

const WAIT_SECS = [14, 45];               // from one to the next, in a full thunderstorm
const FIRST_WAIT_SECS = [4, 10];
const BOLT_CHANCE = 0.45;                 // the others only light up the clouds
const THUNDER_DELAY_SECS = [2.5, 7];      // it is far away
const FADE_SECS = 0.28;
// when it flickers, and how brightly. Never more than three times within a second, as faster flashes can cause seizures
const FLICKERS = [[0, 0.7], [0.4, 1], [0.8, 0.45]];
const SECS = 2.2;
const AFTERGLOW_SECS = 1.2;               // of the single soft glow, for those who prefer less motion

const { random } = MathUtils;
const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Distant lightning, now and then during a thunderstorm.
 *
 * Call update() before each frame.
 */
export class Lightning {

    /** How bright it is right now, from 0 to 1. */
    glow = 0;
    /** The same for its bolt, if it has one that shows. */
    bolt = 0;
    /** Where it strikes, from 0 at the left edge of the view to 1. */
    x = 0.5;
    /** A random number that gives the bolt its shape. */
    seed = 0;

    private untilNext = random(FIRST_WAIT_SECS[0], FIRST_WAIT_SECS[1]);
    private age = SECS;
    private hasBolt = false;

    /** @param onThunder - called at each flash, with the seconds until its thunder is heard */
    constructor(private onThunder: (seconds: number) => void) {
    }

    /**
     * @param seconds - since the last frame
     * @param storm - how much of a thunderstorm there is, from 0 to 1
     */
    update(seconds: number, storm: number): void {
        this.age += seconds;
        if (storm > 0.3) {
            this.untilNext -= seconds * storm;
            if (this.untilNext <= 0) this.strike();
        } else if (storm == 0) this.untilNext = random(FIRST_WAIT_SECS[0], FIRST_WAIT_SECS[1]);

        if (this.age >= SECS) this.glow = 0;
        else if (prefersCalm.matches) this.glow = 0.5 * Math.sin(Math.PI * Math.min(1, this.age / AFTERGLOW_SECS));
        else {
            this.glow = Math.max(...FLICKERS.map(([at, bright]) =>
                this.age < at ? 0 : bright * Math.min(1, (this.age - at) / 0.05) * Math.exp(-(this.age - at) / FADE_SECS)));
            // fade out to nothing at the end
            this.glow *= Math.min(1, (SECS - this.age) / 0.5);
        }
        this.bolt = this.hasBolt && !prefersCalm.matches ? this.glow : 0;
    }

    private strike(): void {
        this.untilNext = random(WAIT_SECS[0], WAIT_SECS[1]);
        this.age = 0;
        this.hasBolt = Math.random() < BOLT_CHANCE;
        // beside the clock, where the trees leave some sky
        this.x = Math.random() < 0.5 ? random(0.1, 0.3) : random(0.64, 0.8);
        this.seed = Math.random() * 100;
        this.onThunder(random(THUNDER_DELAY_SECS[0], THUNDER_DELAY_SECS[1]));
    }
}
