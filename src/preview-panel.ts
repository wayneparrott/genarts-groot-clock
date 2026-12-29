import { isFireflySeason, lightAt } from "./daylight";
import { Preview, PreviewWeather, isPreviewing, previewTime } from "./preview";

const NIGHT_HOUR = 22;
const JULY = 6.5;                         // see Preview.season
const JANUARY = 0.5;
const REFRESH_SECS = 10;                  // while the tab shows, as the real time goes on

const WOODSMEN_ROOM = 60;                  // pixels around the woodsmen that the panel may not cover

const MOONS = [
    'New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous',
    'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'
];

/** What the panel previews, and what is shown there now. */
type Scene = {
    setPreview(preview: Preview): void,
    getConditions(): { time: Date, moon: number, wind: number, preview: Preview, latitude?: number },
    callWoodsmen(): { x: number, y: number }[],
    callAardvark(): void
};

type Slider = {
    input: HTMLInputElement,
    /** where the slider is for what is shown now */
    value: () => number,
    describe: (value: number) => string
};

/**
 * The Preview tab of the panel, to try out the effects of the forest. Each slider shows the real
 * conditions until it is moved. Nothing is saved, so the clock always opens on the real ones.
 */
export class PreviewPanel {

    private tab = document.getElementById('preview-settings');
    private elsewhere = document.getElementById('preview-elsewhere');
    private endButton = document.getElementById('preview-end') as HTMLButtonElement;
    private woodsmenHidden = document.getElementById('preview-woodsmen-hidden');
    private bond = document.querySelector<HTMLSelectElement>('#preview-settings [name=previewBond]');
    private buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#preview-buttons button'));

    private sliders: Slider[] = [
        this.slider('previewHour', hour => this.change({ hour }),
            () => {
                const { time } = this.scene.getConditions();
                return time.getHours() + time.getMinutes() / 60;
            },
            hour => previewTime({ hour }).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })),
        this.slider('previewSeason', season => this.change({ season }),
            () => {
                const { time } = this.scene.getConditions();
                return time.getMonth() + (time.getDate() - 1) / 31;
            },
            () => this.scene.getConditions().time.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })),
        // by day there is no moon to see
        this.slider('previewMoon', moon => this.change({ moon, ...this.nightfall() }),
            () => this.scene.getConditions().moon,
            moon => MOONS[Math.round(moon * 8) % 8]),
        this.slider('previewWind', wind => this.change({ wind }),
            () => this.scene.getConditions().wind,
            mph => mph ? `${Math.abs(mph)} mph ${mph < 0 ? 'left' : 'right'}` : 'Calm')
    ];

    constructor(private scene: Scene) {
        for (const button of this.buttons) button.addEventListener('click', () => this.press(button));
        this.endButton.addEventListener('click', () => {
            this.scene.setPreview({});
            this.show();
        });
        this.bond.addEventListener('input', () => this.change({ bond: this.bond.value ? Number(this.bond.value) : undefined }));
        document.getElementById('preview-aardvark').addEventListener('click', () => {
            this.closePanel(); // someone wants to touch it
            this.scene.callAardvark();
        });
        document.getElementById('preview-woodsmen').addEventListener('click', () => this.callWoodsmen());
        for (const id of ['sound-button', 'preview-tab']) document.getElementById(id).addEventListener('click', () => this.show());
        setInterval(() => {
            if (this.tab.offsetParent) this.show();
        }, REFRESH_SECS * 1000);
    }

    /**
     * Call when the theme changes. Most effects show only in the forest.
     *
     * @param hasSeasons - whether the leaves of the clock follow the season
     */
    setBackdrop(name: string, hasSeasons: boolean): void {
        const inForest = name == 'forest';
        for (const part of Array.from(this.tab.querySelectorAll<HTMLElement>('[data-shows-in]'))) {
            part.hidden = !(inForest || hasSeasons && part.dataset.showsIn == 'leaves');
        }
        this.woodsmenHidden.hidden = true;
        this.elsewhere.hidden = inForest;
        this.elsewhere.textContent = hasSeasons ?
            'To preview the time of day, moon, wind and weather too, pick the forest clearing in the Scene tab.' :
            'To preview the other effects, pick the forest clearing in the Scene tab.';
        this.show();
    }

    private slider(name: string, onMove: (value: number) => void, value: () => number, describe: (value: number) => string): Slider {
        const input = (this.tab.closest('form').elements.namedItem(name)) as HTMLInputElement;
        input.addEventListener('input', () => onMove(input.valueAsNumber));
        return { input, value, describe };
    }

    /** Have the woodsmen peek out, and close the panel if it is in front of them. */
    private callWoodsmen(): void {
        const spots = this.scene.callWoodsmen();
        this.woodsmenHidden.hidden = spots.length > 0;
        const { left, right, top, bottom } = this.tab.closest('form').getBoundingClientRect();
        const isCovered = spots.some(({ x, y }) => x > left - WOODSMEN_ROOM && x < right + WOODSMEN_ROOM &&
            y > top - WOODSMEN_ROOM && y < bottom + WOODSMEN_ROOM);
        if (isCovered) this.closePanel();
    }

    private closePanel(): void {
        const panelButton = document.getElementById('sound-button');
        panelButton.click();
        panelButton.focus({ preventScroll: true });
    }

    private press({ value }: HTMLButtonElement): void {
        const { preview, latitude } = this.scene.getConditions();
        if (this.isPressed(value, preview)) this.change({ weather: undefined, fireflies: false });
        else if (value != 'fireflies') this.change({ weather: value as PreviewWeather, fireflies: false });
        else {
            // they need a clear night, and would look lost among bare trees
            const summer = latitude < 0 ? JANUARY : JULY;
            const { time } = this.scene.getConditions();
            const season = isFireflySeason(time, latitude ?? 40) ? preview.season : summer;
            this.change({ weather: 'clear', fireflies: true, season });
            this.change(this.nightfall());
        }
    }

    private isPressed(value: string, { weather, fireflies }: Preview): boolean {
        return value == 'fireflies' ? !!fireflies : value == weather;
    }

    /** What to change so that it is night. */
    private nightfall(): Preview {
        return lightAt(this.scene.getConditions().time).moon > 0.9 ? {} : { hour: NIGHT_HOUR };
    }

    private change(changes: Preview): void {
        this.scene.setPreview({ ...this.scene.getConditions().preview, ...changes });
        this.show();
    }

    /** Have the tab match what is shown. */
    private show(): void {
        const { preview } = this.scene.getConditions();
        for (const { input, value, describe } of this.sliders) {
            const now = value();
            input.value = String(now);
            const text = describe(now);
            input.closest('label').querySelector('output').textContent = text;
            input.setAttribute('aria-valuetext', text);
        }
        this.bond.value = String(preview.bond ?? '');
        for (const button of this.buttons) button.setAttribute('aria-pressed', String(this.isPressed(button.value, preview)));
        this.endButton.disabled = !isPreviewing(preview);
    }
}
