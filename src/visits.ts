import { MathUtils } from "./util";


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
     * @param visit - starts a visit, and calls onLeft when it is over. `called` is whether someone asked for it
     * @param firstWait - picks the seconds until the first visit
     */
    constructor(private nextWait: () => number, private canVisit: () => boolean, private retrySecs: number,
        private visit: (onLeft: () => void, called: boolean) => void, firstWait = nextWait) {
        this.untilNext = firstWait();
    }

    /** Whether a visit is going on. */
    get isOn(): boolean {
        return this.untilNext == Infinity;
    }

    /** The seconds until the next visit is due. */
    get dueIn(): number {
        return this.untilNext;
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
        this.start(false);
    }

    /** Start a visit right away, whether or not it is a good time. Does nothing during a visit. */
    call(): void {
        if (!this.isOn) this.start(true);
    }

    /** Start the next visit early. @returns whether it did, as it has to be a good time */
    hurry(): boolean {
        if (this.isOn || !this.canVisit()) return false;
        this.start(false);
        return true;
    }

    /** Wait anew, after a visit was broken off. */
    postpone(): void {
        this.untilNext = this.nextWait();
    }

    private start(called: boolean): void {
        this.untilNext = Infinity;
        this.visit(() => this.untilNext = this.nextWait(), called);
    }
}


const QUIET_SECS = [6, 18];               // the longest that nobody is there

/**
 * Keeps a scene from being empty for long: soon after the last creature has left, the one that is due
 * next comes early. So those that come rarely still do.
 *
 * Call update() before each frame.
 */
export class Company {

    private untilNext = QUIET_SECS[0];

    /**
     * @param seconds - since the last frame
     * @param creatures - the ones that count as company
     */
    update(seconds: number, creatures: Visits[]): void {
        if (creatures.some(({ isOn }) => isOn)) {
            this.untilNext = MathUtils.random(QUIET_SECS[0], QUIET_SECS[1]);
            return;
        }
        this.untilNext -= Math.min(seconds, 0.1); // not right away after a break
        if (this.untilNext > 0) return;
        [...creatures].sort((a, b) => a.dueIn - b.dueIn).some(visits => visits.hurry());
    }
}


/** A creature that can be called. */
export type Performer = {
    visits: Visits,
    /** whether nothing is in its way right now */
    canCome: () => boolean
};

const PARADE_GAP_SECS = [3, 7];           // from one creature to the next
const PATIENCE_SECS = 30;                 // give up on the rest if they can't come for this long

/**
 * Has several creatures come soon after each other, in the order given. One that can't come yet
 * lets others go first.
 *
 * Call update() before each frame.
 */
export class Parade {

    private waiting = new Array<Performer>();
    private untilNext = 0;

    /** @param onEnd - called when all have come */
    constructor(private onEnd: () => void) {
    }

    start(performers: Performer[]): void {
        this.waiting = [...performers];
        this.untilNext = 0;
    }

    /** @param seconds - since the last frame */
    update(seconds: number): void {
        if (!this.waiting.length) return;
        this.untilNext -= seconds;
        if (this.untilNext > 0) return;
        const next = this.waiting.findIndex(({ canCome }) => canCome());
        if (next >= 0) {
            this.waiting.splice(next, 1)[0].visits.call();
            this.untilNext = MathUtils.random(PARADE_GAP_SECS[0], PARADE_GAP_SECS[1]);
        } else if (this.untilNext < -PATIENCE_SECS) {
            this.waiting = [];
        }
        if (!this.waiting.length) this.onEnd();
    }
}
