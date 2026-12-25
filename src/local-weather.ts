/*
 * Looks up towns and their temperature at Open-Meteo (https://open-meteo.com). It needs no key and is
 * free for non-commercial use, and asks for a link to it, which is in the panel.
 */

const TOWNS_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const REFRESH_MINUTES = 15;               // as often as it has news
const RETRY_MINUTES = 3;                  // when it can't be reached
const STALE_MINUTES = 120;                // an older temperature is not shown
const CHECK_SECS = 20;
const TIMEOUT_SECS = 15;
const MAX_TOWNS = 6;

const MINUTE = 60 * 1000;

/** The coordinates are rounded to about a kilometer. */
export type Town = { name: string, country?: string, latitude: number, longitude: number };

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

/** Keeps the temperature of a town up to date while it is needed. */
export class LocalWeather {

    /** In degrees Celsius. Unknown at first, and when the last one is too old. */
    celsius?: number;
    failed = false;

    private town?: Town;
    private readAt = 0;
    private nextAt = 0;
    private asking?: Town;

    /** @param onChange - called when there is a new temperature, or it could not be found out */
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
        this.celsius = undefined;
        this.failed = false;
        this.nextAt = 0;
        this.check();
    }

    private async check(): Promise<void> {
        const { town } = this;
        if (this.celsius !== undefined && Date.now() - this.readAt > STALE_MINUTES * MINUTE) {
            this.celsius = undefined;
            this.onChange();
        }
        if (!town || document.hidden || Date.now() < this.nextAt || this.asking == town) return;

        this.asking = town;
        let celsius: number | undefined;
        try {
            const { current } = await ask(WEATHER_URL,
                { latitude: town.latitude, longitude: town.longitude, current: 'temperature_2m' });
            if (typeof current?.temperature_2m == 'number') celsius = current.temperature_2m;
        } catch (error) {
            console.warn('No temperature', error);
        }
        if (this.asking == town) this.asking = undefined;
        if (this.town != town) return; // another one was picked meanwhile
        this.failed = celsius === undefined;
        this.nextAt = Date.now() + (this.failed ? RETRY_MINUTES : REFRESH_MINUTES) * MINUTE;
        if (!this.failed) {
            this.celsius = celsius;
            this.readAt = Date.now();
        }
        this.onChange();
    }
}
