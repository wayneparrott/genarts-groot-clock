/*
 * Looks up towns and their weather at Open-Meteo (https://open-meteo.com). It needs no key and is
 * free for non-commercial use, and asks for a link to it, which is in the panel.
 */

import { SteadyWeather } from "./forest-weather";
import { Wind } from "./breeze";

const TOWNS_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const REFRESH_MINUTES = 15;               // as often as it has news
const RETRY_MINUTES = 3;                  // when it can't be reached
const STALE_MINUTES = 120;                // older news is not shown
const CHECK_SECS = 20;
const TIMEOUT_SECS = 15;
const MAX_TOWNS = 6;

const MINUTE = 60 * 1000;

/** The coordinates are rounded to about a kilometer. */
export type Town = { name: string, country?: string, latitude: number, longitude: number };

/** What it is like outside. `sky` names the rain, snow or fog if there is any, and `air` the wind. */
export type Weather = SteadyWeather & { celsius: number, sky?: string, air?: string };

/** Fireflies fly on a warm and dry night. */
export function suitsFireflies({ celsius, rain, snow, mist, snowCover }: Weather): boolean {
    return celsius >= FIREFLY_CELSIUS && rain + snow + mist + snowCover == 0;
}

/** The weather codes that show in the forest, with how much rain, snow and mist they bring. All others are dry. */
const SKIES: { [code: number]: [rain: number, snow: number, mist: number, sky: string] } = {
    45: [0, 0, 1, 'fog'], 48: [0, 0, 1, 'freezing fog'],
    51: [0.25, 0, 0.6, 'light drizzle'], 53: [0.35, 0, 0.65, 'drizzle'], 55: [0.45, 0, 0.7, 'heavy drizzle'],
    56: [0.25, 0, 0.6, 'light freezing drizzle'], 57: [0.45, 0, 0.7, 'freezing drizzle'],
    61: [0.5, 0, 0.6, 'light rain'], 63: [0.75, 0, 0.75, 'rain'], 65: [1, 0, 0.85, 'heavy rain'],
    66: [0.5, 0, 0.6, 'light freezing rain'], 67: [1, 0, 0.85, 'freezing rain'],
    71: [0, 0.4, 0.4, 'light snow'], 73: [0, 0.7, 0.55, 'snow'], 75: [0, 1, 0.8, 'heavy snow'], 77: [0, 0.3, 0.4, 'snow grains'],
    80: [0.5, 0, 0.5, 'light showers'], 81: [0.75, 0, 0.65, 'showers'], 82: [1, 0, 0.8, 'heavy showers'],
    85: [0, 0.6, 0.5, 'snow showers'], 86: [0, 1, 0.75, 'heavy snow showers'],
    95: [0.85, 0, 0.75, 'a thunderstorm'], 96: [0.9, 0, 0.8, 'a thunderstorm with hail'], 97: [1, 0, 0.85, 'a heavy thunderstorm'],
    99: [1, 0, 0.85, 'a thunderstorm with heavy hail']
};
const THUNDERSTORMS = [95, 96, 97, 99];

/** What a wind is called from some speed on, in meters per second. */
const WINDS: [speed: number, name: string][] = [
    [17.2, 'a gale'], [10.8, 'a strong wind'], [8, 'a fresh breeze'], [3.4, 'a light breeze']
];
const STILL_AIR = 1.5;                    // in meters per second. Leaves hardly move up to here
const STORM_WIND = 17;                    // from here on the forest can't look any windier
export const METERS_PER_SEC = 0.447;             // in a mile per hour
const DEEP_SNOW = 0.08;                   // in meters. From here on it covers everything
const NO_SNOW = 0.005;
const FIREFLY_CELSIUS = 15.5;             // 60 °F. In the cold they hardly flash

/**
 * The wind across the view. The forest is seen as on a map, with north at the top: a west wind blows to the right.
 *
 * @param speed - in meters per second
 * @param gusts - how fast the strongest ones are
 * @param from - where it comes from, in degrees clockwise from north
 */
export function windAcross(speed: number, gusts: number, from: number): Wind {
    // a wind from the north or south has to blow to some side too
    const side = Math.sin(from * Math.PI / 180) > 0 ? -1 : 1;
    const strength = (speed: number) => {
        const share = (speed - STILL_AIR) / (STORM_WIND - STILL_AIR);
        return side * Math.round(100 * Math.min(1, Math.max(0, share))) / 100;
    };
    return { wind: strength(speed), gusts: strength(Math.max(speed, gusts)) };
}

