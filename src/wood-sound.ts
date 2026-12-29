import type { Firework } from "./fireworks";
import type { AardvarkVoice } from "./aardvark";
import { PARTY_VOICES } from "./party-voices";
import { MathUtils } from "./util";


export type BackgroundName = 'kalimba' | 'flute' | 'woods';
export type ChimeName = 'marimba' | 'bamboo' | 'log';

/** How the birds sing: in full, only single calls as in winter, or hardly at all. */
export type Birdsong = 'song' | 'calls' | 'hush';

// One scale for everything, so that a chime always fits the notes around it.
const NOTE = {
    D3: 146.83, A3: 220, B3: 246.94, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440, B4: 493.88,
    D5: 587.33, E5: 659.26, Fs5: 739.99, A5: 880, B5: 987.77, D6: 1174.66
};
const FLUTE_SCALE = [NOTE.A3, NOTE.B3, NOTE.D4, NOTE.E4, NOTE.Fs4, NOTE.A4, NOTE.B4];
const KALIMBA_SCALE = [...FLUTE_SCALE, NOTE.D5, NOTE.E5, NOTE.Fs5, NOTE.A5];
const BAMBOO_TUBES = [NOTE.D5, NOTE.E5, NOTE.Fs5, NOTE.A5, NOTE.B5, NOTE.D6];

// What a struck piece of wood or metal rings with: [times its pitch, loudness, seconds to fade]
type Partials = [number, number, number][];
const KALIMBA: Partials = [[1, 1, 2.6], [2.01, 0.16, 1.1], [5.4, 0.1, 0.35]];
const MARIMBA: Partials = [[1, 1, 1.9], [3.93, 0.22, 0.5], [9.2, 0.05, 0.12]];
const BAMBOO: Partials = [[1, 1, 0.34], [2.71, 0.45, 0.16], [5.15, 0.2, 0.07]];
const LOG: Partials = [[1, 1, 1.5], [1.52, 0.35, 0.6], [2.47, 0.3, 0.35], [4.1, 0.12, 0.12]];

const STRIKE_SECS = 1.6;                  // from one knock that counts the hours to the next
const WIND = [0.16, 0.55];                // the breeze wanders between these. 0 is still
const STORM = 1.1;                        // how much a storm adds to that, in times the breeze
const WIND_CHANGE_SECS = [2.5, 6];
const GUST_SECS = 6;
const SONG_WAIT_SECS = [14, 45];          // from one bird in the woods to the next
const CALL_WAIT_SECS = [70, 180];         // and when they only call
const HUSH_CALL_CHANCE = 0.2;             // that one calls after such a wait all the same
const CALL_LOUDNESS = 0.6;                // next to a song

/** A voice of one of the woodsmen, small and high. The formants are what make a vowel out of a buzz: [pitch, sharpness, loudness]. */
type Voice = { pitch: number[], syllablesPerSec: number, squeaks: number };
type Vowel = [number, number, number][];
const BIG_VOICE: Voice = { pitch: [395, 445], syllablesPerSec: 4.8, squeaks: 0.06 };
const LITTLE_VOICE: Voice = { pitch: [510, 580], syllablesPerSec: 5.5, squeaks: 0.2 };
const HEE: Vowel = [[520, 2.5, 1], [2900, 9, 0.9], [3700, 10, 0.5]];
const HEH: Vowel = [[740, 3, 1], [2350, 8, 0.8], [3500, 10, 0.35]];
const HAH: Vowel = [[980, 3.5, 1], [1750, 7, 0.7], [3300, 10, 0.3]];
const LAUGH_LOUDNESS = 0.11;
const WAVER_CENTS = 700;                  // the noise that has the voice waver is faint, so this is a lot more than what is heard
const MAX_BREATH_SECS = 1.5;              // a longer laugh has a breath in the middle
const FAR_VOICE = 0.8;                    // how loud they are among the far trees
const NIGHT_VOICE = 0.55;                 // and how loud at night

const FIREWORK_DELAY_SECS = 0.7;          // after its light, as it is far away
const FADE_IN_SECS = 2;
const FADE_OUT_SECS = 1.2;

/** Where sounds are played into, and the fader behind it. */
type Space = { input: GainNode, fader: GainNode };

/** One part of the wind: noise through a filter. A higher power has it follow stronger wind only. */
type WindLayer = { source: AudioBufferSourceNode, sound: AudioNode, level: GainNode, loud: number, power: number };

/** Something that plays again and again. It returns the seconds until its next turn. */
type Stream = { at: number, play: (t: number) => number };

/** Rain is there all the time, but silent on a dry day. */
type Rain = { sources: AudioBufferSourceNode[], levels: GainNode[] };

type Background = { air: Space, far: Space, layers: WindLayer[], streams: Stream[], rain: Rain };

/** What the woodsmen do that can be heard: a laugh, a single giggle, a whisper, or the leafs that they brush against. */
export type WoodsmanNoise = 'laugh' | 'hee' | 'psst' | 'rustle';

/** Who makes a noise and where. x goes from -1 to 1 across the view, and seconds is how long he laughs. */
export type WoodsmanSound = { noise: WoodsmanNoise, isLittle: boolean, isFar: boolean, isNight: boolean, x: number, seconds: number };

export type Chime = { space: Space, start: number, end: number };

const { random } = Math;
const randomIn = ([min, max]: number[]) => MathUtils.random(min, max);
const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];


/**
 * Makes the sounds of a wood: a background that never repeats, chimes for the hour, gusts and
 * crunching leafs.
 *
 * @remarks
 * There are no recordings. Everything is noise and sine waves, shaped as it plays. Times are in
 * seconds of the audio context. The background is planned ahead a little at a time, so call
 * advance() at least once a second or so.
 */
export class WoodSound {

    /** Set the gain of these to change how loud the background, or the chimes, are. */
    readonly backgroundVolume: GainNode;
    readonly chimeVolume: GainNode;

    /** Asked before each time a bird sings. */
    birdsong: () => Birdsong = () => 'song';

    /** How hard the wind blows in the town, from 0 for the usual breeze to 1 for a storm. */
    wind = 0;

