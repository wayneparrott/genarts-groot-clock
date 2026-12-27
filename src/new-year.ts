import { BufferAttribute, BufferGeometry, Color, Group, Mesh, PlaneGeometry, Points, ShaderMaterial } from "./three-component";
import { BackdropKind, Fireworks } from "./fireworks";
import { CreateLeaf, GoldLettering, IN_FRONT, VineText, disposeOf } from "./new-year-lettering";
import { MathUtils, prefersCalm } from "./util";
import { gsap } from "gsap";

const LIGHTS_SECS = 60;                   // before midnight, a light for each
const COUNT_FROM = 10;
const NUMERAL_HEIGHT = 9.6;
const YEAR_HEIGHT = 2.7;
const YEAR_Y = -2.3;
const GREETING_HEIGHT = 1.44;
const GREETING_Y = -5.9;                  // between the 7 and the 5
const RING_EDGE = 8;                      // where the ring is at that height, to each side
const PARTY_SECS = 30;                    // before midnight, when the brothers come out
export const PARTY_UNTIL = Fireworks.SECS + 4; // after it, when they leave
const GREETING_SECS = 90;                 // until the clock is its usual self again
const PREPARE_SECS = 5 * 60;              // before midnight. Making the vines takes a moment
const BRIGHT_VINES = 1.35;                // on a dark background of the page
const CLEAR_SECS = GREETING_SECS + 10;    // after midnight

const { random } = MathUtils;

/** Whether the new year is so near, or so new, that a NewYear is needed. */
export function isNewYearNear(toMidnight: number): boolean {
    return toMidnight < PREPARE_SECS && toMidnight > -CLEAR_SECS;
}

/**
 * New Year's Eve on the clock: a light on the ring for each second of the last minute, big golden
 * numbers for the last ten, then fireworks far away and a greeting in vines.
 *
 * Everything goes by the time until midnight, so it also starts right in the middle. Call update()
 * before each frame, and dispose() at the end.
 */
export class NewYear extends Group {

    readonly fireworks: Fireworks;

    onMidnight?: () => void;
    onCount?: (count: number) => void;
    /** Called when the brothers should come out, and again if the time has changed. */
    onParty?: (toMidnight: number) => void;
    /** Called if the time has changed to one without a party. */
    onPartyOver?: () => void;

    /** Whether the brothers are about to come out, or are out. */
    isNear = false;
    /** Whether the greeting shows. */
    isGreeting = false;

    private numerals = new Map<number, GoldLettering>();
    private year: VineText;
    private greeting: VineText;
    private lights: ShaderMaterial;
    private shade: ShaderMaterial;
    private shown = 0;                    // the number that shows
    private previous = -Infinity;
    private isParty = false;
    private starts = new Array<gsap.core.Tween>();

    /** @param viewWidth - how far the start view reaches to each side */
    constructor(year: number, viewWidth: () => number, createLeaf: CreateLeaf) {
        super();
        for (let count = 1; count <= COUNT_FROM; count++) {
            const numeral = GoldLettering.number(String(count), NUMERAL_HEIGHT, 0, 30, 0.03, 0.32);
            this.numerals.set(count, numeral);
            this.add(numeral);
        }
        this.year = VineText.year(String(year), YEAR_Y, YEAR_HEIGHT, createLeaf);
        this.greeting = VineText.greeting(GREETING_Y, GREETING_HEIGHT, RING_EDGE, createLeaf);
        this.add(this.year, this.greeting);
        this.addShade();
        this.addLights();
        this.fireworks = new Fireworks(viewWidth);
        this.add(this.fireworks);
    }

    /**
     * @param toMidnight - seconds until the new year, below 0 once it has begun
     * @param seconds - since the last frame
     */
    update(toMidnight: number, seconds: number): void {
        const since = -toMidnight;
        this.fireworks.update(since, seconds);

        const count = toMidnight > 0 && toMidnight <= COUNT_FROM ? Math.ceil(toMidnight) : 0;
        if (count != this.shown) {
            const grows = !prefersCalm.matches;
            this.numerals.get(this.shown)?.leave(count ? 0.22 : 0.6, !grows ? 1 : count ? 1.12 : 1.7);
            this.numerals.get(count)?.grow();
            this.shown = count;
            if (count) this.onCount?.(count);
        }

        this.isNear = toMidnight < 60 && since < PARTY_UNTIL;
        const isParty = toMidnight < PARTY_SECS && since < Fireworks.SECS;
        const hasJumped = Math.abs(since - this.previous) > 3;
        this.previous = since;
        if (isParty && (!this.isParty || hasJumped)) this.onParty?.(toMidnight);
        else if (this.isParty && !isParty && hasJumped) this.onPartyOver?.();
        this.isParty = isParty;

        const isGreeting = since >= 0 && since < GREETING_SECS;
        if (isGreeting != this.isGreeting) {
            this.isGreeting = isGreeting;
            for (const start of this.starts) start.kill();
            if (isGreeting) {
                this.starts = [
                    gsap.delayedCall(0.5, () => this.year.grow()),
                    gsap.delayedCall(1.6, () => this.greeting.grow())
                ];
                if (since < 2) this.onMidnight?.();
            } else for (const text of [this.year, this.greeting]) text.leave(toMidnight > 0 ? 0.3 : 4);
        }

        const ease = Math.min(1, seconds * 5);
        const shade = this.shade.uniforms;
        shade.strength.value += ((count ? 0.72 : 0) - shade.strength.value) * ease;
        const lights = this.lights.uniforms;
        lights.time.value += seconds;
        lights.lit.value = toMidnight > 0 ? Math.max(0, LIGHTS_SECS - toMidnight) : 60;
        const shine = toMidnight > LIGHTS_SECS || since > GREETING_SECS ? 0 : isGreeting ? 1.25 : 1;
        lights.strength.value += (shine - lights.strength.value) * ease;
    }