/** @returns the speed of a wind across the view in miles per hour, below 0 for one to the left. See windAcross() */
export function acrossInMph(wind: number): number {
    const speed = wind ? STILL_AIR + Math.abs(wind) * (STORM_WIND - STILL_AIR) : 0;
    return Math.sign(wind) * Math.round(speed / METERS_PER_SEC);
}

async function ask(url: string, query: { [name: string]: string | number }): Promise<any> {
    const search = new URLSearchParams(Object.keys(query).map(name => [name, String(query[name])]));
    const response = await fetch(`${url}?${search}`, {
        signal: AbortSignal.timeout(TIMEOUT_SECS * 1000), referrerPolicy: 'no-referrer', credentials: 'omit'
    });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.json();
}

/** @param name - of a town, or its postal code. A state or country can follow after a comma */
export async function findTowns(name: string): Promise<Town[]> {
    const { results } = await ask(TOWNS_URL, { name, count: MAX_TOWNS, language: 'en' });
    const found: { [key: string]: any }[] = results ?? [];
    if (/\d/.test(name)) {
        // several countries can share a postal code. The one of the visitor goes first
        const home = /-([A-Z]{2})$/i.exec(navigator.language)?.[1].toUpperCase();
        const isAway = (town: { [key: string]: any }) => Number(town.country_code != home);
        found.sort((a, b) => isAway(a) - isAway(b));
    }
    const round = (degrees: number) => Math.round(degrees * 100) / 100;
    return found.map(({ name, admin1, country, latitude, longitude }) => ({
        name: [name, admin1 ?? country].filter((part, i, all) => part && all.indexOf(part) == i).join(', '),
        country,
        latitude: round(latitude), longitude: round(longitude)
    }));
}

/** Keeps the weather of a town up to date while it is needed. */
export class LocalWeather {

    /** Unknown at first, and when the last news is too old. */
    now?: Weather;
    /** Whether the service could not be reached the last time. */
    failed = false;

    private town?: Town;
    private readAt = 0;
    private nextAt = 0;
    private asking?: Town;

    /** @param onChange - called when there is news, or it could not be found out */
    constructor(private onChange: () => void) {
        // a short timer catches up soon after the computer slept
        setInterval(() => this.check(), CHECK_SECS * 1000);
        document.addEventListener('visibilitychange', () => this.check());
        addEventListener('online', () => {
            if (this.failed) this.nextAt = 0;
            this.check();
        });
    }

    /** Follow a town. Without one it asks for nothing. */
    follow(town?: Town): void {
        if (town?.latitude == this.town?.latitude && town?.longitude == this.town?.longitude) return;
        this.town = town;
        this.now = undefined;
        this.failed = false;
        this.nextAt = 0;
        this.check();
    }

    private async check(): Promise<void> {
        const { town } = this;
        if (this.now && Date.now() - this.readAt > STALE_MINUTES * MINUTE) {
            this.now = undefined;
            this.onChange();
        }
        if (!town || document.hidden || Date.now() < this.nextAt || this.asking == town) return;

        this.asking = town;
        let news: Weather | undefined;
        try {
            const { current } = await ask(WEATHER_URL, {
                latitude: town.latitude, longitude: town.longitude, wind_speed_unit: 'ms',
                current: 'temperature_2m,weather_code,snow_depth,wind_speed_10m,wind_gusts_10m,wind_direction_10m'
            });
            if (typeof current?.temperature_2m == 'number') {
                const [rain, snow, mist, sky] = SKIES[current.weather_code] ?? [0, 0, 0];
                const depth = current.snow_depth ?? 0; // not known everywhere
                const snowCover = depth < NO_SNOW ? 0 : Math.min(1, 0.3 + 0.7 * depth / DEEP_SNOW);
                const speed = current.wind_speed_10m ?? 0;
                news = {
                    celsius: current.temperature_2m, rain, snow, mist, snowCover, sky,
                    thunder: THUNDERSTORMS.indexOf(current.weather_code) >= 0 ? 1 : 0,
                    ...windAcross(speed, current.wind_gusts_10m ?? speed, current.wind_direction_10m ?? 270),
                    air: WINDS.find(([from]) => speed >= from)?.[1]
                };
            }
        } catch (error) {
            console.warn('No weather', error);
        }
        if (this.asking == town) this.asking = undefined;
        if (this.town != town) return; // another one was picked meanwhile
        this.failed = !news;
        this.nextAt = Date.now() + (this.failed ? RETRY_MINUTES : REFRESH_MINUTES) * MINUTE;
        if (!this.failed) {
            this.now = news;
            this.readAt = Date.now();
        }
        this.onChange();
    }
}