    private background?: Background;
    private rain = 0;
    private chimes = new Array<Chime>();
    private woodsmen = new Array<{ level: GainNode, end: number }>(); // what they play into, until it ends
    private voices = new Map<string, AudioBuffer>();
    private partySpaces?: { near: Space, sky: Space };
    private aardvarkSpace?: Space;
    private pink: AudioBuffer;
    private leafs: AudioBuffer;
    private echo: AudioBuffer;

    constructor(private context: BaseAudioContext) {
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.ratio.value = 12;
        limiter.attack.value = 0.003;
        limiter.connect(context.destination);
        this.backgroundVolume = this.gain(1, limiter);
        this.chimeVolume = this.gain(1, limiter);

        // the two loops differ in length, so together they do not repeat
        this.pink = this.createNoise(19, true, fillPink);
        this.leafs = this.createNoise(13, true, fillLeafs);
        this.echo = this.createNoise(2.6, false, fillEcho);
    }

    // ---- backgrounds

    /** Start a background, in place of the one that plays. */
    startBackground(name: BackgroundName): void {
        this.stopBackground();
        const t = this.context.currentTime + 0.05;
        this.background = {
            air: this.createSpace(this.backgroundVolume, 1, 0),
            far: this.createSpace(this.backgroundVolume, 0.35, 0.9),
            layers: [], streams: [], rain: { sources: [], levels: [] }
        };
        for (const { fader } of [this.background.air, this.background.far]) {
            fader.gain.setValueAtTime(0, t);
            fader.gain.linearRampToValueAtTime(1, t + FADE_IN_SECS);
        }
        if (name == 'kalimba') this.startKalimba(t);
        else if (name == 'flute') this.startFlute(t);
        else this.startWoods(t);
        this.startRain(t);
    }

    stopBackground(): void {
        if (!this.background) return;
        const { air, far, layers, rain } = this.background;
        this.background = undefined;
        this.close(air, FADE_OUT_SECS);
        this.close(far, FADE_OUT_SECS);
        for (const source of [...layers.map(layer => layer.source), ...rain.sources]) {
            source.stop(this.context.currentTime + FADE_OUT_SECS + 0.1);
        }
    }

    /** Plan the background up to some seconds from now. */
    advance(seconds: number): void {
        if (!this.background) return;
        const { currentTime } = this.context;
        for (const stream of this.background.streams) {
            while (stream.at < currentTime + seconds) {
                stream.at = Math.max(stream.at, currentTime + 0.02);
                stream.at += stream.play(stream.at);
            }
        }
    }

    private startKalimba(t: number): void {
        this.startBreeze(t, 0.16, 0.05, 0.3);
        const soft = this.filter('lowpass', 1700, 0.3, this.background.far.input);
        this.repeatPhrases(t + 2.5, KALIMBA_SCALE, [1, 4], [0.55, 1.5], [7, 18], (at, pitch, loud, seconds, last) => {
            this.strikeKalimba(soft, at, pitch, loud * 0.07);
            if (last && pitch < 400 && random() < 0.5) this.strikeKalimba(soft, at + 0.03, pitch * 2, loud * 0.035);
        });
    }

    private startFlute(t: number): void {
        this.startBreeze(t, 0.2, 0.06, 0.16);
        const soft = this.filter('lowpass', 1500, 0.3, this.background.far.input);
        this.repeatPhrases(t + 2.5, FLUTE_SCALE, [1, 3], [2.4, 4.6], [12, 26], (at, pitch, loud, seconds, last) =>
            this.blowFlute(soft, at, pitch, loud * 0.032, seconds * (last ? 1.25 : 1.05)));
        this.repeat(t + randomIn([12, 18]), at => {
            if (!this.chimeEndAt(at)) this.strikeLog(soft, at, pick([NOTE.D3, NOTE.A3, NOTE.D4]), 0.06);
            return randomIn([14, 34]);
        });
    }

    private startWoods(t: number): void {
        this.startBreeze(t, 0.17, 0.07, 0.42);
        const far = this.background.far.input;
        this.repeat(t + 4, at => {
            const birdsong = this.birdsong();
            if (birdsong != 'hush' || random() < HUSH_CALL_CHANCE) this.singBird(far, at, randomIn([0.02, 0.04]), birdsong);
            return randomIn(birdsong == 'song' ? SONG_WAIT_SECS : CALL_WAIT_SECS);
        });
        this.repeat(t + randomIn([9, 14]), at => {
            this.creak(far, at, randomIn([0.025, 0.045]));
            return randomIn([25, 60]);
        });
    }

    private repeat(at: number, play: (t: number) => number): void {
        this.background.streams.push({ at, play });
    }

    /** Play a few notes that wander over a scale, then a silence, again and again. */
    private repeatPhrases(start: number, scale: number[], notes: number[], gapSecs: number[], silenceSecs: number[],
        play: (t: number, pitch: number, loud: number, seconds: number, last: boolean) => void): void {
        let step = Math.floor(scale.length / 2);
        this.repeat(start, t => {
            const chimeEnd = this.chimeEndAt(t);
            if (chimeEnd) return chimeEnd - t + randomIn([1, 4]);

            const count = Math.round(randomIn(notes));
            let at = t;
            for (let i = 0; i < count; i++) {
                step += pick([-3, -2, -1, -1, 1, 1, 2, 3]);
                if (step < 0) step = -step;
                if (step >= scale.length) step = 2 * (scale.length - 1) - step;
                const seconds = randomIn(gapSecs);
                play(at, scale[step], randomIn([0.55, 1]) * (i ? 0.85 : 1), seconds, i == count - 1);
                at += seconds;
            }
            return at - t + randomIn(silenceSecs);
        });
    }

    /** Start the wind, with how loud its parts are: moving air, its hiss through branches, and leafs. */
    private startBreeze(t: number, air: number, hiss: number, leafs: number): void {
        const { background } = this;
        const addLayer = (buffer: AudioBuffer, loud: number, power: number, type: BiquadFilterType, frequency: number) => {
            const source = this.context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            const level = this.gain(0, background.air.input);
            level.gain.setValueAtTime(0, t);
            const sound = this.filter(type, frequency, 0.4, level);
            source.connect(sound);
            source.start(t, random() * buffer.duration);
            background.layers.push({ source, sound, level, loud, power });
        };
        addLayer(this.pink, air, 1, 'lowpass', 380);
        addLayer(this.pink, hiss, 1.3, 'bandpass', 950);
        addLayer(this.leafs, leafs, 1.7, 'highpass', 1700);

        this.repeat(t, at => {
            const seconds = randomIn(WIND_CHANGE_SECS);
            const wind = randomIn(WIND) * (1 + STORM * this.wind);
            for (const { level, loud, power } of background.layers) {
                level.gain.linearRampToValueAtTime(loud * wind ** power, at + seconds);
            }
            return seconds;
        });
    }

