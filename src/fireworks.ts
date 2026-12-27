import {
    AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial
} from "./three-component";
import { MathUtils, prefersCalm } from "./util";

const SHOW_SECS = 38;
const FINALE_SECS = 7;                    // the last part of the show
const CALM_WAIT_SECS = [3.5, 5];          // from one to the next, for those who prefer less motion
const FLIGHT_SECS = 1.1;                  // of a rocket, before it bursts
const FAR_SIZE = 0.55;                    // they are far away, behind the woods
const SPARKS = 80;
const TRAIL = 12;                         // dots behind each spark
const MAX_WIDTH = 52;
const COLORS = ['#ffae2e', '#ff3b30', '#3fdc4e', '#2f9dff', '#b04bff', '#ff4f9a', '#ffd27a'];

const { random } = MathUtils;

/** x goes from -1 to 1 across the view, and size from 0 to 1. A willow has long golden trails. */
export type Firework = { x: number, size: number, willow: boolean };

type Burst = Firework & { at: number, color: Color };

/** What is behind the clock: a 'scene' that is drawn too, or a 'dark' or 'light' background of the page. */
export type BackdropKind = 'scene' | 'dark' | 'light';

/** Fireworks in the distance, which start at midnight. They are drawn behind the clock and the woods. */
export class Fireworks extends Points<BufferGeometry, ShaderMaterial> {

    static readonly SECS = SHOW_SECS;

    /** What they add to the light of the woods. It follows slowly, so that many bursts together swell and never flash. */
    readonly glow = new Color(0, 0, 0);

    onBurst?: (firework: Firework) => void;
    onLaunch?: (firework: Firework, seconds: number) => void;

    private bursts = new Array<Burst>();
    private previous = -Infinity;

    /** @param viewWidth - how far the start view reaches to each side */
    constructor(private viewWidth: () => number) {
        super();
        this.create();
    }

    /** Fit them to what is behind them. On a light background they are drawn like paint, as light would not show. */
    setBackdrop(backdrop: BackdropKind): void {
        const { uniforms } = this.material;
        uniforms.paint.value = backdrop == 'light' ? 1 : 0;
        uniforms.solid.value = backdrop == 'scene' ? 0 : 1;
    }

