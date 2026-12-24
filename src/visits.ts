/**
 * Decides when a creature visits the clock: again and again, after a random wait.
 *
 * Call update() before each frame.
 */
export class Visits {

    private untilNext: number;

    /**
     * @param nextWait - picks the seconds from one visit to the next
     * @param canVisit - checked when a visit is due
     * @param retrySecs - when to check again if it can't
     * @param visit - starts a visit, and calls onLeft when it is over
     */
    constructor(private nextWait: () => number, private canVisit: () => boolean, private retrySecs: number,
        private visit: (onLeft: () => void) => void) {
        this.untilNext = nextWait();
    }

    /** @param seconds - since the last frame */
    update(seconds: number): void {
        // after a break, as when the page was hidden, there is time to notice the clock first
        this.untilNext = seconds > 2 ? Math.max(10, this.untilNext - seconds) : this.untilNext - seconds;
        if (this.untilNext > 0) return;
        if (!this.canVisit()) {
            this.untilNext = this.retrySecs;
            return;
        }
        this.untilNext = Infinity;
        this.visit(() => this.untilNext = this.nextWait());
    }
}