    /** Let it rain, from 0 for not at all to 1. Only heard along with a background. */
    setRain(rain: number): void {
        if (Math.abs(rain - this.rain) < 0.01 && rain != 0 || rain == this.rain) return;
        this.rain = rain;
        for (const { gain } of this.background?.rain.levels ?? []) gain.setTargetAtTime(rain, this.context.currentTime, 0.3);
    }

    private startRain(t: number): void {
        const { air, far, rain } = this.background;
        const [near, distant] = [air, far].map(space => {
            const level = this.gain(this.rain, space.input);
            rain.levels.push(level);
            return level;
        });
        const addNoise = (buffer: AudioBuffer, loud: number, type: BiquadFilterType, frequency: number) => {
            const source = this.context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.connect(this.filter(type, frequency, 0.4, this.gain(loud, near)));
            source.start(t, random() * buffer.duration);
            rain.sources.push(source);
        };
        addNoise(this.pink, 0.09, 'bandpass', 2600);
        addNoise(this.leafs, 0.16, 'highpass', 2400); // drops on leafs
        // drops that fall from the branch
        this.repeat(t + 1, at => {
            const pitch = randomIn([700, 1500]);
            const drip = this.createTone(at, at + 0.12);
            drip.frequency.setValueAtTime(pitch, at);
            drip.frequency.exponentialRampToValueAtTime(pitch * 1.7, at + 0.06);
            drip.connect(this.createFade(distant, at, 0.003, 0.08, randomIn([0.015, 0.05])));
            return randomIn([0.25, 1.3]);
        });
    }

    /** Let the breeze swell once. */
    gust(): void {
        if (!this.background) return;
        const t = this.context.currentTime + 0.03;
        for (const { sound, loud, power } of this.background.layers) {
            const swell = this.gain(0, this.background.air.input);
            swell.gain.setValueCurveAtTime(Array.from({ length: 64 }, (_, i) =>
                loud * Math.sin(Math.PI * (i / 63) ** 0.7) ** (2 * power)), t, GUST_SECS);
            sound.connect(swell);
            setTimeout(() => sound.disconnect(swell), (GUST_SECS + 1) * 1000);
        }
    }

    /** Thunder far away: a few dull rolls that run into each other. Only heard along with a background. */
    thunder(delaySecs: number): void {
        if (!this.background) return;
        const { far, air } = this.background;
        const start = this.context.currentTime + delaySecs;
        const rolls = Math.round(randomIn([3, 5]));
        let t = start;
        for (let i = 0; i < rolls; i++) {
            const loud = randomIn([0.6, 1]) * (1 - 0.6 * i / rolls);
            const attack = randomIn([0.15, 0.5]);
            const fade = randomIn([1.8, 3.2]);
            this.playNoise(this.filter('lowpass', randomIn([110, 190]), 0.6, far.input), this.pink, t, attack, fade, 1.1 * loud);
            // small speakers can't play the lowest part
            this.playNoise(this.filter('bandpass', randomIn([240, 340]), 0.7, air.input), this.pink, t, attack, fade * 0.7, 0.22 * loud);
            t += randomIn([0.4, 1.3]);
        }
    }

    /** Get the voices of the brothers ready. */
    async loadVoices(): Promise<void> {
        if (this.voices.size) return;
        await Promise.all(Object.keys(PARTY_VOICES).map(who => Promise.all(Object.keys(PARTY_VOICES[who]).map(async word => {
            const bytes = Uint8Array.from(atob(PARTY_VOICES[who][word]), char => char.charCodeAt(0));
            this.voices.set(who + word, await this.context.decodeAudioData(bytes.buffer));
        }))));
    }

    /** The new year is heard whether or not a background plays. */
    private get party(): { near: Space, sky: Space } {
        return this.partySpaces ??= { near: this.createSpace(this.backgroundVolume, 1, 0.22), sky: this.createSpace(this.backgroundVolume, 0.7, 1.6) };
    }

    private panned(x: number, to: AudioNode): AudioNode {
        const side = this.context.createStereoPanner();
        side.pan.value = Math.min(1, Math.max(-1, x));
        side.connect(to);
        return side;
    }

    /** The brothers call out a number, or 'happy' for the greeting. */
    callOut(word: string): void {
        const t = this.context.currentTime + 0.02;
        // the little one is always behind, now more and now less
        for (const [who, late, x, loud] of [['big', randomIn([0, 0.05]), 0.42, 0.34], ['little', randomIn([0.1, 0.24]), 0.52, 0.27]] as const) {
            const buffer = this.voices.get(who + word);
            if (!buffer) continue;
            const voice = this.context.createBufferSource();
            voice.buffer = buffer;
            voice.connect(this.gain(loud * randomIn([0.85, 1.1]), this.panned(x, this.party.near.input)));
            voice.start(t + late);
        }
    }

    /** From far away the rockets are only a faint hiss, now and then. */
    launch({ x }: Firework, seconds: number): void {
        if (random() > 0.35) return;
        const t = this.context.currentTime + FIREWORK_DELAY_SECS;
        const hiss = this.filter('bandpass', 900, 1.2, this.panned(x * 0.5, this.party.sky.input));
        hiss.frequency.setValueAtTime(700, t);
        hiss.frequency.exponentialRampToValueAtTime(1500, t + seconds);
        this.playNoise(hiss, this.pink, t, 0.3, seconds, 0.05);
    }

