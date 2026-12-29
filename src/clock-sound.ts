import type { Firework } from "./fireworks";
import type { AardvarkVoice } from "./aardvark";
import { BackgroundName, Birdsong, Chime, ChimeName, WoodSound, WoodsmanSound } from "./wood-sound";


const STORAGE_KEY = 'groot-clock-sound';
const CHECK_SECS = 0.5;
const PLAN_SECS = 2.5;                    // a hidden page is checked only once a second or so
const CHIME_PLAN_SECS = 90;               // or once a minute, if it has been silent for some time
const MAX_CHIME_ERROR_SECS = 1.5;
const MAX_WAIT_MS = 600;                  // for the sound to start, or an answer to a touch comes too late
const NIGHT_HOURS = [22, 7];              // from the first hour without a chime to the first with one

type Settings = {
    on: boolean,
    background: BackgroundName | 'off',
    chime: ChimeName | 'off',
    count: boolean,             // whether a knock for each hour follows the chime
    quietNights: boolean,
    backgroundVolume: number,   // 0 to 100
    chimeVolume: number
};

const DEFAULTS: Settings = {
    on: true, background: 'kalimba', chime: 'marimba', count: true, quietNights: true,
    backgroundVolume: 50, chimeVolume: 50
};

/** The chime for an hour, planned before it is due. */
type PlannedChime = { hour: Date, chime: Chime, announced: boolean };


/**
 * The sound of the clock: the leaf button with its panel, and a chime at the top of the hour.
 *
 * @remarks
 * The sound is on unless someone turned it off. Browsers keep a page silent until someone clicks or types,
 * so it starts with the first click anywhere on the page.
 * The panel also has the settings of the scene, see scene-panel.ts, so opening it leaves a sound that is off alone.
 *
 * It has a timer of its own, as a hidden page does not draw but should still chime.
 */
export class ClockSound {

    private settings: Settings = { ...DEFAULTS };
    private context?: AudioContext;
    private wood?: WoodSound;
    private playing?: Settings['background'];
    private planned?: PlannedChime;
    private preview?: Chime;
    private rain = 0;
    private wind = 0;
    private needsVoices = false;
    private waiting?: { voice: AardvarkVoice, seconds: number, until: number };

    private button = document.getElementById('sound-button') as HTMLButtonElement;
    private panel = document.getElementById('sound-panel') as HTMLFormElement;
    private toggle = document.getElementById('sound-toggle') as HTMLButtonElement;

    /**
     * @param onHourChime - called when the chime for the hour starts
     * @param birdsong - tells how the birds sing at the moment
     */
    constructor(private onHourChime: () => void, private birdsong: () => Birdsong) {
        try {
            Object.assign(this.settings, JSON.parse(localStorage.getItem(STORAGE_KEY)));
        } catch {
            // no saved settings, or no access to them
        }
        this.bindPanel();
        if (this.settings.on) {
            const events = ['pointerup', 'keydown'];
            const wake = () => {
                if (this.settings.on && !this.isPlaying()) this.start();
                else events.forEach(name => removeEventListener(name, wake));
            };
            events.forEach(name => addEventListener(name, wake));
        }
        setInterval(() => this.check(), CHECK_SECS * 1000);
    }

    /** Let the breeze swell, as a gust reaches the clock. */
    gust(): void {
        if (this.isPlaying()) this.wood.gust();
    }

    /** Crunch the leafs that something throws around. */
    crunch(leafs: number): void {
        if (this.isPlaying()) this.wood.crunch(leafs);
    }

    /** The bird on the clock sings, or calls once. */
    sing(): void {
        if (this.isPlaying()) this.wood.sing();
    }

    /** Let it rain, from 0 for not at all to 1. */
    setRain(rain: number): void {
        this.rain = rain;
        this.wood?.setRain(rain);
    }

    /** Let the wind blow, from 0 for the usual breeze to 1 for a storm. */
    setWind(wind: number): void {
        this.wind = wind;
        if (this.wood) this.wood.wind = wind;
    }

    /** Roll the thunder of a far-off storm, some seconds from now. */
    thunder(seconds: number): void {
        if (this.isPlaying()) this.wood.thunder(seconds);
    }

    /** Get the voices for the countdown ready. Call some time before. */
    prepareVoices(): void {
        this.needsVoices = true;
        this.wood?.loadVoices();
    }

