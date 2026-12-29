const STORAGE_KEY = 'groot-clock-aardvark';

// Good touches until it is an acquaintance, a friend and an old friend. A child should get to the last within
// a few minutes, and see the first change soon.
const TOUCHES = [2, 5, 10];
const HUFF_COST = 0.5;                    // less than a touch earns, so even a child that keeps poking makes friends

/** How well it knows someone. */
export enum Bond { Stranger, Acquaintance, Friend, OldFriend }


/**
 * How much the aardvark trusts whoever touches it. It remembers that in this browser only, and time away
 * costs nothing.
 */
export class AardvarkTrust {

    private touches = 0;
    private previewed?: number;           // touches in a preview, which are never saved

    constructor() {
        try {
            const saved = Number(localStorage.getItem(STORAGE_KEY));
            if (saved > 0) this.touches = Math.min(saved, TOUCHES[TOUCHES.length - 1]);
        } catch {
            // no access to it
        }
    }

    get bond(): Bond {
        return TOUCHES.filter(touches => this.current >= touches).length;
    }

    /** The bond in a preview, which grows as the real one does but leaves that alone. Without a preview there is none. */
    get preview(): Bond | undefined {
        return this.previewed === undefined ? undefined : this.bond;
    }

    set preview(bond: Bond | undefined) {
        this.previewed = bond === undefined ? undefined : startOf(bond);
    }

    /** A gentle touch. */
    grow(): void {
        this.save(Math.min(this.current + 1, TOUCHES[TOUCHES.length - 1]));
    }

    /** Someone kept poking it. It never costs the bond. */
    shrink(): void {
        this.save(Math.max(this.current - HUFF_COST, startOf(this.bond)));
    }

    private get current(): number {
        return this.previewed ?? this.touches;
    }

    private save(touches: number): void {
        if (this.previewed !== undefined) {
            this.previewed = touches;
            return;
        }
        this.touches = touches;
        try {
            localStorage.setItem(STORAGE_KEY, String(touches));
        } catch {
            // it lasts until the page closes
        }
    }
}

const startOf = (bond: Bond) => bond ? TOUCHES[bond - 1] : 0;