    /** A soft pop far behind the woods, which rolls away between the trees. */
    firework({ x, size, willow }: Firework): void {
        const t = this.context.currentTime + FIREWORK_DELAY_SECS + randomIn([-0.1, 0.15]);
        const loud = 0.6 + 0.4 * size;
        const to = this.filter('highpass', 170, 0.5, this.panned(x * 0.5, this.party.sky.input));
        this.playNoise(this.filter('bandpass', randomIn([420, 560]), 0.8, to), this.pink, t, 0.006, 0.22, 0.34 * loud);
        this.playNoise(this.filter('bandpass', 300, 0.6, to), this.pink, t + 0.03, 0.05, 1, 0.1 * loud);
        const crackles = willow ? 30 : Math.round(randomIn([0, 9]));
        for (let i = 0; i < crackles; i++) {
            const at = t + (willow ? randomIn([0.7, 2.8]) : randomIn([0.6, 1.6]));
            this.playNoise(this.filter('bandpass', randomIn([1500, 3000]), 1.5, to), this.pink, at, 0.001, randomIn([0.012, 0.04]), randomIn([0.05, 0.16]));
        }
    }

    /** Crunch some leafs. Only heard along with a background. */
    crunch(leafs: number): void {
        if (!this.background) return;
        const t = this.context.currentTime + 0.01;
        const { input } = this.background.air;
        const loud = Math.min(1, leafs / 6) * randomIn([0.6, 1]);
        const leafy = this.filter('bandpass', randomIn([1600, 2300]), 0.5, input);
        this.playNoise(leafy, this.leafs, t, 0.03, randomIn([0.16, 0.26]), 1.1 * loud);
        this.playNoise(leafy, this.leafs, t + 0.06, 0.02, 0.12, 0.7 * loud);
        if (leafs > 4) this.playNoise(this.filter('lowpass', 260, 0.5, input), this.pink, t, 0.01, 0.1, 0.25 * loud);
    }

    /** A bird that sings, or calls once, close by. Only heard along with a background. */
    sing(): void {
        if (this.background) this.singBird(this.background.far.input, this.context.currentTime + 0.02, 0.07, this.birdsong());
    }

    /** A squirrel that scolds. Only heard along with a background. */
    chatter(): void {
        if (!this.background) return;
        const { input } = this.background.air;
        const calls = Math.round(randomIn([6, 9]));
        let t = this.context.currentTime + 0.02;
        for (let i = 0; i < calls; i++) {
            const loud = randomIn([0.6, 1]) * (1 - i / calls / 2);
            this.playNoise(this.filter('bandpass', randomIn([2400, 3000]), 2.5, input), this.pink, t, 0.004, 0.05, 0.2 * loud);
            const bark = this.createTone(t, t + 0.08);
            bark.type = 'triangle';
            bark.frequency.setValueAtTime(1500, t);
            bark.frequency.exponentialRampToValueAtTime(800, t + 0.06);
            bark.connect(this.createFade(input, t, 0.004, 0.055, 0.03 * loud));
            t += randomIn([0.1, 0.16]);
        }
    }

    /** An owl that hoots: hoo, hoo-hoo. Only heard along with a background. */
    hoot(): void {
        if (!this.background) return;
        const { input } = this.background.far;
        const start = this.context.currentTime + 0.05;
        const pitch = randomIn([330, 370]);
        for (const [at, seconds] of [[0, 0.5], [0.85, 0.22], [1.25, 0.6]]) {
            const t = start + at;
            const end = t + seconds;
            const level = this.gain(0, input);
            level.gain.setValueAtTime(0, t);
            level.gain.linearRampToValueAtTime(0.09, t + seconds * 0.35);
            level.gain.linearRampToValueAtTime(0, end);
            for (const [ratio, share] of [[1, 1], [2, 0.08]]) {
                const tone = this.createTone(t, end);
                tone.frequency.setValueAtTime(pitch * ratio * 0.94, t);
                tone.frequency.linearRampToValueAtTime(pitch * ratio, t + seconds * 0.3);
                tone.frequency.linearRampToValueAtTime(pitch * ratio * 0.9, end);
                tone.connect(this.gain(share, level));
            }
        }
    }

    /** The wings of a small bird. Only heard along with a background. */
    flutter(): void {
        if (!this.background) return;
        const wings = this.filter('bandpass', 700, 0.7, this.background.air.input);
        const beats = 8;
        for (let i = 0; i < beats; i++) {
            this.playNoise(wings, this.pink, this.context.currentTime + 0.02 + i * 0.12, 0.02, 0.07, 0.25 * (1 - i / beats / 2));
        }
    }

    /**
     * Click a tongue in a cheek. Only heard along with a background.
     *
     * @param count - how many clicks
     * @param seconds - from one to the next
     */
    click(count: number, seconds: number): void {
        if (!this.background) return;
        const { input } = this.background.air;
        const pitch = randomIn([950, 1150]);
        for (let i = 0; i < count; i++) {
            const t = this.context.currentTime + 0.02 + i * seconds;
            const loud = randomIn([0.8, 1]);
            // the cheek lets go of the tongue
            this.playNoise(this.filter('bandpass', 2600, 1.2, input), this.pink, t, 0.002, 0.022, 0.28 * loud);
            // and the mouth rings, hollow and for a moment only
            const end = t + 0.07;
            for (const [ratio, share] of [[1, 1], [2.3, 0.35]]) {
                const tone = this.createTone(t, end);
                tone.frequency.setValueAtTime(pitch * ratio * 1.5, t);
                tone.frequency.exponentialRampToValueAtTime(pitch * ratio, t + 0.025);
                tone.connect(this.createFade(input, t + 0.004, 0.002, 0.045, 0.09 * share * loud));
            }
        }
    }

    // ---- the aardvark

