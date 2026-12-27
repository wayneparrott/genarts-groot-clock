import { LocalWeather, Town, Weather, findTowns, suitsFireflies } from "./local-weather";
import { WeatherPlan } from "./forest-weather";
import { TemperatureUnit, toUnit } from "./thermometer";

const STORAGE_KEY = 'groot-clock-scene';

type Settings = {
    thermometer: boolean,
    weather: 'town' | 'random' | 'off', // where rain, snow, mist and wind come from
    unit: TemperatureUnit,
    holidays: boolean, // whether the clock celebrates the new year
    town?: Town
};

/** What the panel changes in the scene. */
type Scene = {
    setTemperature(celsius: number | undefined, unit: TemperatureUnit): void,
    setWeather(plan: WeatherPlan): void,
    setLatitude(latitude?: number): void,
    setFireflyWeather(suits: boolean): void,
    setHolidays(on: boolean): void
};

// Add ?temperature=88 to the page address to see that temperature, in degrees Fahrenheit, without asking for it.
const temperature = parseFloat(new URLSearchParams(location.search).get('temperature'));
const FIXED_TEMPERATURE = Number.isFinite(temperature) ? temperature : null;

/** The tabs of the panel, and the settings of the forest in the first one. */
export class ScenePanel {

    private settings: Settings = {
        thermometer: false, weather: 'town', holidays: true,
        unit: /-(US|LR|BS|BZ|KY|PW|FM|MH)$/i.test(navigator.language) ? 'fahrenheit' : 'celsius'
    };
    private towns: Town[] = [];
    private message = '';
    private searches = 0;
    private inForest = false;
    private localWeather = new LocalWeather(() => this.show());

    private panel = document.getElementById('sound-panel') as HTMLFormElement;
    private forestSettings = document.getElementById('forest-settings');
    private townSettings = document.getElementById('town-settings');
    private unitSetting = document.getElementById('unit-setting');
    private status = document.getElementById('town-status');
    private townInput = this.control<HTMLInputElement>('town');
    private townChoice = this.control<HTMLSelectElement>('townChoice');

    constructor(private scene: Scene) {
        try {
            Object.assign(this.settings, JSON.parse(localStorage.getItem(STORAGE_KEY)));
        } catch {
            // no saved settings, or no access to them
        }
        // it used to be only on or off
        if (typeof this.settings.weather == 'boolean') this.settings.weather = this.settings.weather ? 'town' : 'off';
        this.bindTabs();
        this.bindSettings();
    }

    /** Call when the theme changes. The settings of the forest show only along with it. */
    setBackdrop(name: string): void {
        this.inForest = name == 'forest';
        this.show();
    }

    private control<T extends HTMLElement>(name: string): T {
        return this.panel.elements.namedItem(name) as unknown as T;
    }

