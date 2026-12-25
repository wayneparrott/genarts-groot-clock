const FRONT_SPEED = 18;                   // how fast a gust crosses the view, in units per second
const LULL = 0.7;                         // the wind drops to this share of its usual strength between gusts

/** Across the view, from -1 for a storm that blows to the left to 1 for one to the right. */
export type Wind = { wind: number, gusts: number };

const { sin, abs, sign, min, max } = Math;

/**
 * The wind of the town, as it blows from one moment to the next: it drops and swells, and every swell
 * crosses the view from one side to the other.
 *
 * Call update() before each frame.
 */
export class Breeze {

    private time = Math.random() * 1000;
    private now: Wind = { wind: 0, gusts: 0 };

    /** @param now - `wind` is its usual strength, and `gusts` that of the strongest ones */
    update(seconds: number, now: Wind): void {
        this.time += seconds;
        this.now = now;
    }

    isStill(): boolean {
        return this.now.wind == 0 && this.now.gusts == 0;
    }

    /** How hard it blows at x right now, from -1 to 1. */
    at(x: number): number {
        const { wind, gusts } = this.now;
        const t = this.time - x * sign(wind) / FRONT_SPEED;
        // waves that never line up twice in the same way
        const swell = 0.5 + (sin(t * 0.31) + 0.7 * sin(t * 0.83 + 1) + 0.4 * sin(t * 1.57 + 2)) / 4.2;
        const gust = max(0, swell - 0.45) / 0.55;
        const extra = max(0, abs(gusts) - abs(wind));
        return max(-1, min(1, wind * (LULL + (1 - LULL) * 2 * swell) + sign(gusts) * extra * gust ** 1.5));
    }
}