    /** The aardvark answers a touch, whether or not a background plays, as someone asked for it. */
    playAardvark(voice: AardvarkVoice, seconds: number): void {
        const { input } = this.aardvarkSpace ??= this.createSpace(this.backgroundVolume, 1, 0.12);
        const t = this.context.currentTime + 0.02;
        if (voice == 'snort') {
            // a gasp, and a burst through loose lips
            this.playNoise(this.filter('bandpass', 1500, 0.9, input), this.pink, t, 0.04, 0.07, 0.3);
            this.blow(input, t + 0.08, 0.34, 0.75, 31);
            this.hum(input, t + 0.08, [[0, 235], [0.06, 290], [0.28, 125]], 0.28, 0.13, 31);
        } else if (voice == 'sniff') {
            for (let at = 0; at < seconds; at += randomIn([0.13, 0.19])) {
                const nose = this.filter('bandpass', randomIn([1700, 2300]), 1.6, input);
                nose.frequency.linearRampToValueAtTime(2700, t + at + 0.09);
                this.playNoise(nose, this.pink, t + at, 0.05, 0.05, randomIn([0.4, 0.6]));
            }
        } else if (voice == 'grunt') {
            // mm-hm? The end goes up, as in a question
            this.hum(input, t, [[0, 150], [0.1, 138], [0.16, 132]], 0.17, 0.12, 0);
            this.hum(input, t + 0.23, [[0, 145], [0.1, 160], [0.3, 245]], 0.32, 0.15, 0);
        } else if (voice == 'grumble') {
            this.hum(input, t, [[0, 112], [seconds * 0.35, 138], [seconds, 98]], seconds, 0.17, 21);
            this.playNoise(this.filter('bandpass', 700, 0.8, input), this.pink, t + seconds - 0.1, 0.15, 0.4, 0.08); // and a sigh
        } else if (voice == 'giggle') {
            const count = Math.max(2, Math.round(seconds / 0.17));
            for (let i = 0; i < count; i++) {
                const pitch = randomIn([215, 270]) * (1 - 0.2 * i / count);
                const at = t + i * 0.17 + randomIn([0, 0.02]);
                this.hum(input, at, [[0, pitch], [0.03, pitch * 1.25], [0.11, pitch * 0.85]], 0.11, 0.12, 0);
                this.playNoise(this.filter('bandpass', 1300, 1, input), this.pink, at + 0.09, 0.02, 0.05, 0.1);
            }
        } else {
            this.blow(input, t, 0.55, 0.8, 24);
            this.hum(input, t + 0.05, [[0, 170], [0.45, 95]], 0.45, 0.13, 24);
            this.blow(input, t + 0.68, 0.22, 0.45, 28);
        }
    }

    /** Air through a long nose, that flutters some times a second. */
    private blow(to: AudioNode, t: number, seconds: number, loud: number, flutter: number): void {
        const nose = this.tremble(this.filter('bandpass', 620, 0.7, to), t, t + seconds, flutter, 0.45);
        this.playNoise(nose, this.pink, t, 0.02, seconds, loud);
        this.playNoise(this.filter('bandpass', 1900, 0.9, nose), this.pink, t, 0.01, seconds * 0.6, loud * 0.35);
    }

    /**
     * A voice from the throat, mostly through the nose.
     *
     * @param pitches - [seconds from the start, pitch], and it glides from one to the next
     * @param rattle - how often it flutters each second. 0 is smooth
     */
    private hum(to: AudioNode, t: number, pitches: [number, number][], seconds: number, loud: number, rattle: number): void {
        const end = t + seconds + 0.08;
        const level = this.gain(0, to);
        level.gain.setValueAtTime(0, t);
        level.gain.linearRampToValueAtTime(loud, t + Math.min(0.05, seconds * 0.3));
        level.gain.setValueAtTime(loud, t + seconds * 0.6);
        level.gain.linearRampToValueAtTime(0, end);
        const throat = rattle ? this.tremble(level, t, end, rattle, 0.4) : level;
        const mouth = this.context.createGain();
        for (const [frequency, sharpness, share] of [[330, 1.6, 1], [820, 3, 0.7], [2100, 5, 0.18]]) {
            mouth.connect(this.filter('bandpass', frequency, sharpness, this.gain(share * 1.1, throat)));
        }
        const voice = this.createTone(t, end);
        voice.type = 'sawtooth';
        for (const [at, pitch] of pitches) {
            if (at) voice.frequency.linearRampToValueAtTime(pitch, t + at);
            else voice.frequency.setValueAtTime(pitch, t);
        }
        voice.connect(mouth);
    }

    /** A gain that goes up and down. @param depth - 0.5 goes down to silence */
    private tremble(to: AudioNode, t: number, end: number, rate: number, depth: number): GainNode {
        const level = this.gain(1 - depth, to);
        const wave = this.createTone(t, end);
        wave.frequency.setValueAtTime(rate, t);
        wave.frequency.linearRampToValueAtTime(rate * 0.75, end);
        const swing = this.context.createGain();
        swing.gain.value = depth;
        wave.connect(swing);
        swing.connect(level.gain);
        return level;
    }

    // ---- the woodsmen

    /** The woodsman or his little brother. Only heard along with a background. */
    playWoodsman({ noise, isLittle, isFar, isNight, x, seconds }: WoodsmanSound): void {
        if (!this.background) return;
        const { currentTime } = this.context;
        const t = currentTime + 0.02;
        const { air, far } = this.background;
        const side = this.context.createStereoPanner();
        side.pan.value = 0.6 * Math.min(1, Math.max(-1, x));
        side.connect(isFar ? far.input : air.input);
        const level = this.gain((isFar ? FAR_VOICE : 1) * (isNight ? NIGHT_VOICE : 1), side);
        this.woodsmen = this.woodsmen.filter(({ end }) => end > currentTime);
        this.woodsmen.push({ level, end: t + seconds + 1 });

        const to = this.filter('lowpass', isFar ? 3000 : 6500, 0.3, level);
        const voice = isLittle ? LITTLE_VOICE : BIG_VOICE;
        if (noise == 'laugh') this.laugh(to, t, voice, seconds);
        else if (noise == 'hee') this.giggle(to, t, voice, pick([1, 2, 2]), 0.75 * LAUGH_LOUDNESS);
        else if (noise == 'psst') this.whisper(level, t);
        else this.rustle(level, t);
    }

    /** The woodsmen fall silent, as they duck. */
    hushWoodsmen(): void {
        const { currentTime } = this.context;
        for (const { level, end } of this.woodsmen) {
            if (end > currentTime) level.gain.setTargetAtTime(0, currentTime, 0.04);
        }
        this.woodsmen = [];
    }

