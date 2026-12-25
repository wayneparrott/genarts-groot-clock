import { Color, MathUtils } from "./three-component";
import { guessLatitude, isTropical } from "./daylight";
import { Gradient, colorAt, gradient } from "./gradients";

/*
 * How leaves change through the year. All times are in months of the northern half of the world, from 0 on
 * January 1, so 9.5 is the middle of October. Each leaf has a seed from 0 to 1. One with a low seed is
 * early: it is the first to bud, to turn and to fall.
 */

const BUD = 2;                            // the first buds open on March 1, with the wildflowers
const BUD_SPREAD = 1.2;                   // from the first leaf to the last
const GROW = 1.2;                         // from a bud to a full leaf
const BUD_SIZE = 0.35;
const YOUNG = 1.5;                        // it is pale green this long
const TURN = 8.6;                         // the first leaves turn in the middle of September
const TURN_SPREAD = 1;
const TURNING = 0.5;                      // from green to gold or red
const DROP = 9.5;                         // the first ones fall for good in the middle of October
const DROP_SPREAD = 1.55;
const HANGS_ON = 0.82;                    // leaves with a higher seed stay on all winter
const FADE = [10.3, 11];                  // when gold and red turn to brown
const GRASS_GREENS = [2, 3.4];             // grass turns green in spring, and to straw in fall
const GRASS_FADES = [9.2, 10.8];
const SUMMER = 6;
const WINTER = 0;

const YOUNG_COLORS = gradient('#9fd33e', '#b9de4c', '#d3ea78');
const FALL_COLORS = gradient('#ffd52e', '#f7b30c', '#ee8a12', '#dd5317', '#c42a1c', '#9e1b26');
const WINTER_COLORS = gradient('#7d5230', '#9a6b3c', '#b58a50');

/** What a leaf is like at some time of the year. */
type LeafStage = {
    size: number,           // as a share of a full leaf. 0 if there is none
    young: number,          // the rest are from 0 to 1
    turned: number,
    faded: number
};

/**
 * @param latitude - estimated from the clock if it is not known
 * @returns the month that the leaves live by. It is undefined in the tropics, where they stay green, and
 *          does not change while nothing happens in summer and in winter
 */
export function leafMonth(time: Date, latitude = guessLatitude(time.getFullYear())): number | undefined {
    if (isTropical(latitude)) return undefined;
    const days = new Date(time.getFullYear(), time.getMonth() + 1, 0).getDate();
    const month = (time.getMonth() + (time.getDate() - 1) / days + (latitude > 0 ? 0 : 6)) % 12;
    if (month < BUD || month >= FADE[1]) return WINTER;
    return month >= BUD + BUD_SPREAD + YOUNG && month < TURN ? SUMMER : month;
}

/** @param month - see leafMonth(). Without it the leaf is as in summer */
export function leafStage(month: number | undefined, seed: number): LeafStage {
    if (month === undefined) return { size: 1, young: 0, turned: 0, faded: 0 };
    const sinceBud = month - BUD - BUD_SPREAD * seed;
    if (sinceBud < 0) return { size: seed > HANGS_ON ? 1 : 0, young: 0, turned: 1, faded: 1 };
    const dropped = seed <= HANGS_ON && month >= DROP + DROP_SPREAD * seed;
    const turnAt = TURN + TURN_SPREAD * seed;
    return {
        size: dropped ? 0 : BUD_SIZE + (1 - BUD_SIZE) * Math.min(1, sinceBud / GROW),
        young: 1 - MathUtils.smoothstep(sinceBud, YOUNG * 0.3, YOUNG),
        turned: MathUtils.smoothstep(month, turnAt, turnAt + TURNING),
        faded: MathUtils.smoothstep(month, FADE[0], FADE[1])
    };
}

/**
 * @param month - see leafMonth()
 * @param seed - from 0 to 1. Blades with a low one are early
 * @returns how green the grass is, from 0 for the straw of winter to 1
 */
export function grassGreen(month: number | undefined, seed: number): number {
    if (month === undefined) return 1;
    const shifted = month - 0.2 * seed;
    return MathUtils.smoothstep(shifted, GRASS_GREENS[0], GRASS_GREENS[1] - 0.2)
        * (1 - MathUtils.smoothstep(shifted, GRASS_FADES[0], GRASS_FADES[1] - 0.2));
}

/**
 * @param green - the color of the leaf in summer
 * @param shade - from 0 to 1, picks one of the colors of the season
 * @returns the color of a leaf, also for one that stays on when others fall
 */
export function seasonColor(green: Color, month: number | undefined, seed: number, shade: number): Color {
    const { young, turned, faded } = leafStage(month, seed);
    const color = green.clone();
    const blend = (colors: Gradient, share: number) => {
        if (share > 0) color.lerp(colorAt(colors, shade), share);
    };
    blend(YOUNG_COLORS, young);
    blend(FALL_COLORS, turned);
    blend(WINTER_COLORS, faded);
    return color;
}
