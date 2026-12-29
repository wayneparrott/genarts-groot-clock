import { Bond } from "./aardvark-trust";
import type { SteadyWeather, WeatherPlan } from "./forest-weather";
import { METERS_PER_SEC, acrossInMph, windAcross } from "./local-weather";

/**
 * What someone wants to see instead of the real conditions. Whatever is left out stays real.
 * It comes from the page address at first, and from the Preview tab after that. It is never saved.
 */
export type Preview = {
    /** The hour of the day, such as 21.5. Only the light follows it, not the hands. */
    hour?: number,

    /** Months since January 1, so 6.5 is the middle of July. */
    season?: number,

    /** The share of the moon's month: 0 is new, 0.5 is full. */
    moon?: number,

    /** Miles per hour. Above 0 it blows to the right. */
    wind?: number,

    weather?: PreviewWeather,

    /** Fireflies on any dry night, quickly, whatever the season and the town. */
    fireflies?: boolean,

    /** How well the aardvark knows whoever touches it. */
    bond?: Bond
};

export type PreviewWeather = 'clear' | 'rain' | 'snow' | 'storm';

const STORM_MPH = 25;

const CLEAR: SteadyWeather = { rain: 0, snow: 0, mist: 0, snowCover: 0, thunder: 0, wind: 0, gusts: 0 };
const WEATHERS: { [name in PreviewWeather]: Partial<SteadyWeather> } = {
    clear: {},
    rain: { rain: 0.75, mist: 0.6 },
    snow: { snow: 0.8, mist: 0.5, snowCover: 1 },
    storm: { rain: 0.85, mist: 0.6, thunder: 1 }
};

/**
 * Read the preview from the page address:
 *
 * - ?hour=21.5 shows the forest at that hour, whatever the clock says. With ?new-year it is midnight there
 * - ?month=7 shows it in that month
 * - ?moon=0.25 shows the moon at that share of its month
 * - ?wind=25 is a wind of 25 miles per hour, and ?wind=-25 one to the left
 * - ?snow shows it snow on deep snow, and ?storm a thunderstorm
 * - ?fireflies shows them on any dry night
 * - ?trust=2 has the aardvark take you for a friend: 0 is a stranger, 1 an acquaintance and 3 an old friend
 */
export function previewFromAddress(): Preview {
    const address = new URLSearchParams(location.search);
    const number = (name: string) => {
        const value = parseFloat(address.get(name));
        return Number.isFinite(value) ? value : undefined;
    };
    const month = number('month');
    const moon = number('moon');
    const trust = number('trust');
    return {
        hour: number('hour') ?? (address.has('new-year') ? 0 : undefined),
        season: month >= 1 && month <= 12 ? Math.floor(month) - 0.5 : undefined,
        moon: moon === undefined ? undefined : (moon % 1 + 1) % 1,
        wind: number('wind'),
        weather: address.has('snow') ? 'snow' : address.has('storm') ? 'storm' : undefined,
        fireflies: address.has('fireflies'),
        bond: trust === undefined ? undefined : Math.min(Bond.OldFriend, Math.max(Bond.Stranger, Math.floor(trust)))
    };
}

export function isPreviewing({ hour, season, moon, wind, weather, fireflies, bond }: Preview): boolean {
    return [hour, season, moon, wind, weather, bond].some(value => value !== undefined) || !!fireflies;
}

/** @returns the time that sets the light and the season */
export function previewTime({ hour, season }: Preview): Date {
    const time = new Date();
    // every month has the first 28 days, and the middle of each is the 15th
    if (season !== undefined) time.setMonth(Math.floor(season), 1 + Math.floor(season % 1 * 28));
    if (hour !== undefined) time.setHours(0, Math.round(hour * 60), 0);
    return time;
}

/** @param real - the weather there is without a preview */
export function previewWeather({ wind, weather }: Preview, real: WeatherPlan): WeatherPlan {
    if (wind === undefined && !weather) return real;
    const now = typeof real == 'object' ? real : CLEAR;
    const mph = wind ?? (weather == 'storm' ? STORM_MPH : undefined);
    const speed = Math.abs(mph) * METERS_PER_SEC;
    return {
        ...now,
        ...weather ? { ...CLEAR, wind: now.wind, gusts: now.gusts, ...WEATHERS[weather] } : {},
        ...mph === undefined ? {} : windAcross(speed, speed * 1.6, mph < 0 ? 90 : 270)
    };
}

/** @returns the wind in miles per hour, below 0 for one to the left */
export function windOf(preview: Preview, real: WeatherPlan): number {
    if (preview.wind !== undefined) return preview.wind;
    const plan = previewWeather(preview, real);
    return typeof plan == 'object' ? acrossInMph(plan.wind) : 0;
}