    /** One run of giggles, or two with a quick breath in between. */
    private laugh(to: AudioNode, t: number, voice: Voice, seconds: number): void {
        const runs = seconds > MAX_BREATH_SECS ? 2 : 1;
        const breathSecs = 0.3;
        const count = Math.max(3, Math.round((seconds - (runs - 1) * breathSecs) / runs * voice.syllablesPerSec));
        for (let run = 0; run < runs; run++) {
            const end = this.giggle(to, t, voice, count, LAUGH_LOUDNESS * (run ? 0.8 : 1));
            // he draws his breath
            if (run < runs - 1) this.playNoise(this.filter('bandpass', 2300, 1.5, to), this.pink, end + 0.03, 0.17, 0.07, 0.07);
            t = end + breathSecs;
        }
    }

    /**
     * Hee-hee-hee: a buzz and a breath, shaped by the same mouth. Each syllable starts with the
     * breath, and its pitch hops up and falls.
     *
     * @returns the time when it ends
     */
    private giggle(to: AudioNode, t: number, voice: Voice, syllables: number, loud: number): number {
        const vowel = pick([HEE, HEE, HEH, HAH]);
        const length = 1 / voice.syllablesPerSec;
        const end = t + (syllables + 1) * length * 1.1;
        const pitch = randomIn(voice.pitch);

        const buzz = this.createTone(t, end);
        buzz.type = 'sawtooth';
        const breath = this.context.createBufferSource();
        breath.buffer = this.pink;
        breath.start(t, random() * (this.pink.duration - (end - t)));
        breath.stop(end);
        const mouth = this.context.createGain();
        const formants = vowel.map(([frequency, sharpness, share]) => {
            const formant = this.filter('bandpass', frequency, sharpness, this.gain(share, to));
            mouth.connect(formant);
            return formant;
        });
        const [buzzLevel, breathLevel] = [this.gain(0, mouth), this.gain(0, mouth)];
        buzz.connect(buzzLevel);
        breath.connect(breathLevel);
        const waver = this.context.createGain();
        waver.gain.value = WAVER_CENTS;
        waver.connect(buzz.detune);
        breath.connect(this.filter('lowpass', 25, 0.5, waver));

        let at = t;
        for (let i = 0; i < syllables; i++) {
            const share = syllables > 1 ? i / (syllables - 1) : 0;
            const swell = (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, share * 1.6))) * (1 - 0.5 * share ** 2) * randomIn([0.8, 1]);
            const squeak = random() < voice.squeaks ? 1.3 : 1;
            const note = pitch * (1.12 - 0.27 * share) * randomIn([0.95, 1.05]) * squeak;
            const voiced = at + length * 0.3;                // before that it is only an h
            const silent = voiced + length * randomIn([0.42, 0.55]);
            buzz.frequency.setValueAtTime(note * 0.94, at);
            buzz.frequency.setValueAtTime(note * 0.94, voiced);
            buzz.frequency.setTargetAtTime(note * 1.1, voiced, 0.012);
            buzz.frequency.setTargetAtTime(note * 0.78, voiced + 0.035, 0.07);
            formants.forEach((formant, n) => formant.frequency.setValueAtTime(vowel[n][0] * randomIn([0.95, 1.05]), at));