    /** The brothers call out a number, or 'happy' for the greeting. */
    callOut(word: string): void {
        if (this.isPlaying()) this.wood.callOut(word);
    }

    /** A rocket hisses as it climbs. */
    launch(firework: Firework, seconds: number): void {
        if (this.isPlaying()) this.wood.launch(firework, seconds);
    }

    /** The pop and crackle of a firework. */
    firework(firework: Firework): void {
        if (this.isPlaying()) this.wood.firework(firework);
    }

    /** Scold like a squirrel, if the sound is on. */
    chatter(): void {
        if (this.isPlaying()) this.wood.chatter();
    }

    /** Hoot like an owl, if the sound is on. */
    hoot(): void {
        if (this.isPlaying()) this.wood.hoot();
    }

    /** Laugh, whisper or rustle like the woodsmen, if the sound is on. */
    playWoodsman(sound: WoodsmanSound): void {
        if (this.isPlaying()) this.wood.playWoodsman(sound);
    }

    /** Cut that off, as they duck. */
    hushWoodsmen(): void {
        this.wood?.hushWoodsmen();
    }

    /** Beat the wings of the bird, as it lands or takes off. */
    flutter(): void {
        if (this.isPlaying()) this.wood.flutter();
    }

    /** Click the tongue of the aardvark some times. */
    click(count: number, seconds: number): void {
        if (this.isPlaying()) this.wood.click(count, seconds);
    }

    /**
     * The aardvark answers a touch. If that is the first click on the page, the sound only starts with it, so
     * the answer waits a moment for that.
     */
    playAardvark(voice: AardvarkVoice, seconds: number): void {
        if (this.isPlaying()) this.wood.playAardvark(voice, seconds);
        else if (this.settings.on) this.waiting = { voice, seconds, until: performance.now() + MAX_WAIT_MS };
    }

    closePanel(): void {
        this.showPanel(false);
        this.button.focus({ preventScroll: true });
    }

    private isPlaying(): boolean {
        return this.settings.on && this.context?.state == 'running';
    }

    private bindPanel(): void {
        const { button, panel, settings } = this;
        // the selects have a value too, and the rest of an input is not used on them
        const control = (name: keyof Settings) => panel.elements.namedItem(name) as HTMLInputElement;
        for (const name of ['background', 'chime', 'backgroundVolume', 'chimeVolume'] as const) {
            const input = control(name);
            input.value = String(settings[name]);
            // a saved choice that is no longer offered
            if (!input.value) input.value = String(DEFAULTS[name]);
        }
        control('count').checked = settings.count;
        control('quietNights').checked = settings.quietNights;
        const read = () => {
            settings.background = control('background').value as Settings['background'];
            settings.chime = control('chime').value as Settings['chime'];
            settings.count = control('count').checked;
            settings.quietNights = control('quietNights').checked;
            settings.backgroundVolume = Number(control('backgroundVolume').value);
            settings.chimeVolume = Number(control('chimeVolume').value);
        };
        read();
        panel.addEventListener('input', event => {
            const { chime, count, quietNights } = settings;
            read();
            // plan the next chime again if it would sound different, but do not cut one off
            if ((chime != settings.chime || count != settings.count || quietNights != settings.quietNights) &&
                !this.planned?.announced) this.cancelPlanned();
            if ((event.target as HTMLInputElement).name == 'chime') this.stopPreview();
            this.save();
            this.apply();
        });
        panel.addEventListener('submit', event => event.preventDefault());

        button.addEventListener('click', () => this.showPanel(Boolean(panel.hidden)));
        document.getElementById('about-open').addEventListener('click', () => this.closePanel()); // src/about.ts opens the window
        document.getElementById('sound-play').addEventListener('click', () => this.playPreview());
        this.toggle.addEventListener('click', () => settings.on ? this.stop() : this.start());
        addEventListener('keydown', event => {
            if (event.key != 'Escape' || panel.hidden) return;
            this.showPanel(false);
            button.focus();
        });
        document.getElementById('scene').addEventListener('pointerdown', () => this.showPanel(false));
        button.hidden = false;
        this.showState();
    }

    private showPanel(show: boolean): void {
        this.panel.hidden = !show;
        this.button.setAttribute('aria-expanded', String(show));
    }

