import { LocalWeather, Town, findTowns } from "./local-weather";
import { TemperatureUnit, toUnit } from "./thermometer";

const STORAGE_KEY = 'groot-clock-scene';

type Settings = {
    thermometer: boolean,
    weather: boolean,           // showers and mist
    unit: TemperatureUnit,
    town?: Town
};

/** What the panel changes in the scene. */
type Scene = {
    setTemperature(celsius: number | undefined, unit: TemperatureUnit): void,
    setWeather(on: boolean): void
};

// Add ?temperature=88 to the page address to see that temperature, in degrees Fahrenheit, without asking for it.
const FIXED_TEMPERATURE = new URLSearchParams(location.search).get('temperature');

/** The two tabs of the panel, and the settings of the forest in the first one. */
export class ScenePanel {

    private settings: Settings = {
        thermometer: false, weather: true,
        unit: /-(US|LR|BS|BZ|KY|PW|FM|MH)$/i.test(navigator.language) ? 'fahrenheit' : 'celsius'
    };
    private towns: Town[] = [];
    private message = '';
    private searches = 0;
    private inForest = false;
    private localWeather = new LocalWeather(() => this.show());

    private panel = document.getElementById('sound-panel') as HTMLFormElement;
    private forestSettings = document.getElementById('forest-settings');
    private temperatureSettings = document.getElementById('temperature-settings');
    private status = document.getElementById('temperature-status');
    private townInput = this.control<HTMLInputElement>('town');
    private townChoice = this.control<HTMLSelectElement>('townChoice');

    constructor(private scene: Scene) {
        try {
            Object.assign(this.settings, JSON.parse(localStorage.getItem(STORAGE_KEY)));
        } catch {
            // no saved settings, or no access to them
        }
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
                const next = tabs[(i + 1) % tabs.length]; // there are only two
                select(next);
                next.focus();
            });
        });
    }

    private bindSettings(): void {
        const { settings, townInput, townChoice } = this;
        const thermometer = this.control<HTMLInputElement>('thermometer');
        const weather = this.control<HTMLInputElement>('weather');
        const unit = this.control<HTMLSelectElement>('unit');
        thermometer.checked = settings.thermometer;
        weather.checked = settings.weather;
        unit.value = settings.unit;
        townInput.value = settings.town?.name ?? '';

        const change = () => {
            settings.thermometer = thermometer.checked;
            settings.weather = weather.checked;
            settings.unit = unit.value as TemperatureUnit;
            this.save();
            this.show();
        };
        for (const input of [thermometer, weather, unit]) input.addEventListener('change', change);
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
        this.forestSettings.hidden = !this.inForest;
        this.temperatureSettings.hidden = !thermometer;
        document.getElementById('town-choices').hidden = this.towns.length < 2;

        localWeather.follow(this.inForest && thermometer && FIXED_TEMPERATURE === null ? town : undefined);
        const celsius = FIXED_TEMPERATURE !== null ? (Number(FIXED_TEMPERATURE) - 32) / 1.8 :
            thermometer ? localWeather.celsius : undefined;
        this.status.textContent = this.message || (
            celsius !== undefined ? `${Math.round(toUnit(celsius, unit))}° ${town ? `in ${town.name}` : ''}` :
                !town ? 'Enter your town to see its temperature.' :
                    localWeather.failed ? 'The weather service can’t be reached. The clock keeps trying.' : 'Checking the temperature…');
        this.scene.setTemperature(celsius, unit);
        this.scene.setWeather(settings.weather);
    }

    private save(): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch {
            // the settings last until the page closes
        }
    }
}