            buzzLevel.gain.setValueAtTime(0, voiced);
            buzzLevel.gain.linearRampToValueAtTime(loud * swell, voiced + 0.018);
            buzzLevel.gain.linearRampToValueAtTime(loud * swell * 0.7, voiced + (silent - voiced) * 0.6);
            buzzLevel.gain.linearRampToValueAtTime(0, silent + 0.015);
            breathLevel.gain.setValueAtTime(0, at);
            breathLevel.gain.linearRampToValueAtTime(loud * swell * 1.6, voiced);
            breathLevel.gain.linearRampToValueAtTime(loud * swell * 0.35, voiced + 0.03);
            breathLevel.gain.linearRampToValueAtTime(0, at + length * 0.95);
            at += length * randomIn([0.96, 1.06]);
        }
        return at;
    }

    /** Psst! */
    private whisper(to: AudioNode, t: number): void {
        this.playNoise(this.filter('bandpass', 1300, 0.8, to), this.pink, t, 0.002, 0.03, 0.15);
        const teeth = this.filter('highpass', 4200, 0.7, this.filter('bandpass', 6200, 1.4, to));
        this.playNoise(teeth, this.pink, t + 0.03, 0.05, 0.4, 0.33);
        this.playNoise(this.filter('bandpass', 4200, 1, to), this.pink, t + 0.3, 0.002, 0.04, 0.16);
    }

    /** A few leafs that he brushes against. */
    private rustle(to: AudioNode, t: number): void {
        const leafy = this.filter('bandpass', randomIn([2600, 3400]), 0.5, to);
        const brushes = Math.round(randomIn([2, 4]));
        for (let i = 0; i < brushes; i++) {
            this.playNoise(leafy, this.leafs, t, randomIn([0.04, 0.1]), randomIn([0.15, 0.3]), randomIn([0.25, 0.45]));
            t += randomIn([0.12, 0.3]);
        }
    }

    // ---- chimes

    /**
     * Play a chime. The notes of the background wait for it to end.
     *
     * @param name - which one
     * @param strikes - how many knocks follow it. 0 for none
     * @param start - when, in the time of the audio context
     */
    chime(name: ChimeName, strikes: number, start = this.context.currentTime + 0.05): Chime {
        const space = this.createSpace(this.chimeVolume, 0.8, 0.5);
        const { input } = space;
        let end = start + (name == 'marimba' ? this.playMarimba(input, start) :
            name == 'bamboo' ? this.playBamboo(input, start) : this.playLog(input, start));
        // a few leafs let go with it
        this.playNoise(this.filter('highpass', 1500, 0.3, input), this.leafs, start + 0.3, 1.1, 2.6, 0.16);

        for (let i = 0; i < strikes; i++) {
            const loud = randomIn([0.9, 1]);
            if (name == 'marimba') this.strikeMarimba(input, end, NOTE.D4, 0.17 * loud);
            else if (name == 'log') this.strikeLog(input, end, NOTE.D3 * 1.2, 0.2 * loud);
            else {
                this.strikeBamboo(input, end, NOTE.A4, 0.17 * loud);
                this.strikeBamboo(input, end + 0.012, NOTE.D5, 0.07 * loud);
            }
            end += STRIKE_SECS;
        }

        const { currentTime } = this.context;
        this.chimes = this.chimes.filter(chime => chime.end > currentTime);
        const chime = { space, start, end: end + 1 };
        this.chimes.push(chime);
        return chime;
    }

    stopChime(chime: Chime): void {
        this.close(chime.space, 0.4);
        this.chimes = this.chimes.filter(other => other != chime);
    }

    /** When the chime that plays at t, or is about to, ends. 0 if there is none. */
    private chimeEndAt(t: number): number {
        return Math.max(0, ...this.chimes.filter(({ start, end }) => t > start - 4 && t < end).map(({ end }) => end));
    }

    // Each of these returns the seconds until the first knock.

    /** Five notes that climb and fade. */
    private playMarimba(to: AudioNode, t: number): number {
        [[NOTE.A3, 0, 0.15], [NOTE.D4, 0.42, 0.17], [NOTE.Fs4, 0.84, 0.16], [NOTE.A4, 1.28, 0.14], [NOTE.D5, 1.9, 0.12]]
            .forEach(([pitch, at, loud]) => this.strikeMarimba(to, t + at, pitch, loud));
        return 4;
    }

    /** The wind tumbles the tubes together, then lets them settle. */
    private playBamboo(to: AudioNode, t: number): number {
        const taps = 17;
        for (let i = 0; i < taps; i++) {
            const share = i / (taps - 1);
            const at = 3.1 * (share + 0.16 * Math.sin(2 * Math.PI * share)) + randomIn([-0.05, 0.05]);
            const last = BAMBOO_TUBES.length - 1;
            const tube = Math.min(last, Math.max(0, Math.round(share * last + randomIn([-1.4, 1.4]))));
            this.strikeBamboo(to, t + Math.max(0, at), BAMBOO_TUBES[tube],
                (0.05 + 0.09 * Math.sin(Math.PI * share)) * randomIn([0.7, 1]));
        }
        return 4.4;
    }

    /** Slow taps on a log drum. */
    private playLog(to: AudioNode, t: number): number {
        [[NOTE.A3, 0, 0.15], [NOTE.D4, 0.75, 0.14], [NOTE.E4, 1.5, 0.1], [NOTE.A3, 1.75, 0.13]]
            .forEach(([pitch, at, loud]) => this.strikeLog(to, t + at, pitch, loud));
        return 4;
    }

    // ---- single sounds. Each plays into a node, at t, as loud as 0 to 1

    private strikeKalimba(to: AudioNode, t: number, pitch: number, loud: number): void {
        this.strike(to, t, pitch, loud, KALIMBA, 0.004);
        this.knock(to, t, 420, loud * 1.2);
    }

    private strikeMarimba(to: AudioNode, t: number, pitch: number, loud: number): void {
        this.strike(to, t, pitch, loud, MARIMBA);
        this.knock(to, t, 700, loud * 0.9);
    }

    private strikeBamboo(to: AudioNode, t: number, pitch: number, loud: number): void {
        this.strike(to, t, pitch, loud, BAMBOO, 0.0015);
        this.knock(to, t, pitch * 1.6, loud * 1.5);
    }

    private strikeLog(to: AudioNode, t: number, pitch: number, loud: number): void {
        this.strike(to, t, pitch, loud, LOG, 0.003, 0.05);
        this.knock(to, t, 520, loud * 1.6);
    }

    /** The ring of something struck. It can start a little sharp, by the share `drop`. */
    private strike(to: AudioNode, t: number, pitch: number, loud: number, partials: Partials, attack = 0.003, drop = 0): void {
        for (const [ratio, share, seconds] of partials) {
            const frequency = pitch * ratio;
            const end = t + attack + seconds;
            const tone = this.createTone(t, end);
            tone.frequency.setValueAtTime(frequency * (1 + drop), t);
            if (drop) tone.frequency.exponentialRampToValueAtTime(frequency, t + 0.05);
            tone.connect(this.createFade(to, t, attack, seconds, loud * share));
        }
    }

    /** The dull knock of a stick or thumb. */
    private knock(to: AudioNode, t: number, frequency: number, loud: number): void {
        this.playNoise(this.filter('bandpass', frequency, 1.4, to), this.pink, t, 0.002, 0.03, loud);
    }

    private playNoise(to: AudioNode, buffer: AudioBuffer, t: number, attack: number, fade: number, loud: number): void {
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.connect(this.createFade(to, t, attack, fade, loud));
        source.start(t, random() * (buffer.duration - attack - fade - 1));
        source.stop(t + attack + fade);
    }

    private blowFlute(to: AudioNode, t: number, pitch: number, loud: number, seconds: number): void {
        const end = t + seconds;
        const swell = Math.min(1.1, seconds * 0.35);
        const level = this.gain(0, to);
        level.gain.setValueAtTime(0, t);
        level.gain.linearRampToValueAtTime(loud, t + swell);
        level.gain.setValueAtTime(loud, end - swell);
        level.gain.linearRampToValueAtTime(0, end);

        const vibrato = this.createTone(t, end);
        vibrato.frequency.value = randomIn([4.2, 5]);
        const depth = this.context.createGain();
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(pitch * 0.005, t + seconds * 0.7);
        vibrato.connect(depth);

        for (const [ratio, share] of [[1, 1], [2, 0.14], [3, 0.05]]) {
            const tone = this.createTone(t, end);
            tone.frequency.setValueAtTime(pitch * ratio * 0.985, t);
            tone.frequency.linearRampToValueAtTime(pitch * ratio, t + 0.25);
            depth.connect(tone.frequency);
            tone.connect(this.gain(share, level));
        }
        const breath = this.context.createBufferSource();
        breath.buffer = this.pink;
        breath.connect(this.filter('bandpass', pitch * 2, 3, this.gain(0.9, level)));
        breath.start(t, random() * (this.pink.duration - seconds));
        breath.stop(end);
    }

    /** A few chirps that bend up, or a single soft one that only falls. */
    private singBird(to: AudioNode, t: number, loud: number, birdsong: Birdsong): void {
        const sings = birdsong == 'song';
        if (!sings) loud *= CALL_LOUDNESS;
        const pitch = randomIn([2300, 3300]);
        const bend = sings ? randomIn([1.1, 1.35]) : 0.97;
        const notes = sings ? Math.floor(randomIn([2, 6])) : 1;
        for (let i = 0; i < notes; i++) {
            const seconds = randomIn([0.07, 0.14]);
            const frequency = pitch * randomIn([0.94, 1.06]);
            const chirp = this.createTone(t, t + seconds);
            chirp.frequency.setValueAtTime(frequency, t);
            chirp.frequency.linearRampToValueAtTime(frequency * bend, t + seconds * 0.45);
            chirp.frequency.linearRampToValueAtTime(frequency * 0.92, t + seconds);
            const level = this.gain(0, to);
            level.gain.setValueAtTime(0, t);
            level.gain.linearRampToValueAtTime(loud * randomIn([0.6, 1]), t + seconds * 0.3);
            level.gain.linearRampToValueAtTime(0, t + seconds);
            chirp.connect(level);
            t += randomIn([0.13, 0.24]);
        }
    }

    /** A branch that leans on another. The wood sticks and slips, many times a second. */
    private creak(to: AudioNode, t: number, loud: number): void {
        const { sampleRate } = this.context;
        const seconds = randomIn([0.5, 1.1]);
        const buffer = this.context.createBuffer(1, Math.floor(seconds * sampleRate), sampleRate);
        const data = buffer.getChannelData(0);
        const slowest = randomIn([28, 45]);
        const fastest = slowest * randomIn([1.4, 2.2]);
        for (let at = 0; at < seconds;) {
            const share = at / seconds;
            data[Math.floor(at * sampleRate)] = Math.sin(Math.PI * share) * randomIn([0.5, 1]);
            at += randomIn([0.8, 1.2]) / (slowest + (fastest - slowest) * share);
        }
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        for (const [frequency, share] of [[340, 1], [780, 0.7], [1450, 0.3]]) {
            source.connect(this.filter('bandpass', frequency * randomIn([0.9, 1.1]), 14, this.gain(loud * share * 60, to)));
        }
        source.start(t);
    }

    // ---- building blocks

    private gain(value: number, to: AudioNode): GainNode {
        const gain = this.context.createGain();
        gain.gain.value = value;
        gain.connect(to);
        return gain;
    }

    private filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode): BiquadFilterNode {
        const filter = this.context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        filter.connect(to);
        return filter;
    }

    private createTone(start: number, end: number): OscillatorNode {
        const tone = this.context.createOscillator();
        tone.start(start);
        tone.stop(end);
        return tone;
    }

    /** A level that rises quickly and fades away. */
    private createFade(to: AudioNode, t: number, attack: number, fade: number, loud: number): GainNode {
        const level = this.gain(0, to);
        level.gain.setValueAtTime(0, t);
        level.gain.linearRampToValueAtTime(loud, t + attack);
        level.gain.exponentialRampToValueAtTime(loud * 0.001, t + attack + fade);
        return level;
    }

    /** Part of what plays into a space is heard as it is, and part as its echo between the trees. */
    private createSpace(volume: AudioNode, direct: number, echo: number): Space {
        const fader = this.gain(1, volume);
        const input = this.context.createGain();
        input.connect(this.gain(direct, fader));
        if (echo) {
            const trees = this.context.createConvolver();
            trees.buffer = this.echo;
            trees.connect(fader);
            input.connect(this.gain(echo, trees));
        }
        return { input, fader };
    }

    /** Fade a space out and let go of it. */
    private close({ fader }: Space, seconds: number): void {
        const { currentTime } = this.context;
        const level = fader.gain.value;
        fader.gain.cancelScheduledValues(currentTime);
        fader.gain.setValueAtTime(level, currentTime);
        fader.gain.linearRampToValueAtTime(0, currentTime + seconds);
        setTimeout(() => fader.disconnect(), seconds * 1000 + 200);
    }

    private createNoise(seconds: number, loop: boolean, fill: (data: Float32Array, sampleRate: number) => void): AudioBuffer {
        const { sampleRate } = this.context;
        const length = Math.floor(seconds * sampleRate);
        const overlap = loop ? sampleRate : 0;
        const buffer = this.context.createBuffer(2, length, sampleRate);
        for (let channel = 0; channel < 2; channel++) {
            const data = new Float32Array(length + overlap);
            fill(data, sampleRate);
            // blend the end into the start, so that the seam of a loop is not heard
            for (let i = 0; i < overlap; i++) {
                const share = i / overlap;
                data[i] = data[i] * Math.sqrt(share) + data[length + i] * Math.sqrt(1 - share);
            }
            buffer.copyToChannel(data.subarray(0, length), channel);
        }
        return buffer;
    }
}