    private showState(): void {
        const playing = this.isPlaying();
        this.button.classList.toggle('on', playing);
        this.button.setAttribute('aria-label', playing ? 'Settings, sound is on' : 'Settings, sound is off');
        this.button.title = 'Scene and sound';
        this.toggle.textContent = this.settings.on ? 'Turn sound off' : 'Turn sound on';
        document.getElementById('sound-controls').hidden = !this.settings.on;
    }

    private save(): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch {
            // the settings last until the page closes
        }
    }

    /** Turn the sound on. Browsers allow it only from a click or a key press. */
    private start(): void {
        this.settings.on = true;
        this.save();
        if (!this.context) {
            this.context = new AudioContext();
            this.context.addEventListener('statechange', () => this.apply());
            this.wood = new WoodSound(this.context);
            this.wood.setRain(this.rain);
            this.wood.wind = this.wind;
            this.wood.birdsong = this.birdsong;
            if (this.needsVoices) this.wood.loadVoices();
        }
        this.context.resume();
        this.apply();
    }

    private stop(): void {
        this.settings.on = false;
        this.save();
        this.cancelPlanned();
        this.stopPreview();
        this.apply();
        // let it fade out first
        setTimeout(() => {
            if (!this.settings.on) this.context?.suspend();
        }, 1500);
    }

    /** Have the sound match the settings. */
    private apply(): void {
        this.showState();
        if (!this.wood) return;
        const { on, background, backgroundVolume, chimeVolume } = this.settings;
        const now = this.context.currentTime;
        // the middle of the slider is the level the sounds were made for, and its end 4 times that
        this.wood.backgroundVolume.gain.setTargetAtTime((backgroundVolume / 50) ** 2, now, 0.05);
        this.wood.chimeVolume.gain.setTargetAtTime((chimeVolume / 50) ** 2, now, 0.05);

        if (this.waiting && this.isPlaying()) {
            const { voice, seconds, until } = this.waiting;
            this.waiting = undefined;
            if (performance.now() < until) this.wood.playAardvark(voice, seconds);
        }

        const wanted = on ? background : 'off';
        if (wanted == (this.playing ?? 'off') || on && !this.isPlaying()) return;
        this.playing = wanted;
        if (wanted == 'off') this.wood.stopBackground();
        else this.wood.startBackground(wanted);
        this.check();
    }

    private check(): void {
        if (!this.isPlaying()) return;
        this.wood.advance(PLAN_SECS);
        this.checkHourChime();
    }

    // ---- chimes

    /** Plan the chime for the next hour once it is near, and keep it in step with the time. */
    private checkHourChime(): void {
        const { planned } = this;
        const now = Date.now();
        const { currentTime } = this.context;
        const secsUntil = (time: Date) => (time.getTime() - now) / 1000;

        if (planned) {
            // the two times drift apart if the computer sleeps, or its clock is set
            const error = secsUntil(planned.hour) - (planned.chime.start - currentTime);
            if (currentTime < planned.chime.start) {
                if (Math.abs(error) > MAX_CHIME_ERROR_SECS) this.cancelPlanned();
            } else if (!planned.announced) {
                planned.announced = true;
                this.stopPreview();
                this.onHourChime();
            } else if (currentTime > planned.chime.end) this.planned = undefined;
            return;
        }

        const { chime, count, quietNights } = this.settings;
        if (chime == 'off') return;
        const hour = new Date(now);
        hour.setHours(hour.getHours() + 1, 0, 0, 0);
        const seconds = secsUntil(hour);
        if (seconds > CHIME_PLAN_SECS) return;
        const [night, morning] = NIGHT_HOURS;
        if (quietNights && (hour.getHours() >= night || hour.getHours() < morning)) return;
        this.planned = {
            hour, announced: false,
            chime: this.wood.chime(chime, count ? strikesAt(hour) : 0, currentTime + seconds)
        };
    }

    private cancelPlanned(): void {
        if (this.planned) this.wood.stopChime(this.planned.chime);
        this.planned = undefined;
    }

    /** Play the chime as it would sound at this hour. */
    private playPreview(): void {
        this.stopPreview();
        const { chime, count } = this.settings;
        if (this.isPlaying() && chime != 'off') this.preview = this.wood.chime(chime, count ? strikesAt(new Date()) : 0);
    }

    private stopPreview(): void {
        if (this.preview) this.wood.stopChime(this.preview);
        this.preview = undefined;
    }
}

function strikesAt(time: Date): number {
    return time.getHours() % 12 || 12;
}