    private bindTabs(): void {
        const tabs = Array.from(this.panel.querySelectorAll<HTMLButtonElement>('[role=tab]'));
        const select = (tab: HTMLButtonElement) => {
            for (const other of tabs) {
                other.setAttribute('aria-selected', String(other == tab));
                other.tabIndex = other == tab ? 0 : -1;
                document.getElementById(other.getAttribute('aria-controls')).hidden = other != tab;
            }
        };
        tabs.forEach((tab, i) => {
            tab.addEventListener('click', () => select(tab));
            tab.addEventListener('keydown', event => {
                if (event.key != 'ArrowLeft' && event.key != 'ArrowRight') return;
                const next = tabs[(i + (event.key == 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
                select(next);
                next.focus();
            });
        });
    }

    private bindSettings(): void {
        const { settings, townInput, townChoice } = this;
        const thermometer = this.control<HTMLInputElement>('thermometer');
        const weather = this.control<HTMLSelectElement>('weather');
        const unit = this.control<HTMLSelectElement>('unit');
        const holidays = this.control<HTMLInputElement>('holidays');
        holidays.checked = settings.holidays;
        thermometer.checked = settings.thermometer;
        weather.value = settings.weather;
        unit.value = settings.unit;
        townInput.value = settings.town?.name ?? '';

        const change = () => {
            settings.holidays = holidays.checked;
            settings.thermometer = thermometer.checked;
            settings.weather = weather.value as Settings['weather'];
            settings.unit = unit.value as TemperatureUnit;
            this.save();
            this.show();
        };
        for (const input of [thermometer, weather, unit, holidays]) input.addEventListener('change', change);
        thermometer.addEventListener('change', () => {
            if (thermometer.checked && !settings.town) townInput.focus();
        });
        townChoice.addEventListener('change', () => this.pick(this.towns[townChoice.selectedIndex]));
        document.getElementById('town-find').addEventListener('click', () => this.find());
        townInput.addEventListener('keydown', event => {
            if (event.key != 'Enter') return;
            event.preventDefault();
            this.find();
        });
    }

    private async find(): Promise<void> {
        const name = this.townInput.value.trim();
        if (name.length < 2) return;
        const search = ++this.searches;
        this.message = 'Looking for it…';
        this.show();
        let towns: Town[];
        try {
            towns = await findTowns(name);
        } catch (error) {
            console.warn('No towns', error);
        }
        if (search != this.searches) return; // there was another search meanwhile
        this.towns = towns ?? [];
        this.message = !towns ? 'The weather service can’t be reached. Try again in a while.' :
            towns.length ? '' : 'No such town found. Try “Austin, Texas” or a postal code.';
        this.townChoice.replaceChildren(...this.towns.map(({ name, country }) =>
            new Option(country ? `${name}, ${country}` : name)));
        if (this.towns.length) this.pick(this.towns[0]);
        else this.show();
    }

    private pick(town: Town): void {
        this.settings.town = town;
        this.townInput.value = town.name;
        this.save();
        this.show();
    }

    /** Have the panel and the scene match the settings. */
    private show(): void {
        const { settings, localWeather } = this;
        const { thermometer, town, unit } = settings;
        const rainy = settings.weather == 'town';
        this.forestSettings.hidden = !this.inForest;
        this.townSettings.hidden = !thermometer && !rainy;
        this.unitSetting.hidden = !thermometer;
        document.getElementById('town-choices').hidden = this.towns.length < 2;

        const isAsking = thermometer && FIXED_TEMPERATURE === null || rainy;
        localWeather.follow(this.inForest && isAsking ? town : undefined);
        const { now, failed } = localWeather;
        this.status.textContent = this.message || (
            now ? this.describe(now) :
                !town ? thermometer ? 'Enter your town to see its weather here.' : 'Until you enter your town, showers come now and then, and the fireflies stay away.' :
                    failed ? 'The weather service can’t be reached. The clock keeps trying.' : 'Checking the weather…');

        const celsius = FIXED_TEMPERATURE !== null ? (FIXED_TEMPERATURE - 32) / 1.8 :
            thermometer ? now?.celsius : undefined;
        this.scene.setTemperature(celsius, unit);
        this.scene.setHolidays(settings.holidays);
        this.scene.setLatitude(town?.latitude);
        // no news is a no, so they stay away until the weather of the town is known
        this.scene.setFireflyWeather(!!now && suitsFireflies(now));
        // showers come now and then if there is no telling what the weather is like
        this.scene.setWeather(!rainy ? settings.weather == 'off' ? 'off' : 'now and then' :
            now ? {
                rain: now.rain, snow: now.snow, mist: now.mist, snowCover: now.snowCover,
                wind: now.wind, gusts: now.gusts, thunder: now.thunder
            } : town && !failed ? 'off' : 'now and then');
    }

    private describe({ celsius, sky, air, snowCover }: Weather): string {
        const { thermometer, weather, unit, town } = this.settings;
        const parts = [];
        if (thermometer) parts.push(`${Math.round(toUnit(celsius, unit))}°`);
        if (weather == 'town') {
            parts.push(sky ?? (snowCover > 0 ? 'snow on the ground' : 'no rain'));
            if (air) parts.push(air);
        }
        const last = parts.pop();
        const text = `${parts.length ? `${parts.join(', ')} and ` : ''}${last} in ${town.name}`;
        return text[0].toUpperCase() + text.slice(1);
    }

    private save(): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch {
            // the settings last until the page closes
        }
    }
}
