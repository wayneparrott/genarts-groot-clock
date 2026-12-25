import { guessLatitude } from "./daylight";

/** How the moon looks at one moment. */
export type MoonPhase = {
    /** How far the moon is past the sun, in radians: 0 is a new moon, π a full one, and it wanes from there to 2π. */
    angle: number,

    /** How much of its face is lit, from 0 to 1. */
    lit: number,

    /** How far it is turned from how it hangs in the north when it is highest, in radians counterclockwise. */
    turn: number
};

const RAD_PER_DEG = Math.PI / 180;
const DAY = 24 * 60 * 60 * 1000;
const EPOCH = Date.UTC(2000, 0, 1, 12);   // the formulas count days from here
const MOST_TURN = 0.45;                   // of a half moon, in radians

// Add ?moon=0.25 to the page address to see the moon at that share of its month: 0 is new, 0.5 is full.
const FIXED_PHASE = new URLSearchParams(location.search).get('moon');

/**
 * The phase is the same everywhere on earth, but in the southern half the moon is upside down.
 *
 * @param latitude - estimated from the clock if it is not known
 */
export function moonPhaseAt(time: Date, latitude = guessLatitude(time.getFullYear())): MoonPhase {
    const angle = FIXED_PHASE ? (Number(FIXED_PHASE) % 1 || 0) * 2 * Math.PI : moonAngle(time);
    // the lit side faces the sun below the horizon. A waxing moon is seen in the west in the evening,
    // a waning one in the east before dawn
    const lean = MOST_TURN * Math.sin(angle);
    return { angle, lit: (1 - Math.cos(angle)) / 2, turn: latitude < 0 ? Math.PI + lean : -lean };
}

/** From Jean Meeus, Astronomical Algorithms, chapter 48. Right to about an hour of the moon's month. */
function moonAngle(time: Date): number {
    const days = (time.getTime() - EPOCH) / DAY;
    const elongation = (297.8502 + 12.19074912 * days) * RAD_PER_DEG; // on average
    const sun = (357.5291 + 0.98560028 * days) * RAD_PER_DEG;         // since each was closest to the other
    const moon = (134.9634 + 13.06499295 * days) * RAD_PER_DEG;
    const angle = elongation + RAD_PER_DEG * (6.289 * Math.sin(moon) - 2.1 * Math.sin(sun)
        + 1.274 * Math.sin(2 * elongation - moon) + 0.658 * Math.sin(2 * elongation)
        + 0.214 * Math.sin(2 * moon) + 0.11 * Math.sin(elongation));
    const turn = 2 * Math.PI;
    return (angle % turn + turn) % turn;
}