/** Pink noise, softer the higher it is, like moving air. The numbers are Paul Kellet's filter. */
function fillPink(data: Float32Array): void {
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < data.length; i++) {
        const white = random() * 2 - 1;
        a = 0.99765 * a + white * 0.099046;
        b = 0.963 * b + white * 0.2965164;
        c = 0.57 * c + white * 1.0526913;
        data[i] = (a + b + c + white * 0.1848) * 0.12;
    }
}

/** Thousands of tiny ticks and brushes: leafs that touch each other. */
function fillLeafs(data: Float32Array, sampleRate: number): void {
    const count = data.length / sampleRate * 240;
    for (let n = 0; n < count; n++) {
        const start = Math.floor(random() * data.length);
        const length = sampleRate * (0.004 + 0.035 * random() ** 2);
        const loud = 0.08 + 0.24 * random() ** 4;
        const brightness = MathUtils.random(0.15, 0.75);
        let value = 0;
        for (let i = 0; i < length * 3 && start + i < data.length; i++) {
            value += brightness * (random() * 2 - 1 - value);
            data[start + i] += value * loud * Math.exp(-i / length) * Math.min(1, i / 40);
        }
    }
}

/** The echo of a wood: soft, and duller the longer it lasts. */
function fillEcho(data: Float32Array, sampleRate: number): void {
    let value = 0;
    for (let i = 0; i < data.length; i++) {
        const t = i / sampleRate;
        value += (0.5 * Math.exp(-t * 2.2) + 0.03) * (random() * 2 - 1 - value);
        data[i] = value * Math.exp(-t * 2.6) * Math.min(1, t / 0.02);
    }
}