    /**
     * @param since - seconds since midnight, below 0 before it
     * @param seconds - since the last frame
     */
    update(since: number, seconds: number): void {
        const { uniforms } = this.material;
        this.visible = since > -FLIGHT_SECS - 1 && since < SHOW_SECS + 6;
        uniforms.time.value = since;
        uniforms.width.value = Math.min(MAX_WIDTH, this.viewWidth() * 0.86);

        const isSteady = since - this.previous < 1; // not after a jump in time
        const hasCome = (time: number) => isSteady && time > this.previous && time <= since;
        const target = new Color(0, 0, 0);
        for (const burst of this.bursts) {
            const { at, color } = burst;
            if (hasCome(at - FLIGHT_SECS)) this.onLaunch?.(burst, FLIGHT_SECS);
            if (hasCome(at)) this.onBurst?.(burst);
            const age = since - at;
            if (age > 0 && age < 3) target.add(color.clone().multiplyScalar(0.12 * Math.exp(-age / 0.9)));
        }
        this.previous = since;
        target.multiplyScalar(0.5 / Math.max(target.r, target.g, target.b, 0.5));
        this.glow.lerp(target, Math.min(1, seconds * (prefersCalm.matches ? 1 : 3)));
    }

    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }

    /** Every spark is placed by the shader from the time alone. */
    private create(): void {
        const plan: { at: number, x: number, y: number, size: number, willow: boolean, colors: Color[] }[] = [];
        const add = (at: number, x: number, y: number, size: number, willow: boolean) => {
            const color = new Color(willow ? COLORS[0] : COLORS[plan.length % COLORS.length]);
            const other = !willow && Math.random() < 0.4 ? new Color(COLORS[(plan.length + 3) % COLORS.length]) : color;
            plan.push({ at, x, y, size, willow, colors: [color, other] });
        };
        const isCalm = prefersCalm.matches;
        // the first ones burst right at midnight
        const first = [[0, -0.5, 23], [0.35, 0.42, 27], [0.9, -0.85, 17], [1.3, 0.85, 19], [1.7, -0.08, 31]];
        for (const [at, x, y] of isCalm ? first.slice(0, 1) : first) add(at, x, y, random(13, 16), at == 0);
        let side = 1;
        const [shortest, longest] = isCalm ? CALM_WAIT_SECS : [0.6, 1.2];
        for (let at = isCalm ? 4 : 3; at < SHOW_SECS - FINALE_SECS - 1; at += random(shortest, longest)) {
            side = -side;
            add(at, side * random(0.12, 1), random(14, 32), random(9, 15), isCalm || Math.random() < 0.25);
        }
        const last = isCalm ? 2 : 11;
        for (let i = 0; i < last; i++) {
            add(SHOW_SECS - FINALE_SECS + i * (isCalm ? 3 : 0.42), (i * 0.618 % 1) * 1.9 - 0.95, random(17, 32), random(13, 17), isCalm || i % 2 == 0);
        }

        const count = plan.length * (SPARKS + 1) * TRAIL;
        const from = new Float32Array(count * 3), fling = new Float32Array(count * 3), look = new Float32Array(count * 4), tint = new Float32Array(count * 3);
        let i = 0;
        for (const { at, x, y, size, willow, colors } of plan) {
            this.bursts.push({ at, color: colors[0], x, size: (size - 9) / 8, willow });
            for (let spark = 0; spark <= SPARKS; spark++) {
                const isRocket = spark == SPARKS;
                // evenly over a ball, as seen from the front
                const up = 1 - 2 * (spark + 0.5) / SPARKS;
                const turn = spark * 2.39996 + at;
                const inner = colors[0] !== colors[1] && spark % 3 == 0;
                const reach = size * random(0.88, 1.06) * (inner ? 0.5 : 1);
                const flat = Math.sqrt(1 - up * up);
                const color = isRocket ? new Color('#ffd9a0') : colors[inner ? 1 : 0];
                const seed = Math.random();
                for (let dot = 0; dot < TRAIL; dot++, i++) {
                    from.set([x, y, at], i * 3);
                    fling.set([flat * Math.cos(turn) * reach, up * reach, willow ? 1 : 0], i * 3);
                    look.set([dot / TRAIL, isRocket ? 1 : 0, seed, size], i * 4);
                    tint.set([color.r, color.g, color.b], i * 3);
                }
            }
        }
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(from, 3));
        geometry.setAttribute('fling', new BufferAttribute(fling, 3));
        geometry.setAttribute('look', new BufferAttribute(look, 4));
        geometry.setAttribute('tint', new BufferAttribute(tint, 3));
        const material = new ShaderMaterial({
            uniforms: { time: { value: -100 }, width: { value: 50 }, pixels: { value: 0 }, paint: { value: 0 }, solid: { value: 0 } },
            defines: { FAR: FAR_SIZE.toFixed(2), GLITTER: isCalm ? '0.0' : '1.0' },
            vertexShader: `
                attribute vec3 fling, tint; attribute vec4 look;
                uniform float time, width, pixels, paint, solid;
                varying vec3 color; varying float cover;
                void main() {
                    float back = look.x;
                    float seed = look.z;
                    float willow = fling.z;
                    float age = time - position.z;
                    vec2 at = vec2(position.x * width, position.y * FAR + 8.0);
                    float shine;
                    float size;
                    if (look.y > 0.5) {
                        // the rocket climbs from behind the woods, slower and slower
                        float climb = age + ${FLIGHT_SECS.toFixed(2)} - back * 0.28;
                        float share = clamp(climb / ${FLIGHT_SECS.toFixed(2)}, 0.0, 1.0);
                        at.y = mix(-14.0, at.y, 1.0 - (1.0 - share) * (1.0 - share));
                        at.x += (1.0 - share) * 3.0 * sin(seed * 6.283) + 0.12 * sin(climb * 30.0 + seed * 9.0);
                        shine = climb > 0.0 && age < 0.05 ? 0.8 * (1.0 - back) : 0.0;
                        size = 0.55;
                    } else {
                        float life = mix(2.1, 3.6, willow) * (0.8 + 0.35 * seed);
                        float then = age - back * mix(0.32, 0.8, willow) * smoothstep(0.0, 0.6, age);
                        float slow = mix(2.4, 1.9, willow);
                        at += FAR * fling.xy * (1.0 - exp(-slow * then));
                        at.y -= FAR * mix(0.75, 1.5, willow) * then * then;
                        float old = age / life;
                        shine = age > 0.0 && old < 1.0 ? (1.0 - back) * (1.0 - old * old) : 0.0;
                        shine *= mix(0.3, 1.0, smoothstep(0.0, 0.4, age)); // they start on top of each other
                        // they glitter as they go out
                        shine *= mix(1.0, 0.45 + 0.55 * sin(time * 23.0 + seed * 60.0), GLITTER * smoothstep(0.45, 0.8, old));
                        size = mix(1.0, 0.55, back) * (1.0 - 0.35 * old);
                    }
                    shine *= look.y > 0.5 ? 1.0 : 0.62;
                    float white = 0.7 * exp(-max(0.0, age) * 5.0) + 0.25 * (1.0 - smoothstep(0.0, 0.1, back));
                    color = mix(mix(tint, vec3(1.0, 0.97, 0.9), white), tint * 0.8, paint) * shine;
                    cover = solid * mix(max(color.r, max(color.g, color.b)), shine, paint);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 0.0, 1.0);
                    gl_PointSize = max(1.2, 0.6 * size * pixels / gl_Position.w);
                    if (shine <= 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
                }`,
            fragmentShader: `varying vec3 color; varying float cover;
                void main() {
                    float reach = 2.0 * distance(gl_PointCoord, vec2(0.5));
                    float halo = pow(max(0.0, 1.0 - reach), 2.0) * 0.5 + 1.0 - smoothstep(0.15, 0.5, reach);
                    gl_FragColor = vec4(color * halo, min(1.0, cover * halo));
                }`,
            depthTest: false, depthWrite: false,
            // counts as opaque, so it is drawn before the clock
            blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor
        });
        this.geometry = geometry;
        this.material = material;
        this.frustumCulled = false;
        this.onBeforeRender = (renderer, _, camera) => {
            material.uniforms.pixels.value = renderer.domElement.height * camera.projectionMatrix.elements[5] / 2;
        };
    }
}
