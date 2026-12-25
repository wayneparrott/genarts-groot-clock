import { Color, MathUtils } from "./three-component";


/** How the forest looks at one moment of the day. */
export type Light = {
    skyTop: Color,
    skyMiddle: Color,
    skyLow: Color,

    /** The pictures are painted as by day. These tint the far woods and what is close by. */
    woods: Color,
    near: Color,
    beams: Color,

    beamStrength: number,
    moon: number,                         // the rest go from 0, not there, to 1
    stars: number,
    fireflies: number,

    /** Whether the vines of the clock are silver, on a dark dial, or have their own colors on a bright one. */
    silver: number
};

const LATITUDE = 40;                      // where most people live, roughly. The page can't ask for the real one
const SUN_TILT = 23.44;
const FIREFLIES_END = 62;                 // the latitude from where on summer nights are too light and cool for them
const NOON = 12.2;                        // on average within a time zone, in standard time
const RAD_PER_DEG = Math.PI / 180;

const light = (skyTop: string, skyMiddle: string, skyLow: string, woods: number[], near: number[], beams: number[],
    beamStrength: number, moon: number, stars: number, fireflies: number, silver: number): Light => ({
        skyTop: new Color(skyTop), skyMiddle: new Color(skyMiddle), skyLow: new Color(skyLow),
        woods: new Color(...woods), near: new Color(...near), beams: new Color(...beams),
        beamStrength, moon, stars, fireflies, silver
    });

const NIGHT = light('#050d2b', '#132c58', '#2f6284', [0.23, 0.38, 0.56], [0.2, 0.3, 0.44], [0.4, 0.6, 0.85], 0.7, 1, 1, 1, 1);
const DAWN = light('#8488b8', '#e9a9ac', '#fde0c4', [1, 0.79, 0.79], [0.84, 0.72, 0.76], [1, 0.86, 0.8], 0.55, 0, 0, 0, 0);
const DAY = light('#8fb092', '#bdd1ae', '#f0efd6', [1, 1, 1], [1, 1, 1], [1, 1, 1], 1, 0, 0, 0, 0);
const SUNSET = light('#77789c', '#f0a058', '#ffd68a', [1, 0.77, 0.5], [0.98, 0.78, 0.58], [1, 0.82, 0.48], 1.25, 0, 0, 0, 0);
const DUSK = light('#20234f', '#5b4478', '#b56f70', [0.44, 0.38, 0.55], [0.39, 0.35, 0.5], [1, 0.7, 0.6], 0.1, 0.35, 0.25, 0.4, 1);

/** The light around sunrise and sunset, by the hours since then. */
const MORNING: [number, Light][] = [[-1.4, NIGHT], [-0.7, DUSK], [0.1, DAWN], [0.7, DAWN], [2, DAY]];
const EVENING: [number, Light][] = [[-2, DAY], [-0.7, SUNSET], [-0.1, SUNSET], [0.6, DUSK], [1.4, NIGHT]];

/** @returns the light at a time, in the local time of the page */
export function lightAt(time: Date): Light {
    const { sunrise, sunset } = sunTimes(time);
    const hour = time.getHours() + time.getMinutes() / 60 + time.getSeconds() / 3600;
    // the darkest hour is halfway from a sunset to the next sunrise. Near midsummer that can be past midnight
    const noon = (sunrise + sunset) / 2;
    const sinceNoon = (hour - noon + 36) % 24 - 12;
    return sinceNoon < 0 ?
        lightBetween(MORNING, noon + sinceNoon - sunrise) :
        lightBetween(EVENING, noon + sinceNoon - sunset);
}

function lightBetween(steps: [number, Light][], hour: number): Light {
    const next = steps.findIndex(([at]) => at > hour);
    if (next == 0) return steps[0][1];
    if (next < 0) return steps[steps.length - 1][1];
    const [fromHour, from] = steps[next - 1];
    const [toHour, to] = steps[next];
    const share = (hour - fromHour) / (toHour - fromHour);
    const mixed = {} as Record<keyof Light, Color | number>;
    for (const key of Object.keys(from) as (keyof Light)[]) {
        const a = from[key];
        const b = to[key];
        mixed[key] = a instanceof Color ? a.clone().lerp(b as Color, share) : a + ((b as number) - a) * share;
    }
    // halfway to silver the vines are hard to tell from the dial. So that change takes only a few
    // minutes, once it is dark enough
    mixed.silver = MathUtils.smoothstep(mixed.silver as number, 0.72, 0.8);
    return mixed as Light;
}

/** Where clocks change for summer, they do so at the other end of the year in the southern half of the world. */
export function guessLatitude(year: number): number {
    const [january, july] = [0, 6].map(month => new Date(year, month, 1).getTimezoneOffset());
    return january < july ? -LATITUDE : LATITUDE;
}

/** The tropics have no winter, and no fall. */
export function isTropical(latitude: number): boolean {
    return Math.abs(latitude) < SUN_TILT;
}

/**
 * Whether it is winter by the calendar: from December to February, or from June to August in the
 * southern half of the world. The tropics have none.
 *
 * @param latitude - estimated from the clock if it is not known
 */
export function isWinter(time: Date, latitude = guessLatitude(time.getFullYear())): boolean {
    if (isTropical(latitude)) return false;
    const month = time.getMonth();
    return latitude > 0 ? month == 11 || month < 2 : month >= 5 && month < 8;
}

/**
 * Whether adult fireflies fly at this time of year: from April in the subtropics, from May farther out, and
 * from June where summers are short, each time until August. The tropics have them all year.
 *
 * @param latitude - of the town. In the southern half of the world the season is half a year later
 */
export function isFireflySeason(time: Date, latitude: number): boolean {
    const fromEquator = Math.abs(latitude);
    if (fromEquator < SUN_TILT) return true;
    if (fromEquator > FIREFLIES_END) return false;
    const month = (time.getMonth() + (latitude > 0 ? 0 : 6)) % 12;
    const first = fromEquator < 33 ? 3 : fromEquator < 41 ? 4 : 5;
    return month >= first && month <= 7;
}

/**
 * Estimate when the sun rises and sets, in hours of local time. The date gives the length of the day.
 * Where clocks change for summer, that also tells the southern half of the world from the northern.
 */
export function sunTimes(time: Date): { sunrise: number, sunset: number } {
    const year = time.getFullYear();
    const january = new Date(year, 0, 1).getTimezoneOffset();
    const july = new Date(year, 6, 1).getTimezoneOffset();
    const inSummerTime = time.getTimezoneOffset() < Math.max(january, july);
    const latitude = guessLatitude(year);

    const day = (time.getTime() - new Date(year, 0, 1).getTime()) / 86400000;
    const tilt = -SUN_TILT * Math.cos(2 * Math.PI * (day + 10) / 365.25);
    const halfDay = Math.acos(-Math.tan(latitude * RAD_PER_DEG) * Math.tan(tilt * RAD_PER_DEG)) / Math.PI * 12;
    const noon = NOON + (inSummerTime ? 1 : 0);
    return { sunrise: noon - halfDay, sunset: noon + halfDay };
}