    /** Fit it to what is behind the clock. Call at any time. */
    setBackdrop(backdrop: BackdropKind): void {
        this.fireworks.setBackdrop(backdrop);
        for (const text of [this.year, this.greeting]) text.setBrightness(backdrop == 'dark' ? BRIGHT_VINES : 1);
    }

    /** Have the brothers called again, as when their forest has only just appeared. */
    callParty(): void {
        this.isParty = false;
    }

    dispose(): void {
        for (const start of this.starts) start.kill();
        for (const text of [this.year, this.greeting, ...this.numerals.values()]) text.dispose();
        this.fireworks.dispose();
        disposeOf(this);
    }

    /** Dims the dial behind the big numbers. */
    private addShade(): void {
        this.shade = new ShaderMaterial({
            uniforms: { strength: { value: 0 } },
            vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `uniform float strength; varying vec2 at;
                void main() { gl_FragColor = vec4(0.03, 0.07, 0.17, strength * (1.0 - smoothstep(8.2, 10.0, length(at)))); }`,
            transparent: true, depthTest: false, depthWrite: false
        });
        const mesh = new Mesh(new PlaneGeometry(20, 20), this.shade);
        mesh.renderOrder = IN_FRONT;
        this.add(mesh);
    }

    /** A light on the ring for each second of the last minute. */
    private addLights(): void {
        const isCalm = prefersCalm.matches;
        const geometry = new BufferGeometry();
        const places = new Float32Array(180);
        const turns = new Float32Array(60);
        for (let i = 0; i < 60; i++) {
            const angle = Math.PI / 2 - (i + 1) * Math.PI / 30;
            const radius = 10.35 + random(-0.25, 0.25);
            places.set([radius * Math.cos(angle), radius * Math.sin(angle), 0], i * 3);
            turns[i] = i;
        }
        geometry.setAttribute('position', new BufferAttribute(places, 3));
        geometry.setAttribute('turn', new BufferAttribute(turns, 1));
        this.lights = new ShaderMaterial({
            uniforms: { time: { value: 0 }, lit: { value: 0 }, strength: { value: 0 }, pixels: { value: 0 } },
            defines: isCalm ? { TWINKLE: '0.0', POP: '0.0' } : { TWINKLE: '0.18', POP: '1.2' },
            vertexShader: `attribute float turn; uniform float time, lit, strength, pixels; varying float shine;
                void main() {
                    float age = lit - turn - 1.0;
                    float pop = age < 0.0 ? 0.0 : 1.0 + POP * exp(-age * 3.0);
                    shine = strength * min(1.0, pop) * (0.82 + TWINKLE * sin(time * (1.5 + fract(turn * 0.37)) + turn * 2.4));
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = 2.1 * (0.6 + 0.4 * pop) * pixels / gl_Position.w;
                }`,
            fragmentShader: `varying float shine;
                void main() {
                    float reach = 2.0 * distance(gl_PointCoord, vec2(0.5));
                    float halo = pow(max(0.0, 1.0 - reach), 2.4) * 0.7;
                    float heart = 1.0 - smoothstep(0.1, 0.26, reach);
                    gl_FragColor = vec4(mix(vec3(1.0, 0.6, 0.12), vec3(1.0, 0.93, 0.62), heart), min(1.0, halo * 1.2 + heart) * min(1.0, shine));
                }`,
            transparent: true, depthTest: false, depthWrite: false
        });
        const points = new Points(geometry, this.lights);
        points.renderOrder = IN_FRONT + 3;
        points.frustumCulled = false;
        points.onBeforeRender = (renderer, _, camera) => {
            this.lights.uniforms.pixels.value = renderer.domElement.height * camera.projectionMatrix.elements[5] / 2;
        };
        this.add(points);
    }
}
