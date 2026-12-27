import {
    Camera, Color, DoubleSide, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh,
    Matrix4, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, Sprite, Texture, Vector2, Vector3
} from "./three-component";
import { leafStage } from "./leaf-seasons";
import { colorAt } from "./gradients";
import { leafColor, Theme } from "./themes";
import { Breeze } from "./breeze";
import { MathUtils } from "./util";
import { gsap } from "gsap";


// when leafs fall
const FALL_INTERVAL_SECS = 4.1;           // average wait between falls. With the flurries, about 1200 leafs an hour
const FLURRY_CHANCE = 0.04;               // how often a fall is a small flurry instead of one leaf
const FLURRY_LEAFS = [6, 14];
const FLURRY_SECS = 2;
const REGROW_DELAY_SECS = [30, 420];      // from a leaf letting go until a new one buds in its place

// the seasons
const MIN_FULLNESS = 0.2;                 // leafs fall at least at this share of the full rate, however bare the clock is
const JUMP_MONTHS = 0.2;                  // a larger step, as when the town or the theme changes, shows right away
const JUMP_SECS = [0.5, 4];
const KEEPS_COLOR = 0.55;                 // how much of its gold or red a leaf keeps on the pile

// how leafs fall
const FALL_SPEED = [2.5, 4.5];            // units per second
const SWAY = [0.4, 1.3];                  // how far a leaf flutters to each side
const SETTLE_SECS = 0.5;                  // from touching the pile to lying still

// the pile
const PILE_HALF_WIDTH = 10;               // the pile thins out to nothing this far from its middle
const PILE_HALF_DEPTH = 2;
const STRAY_CHANCE = 0.06;                // leafs that land anywhere on the ground, not on the pile
const LEAF_THICKNESS = 0.22;              // how much a leaf raises a 1 x 1 cell of the pile
const MAX_STEP = 0.8;                     // a leaf slides down to the next cell if it is this much lower
const LIT_HEIGHT = [-14, -9];             // a leaf below the first is lit by the scene, one above the second is not
const AUTUMN_SECS = [20, 400];            // when a landed leaf starts to turn brown, and when it is done

// gusts. A tall pile sets off a windy spell: several small gusts that wear it down bit by bit
const GUST_HEIGHT = [4.4, 5.4];           // the pile height that sets off a spell, picked anew each time
const GUSTS = [5, 8];                     // gusts in a spell
const GUST_WAIT_SECS = [8, 25];           // from one gust to the next
const MIN_GUST_WAIT_SECS = 3.5;           // at a faster pace too, so that gusts stay apart
const GUST_SHARE = [0.06, 0.12];          // the share of the leafs at the middle a gust takes. The sides lose more
const GUST_SECS = 3;
const GUST_FRONT_SPEED = 10;              // how fast a gust crosses the pile
const BLOW_SPEED = [3, 7];                // how fast the leafs it takes skim away
const BLOW_SECS = [3.5, 6];               // how long a blown leaf stays in view
const FALLING_PUSH = 1.8;                 // how fast a gust pushes falling leafs aside at its strongest
const WAVE_LEAN = 0.8;                    // how far leafs on the clock turn with the wind, in radians
const WAVE_FLUTTER = 0.35;                // and how far they flutter back and forth
const STEM = 0.4;                         // from the middle of a leaf to its stem, for a leaf of size 1
const HOP = [0.15, 0.9];                  // how high blown leafs hop above the pile and ground
const MAX_SPELL_PACE = 10;                // a faster pace slows to this in a spell, or new leafs would hide its effect

// the wind of the town, see Breeze. These are for a storm, and it takes less of each in a lighter wind
const WINDY_FALLS = 2;                    // how many more leafs fall, in times the usual
const CARRIED_CHANCE = 0.55;              // that a leaf is blown away instead of landing below the clock
const CARRY_SPEED = [9, 15];
const CARRY_SECS = [7, 10];
const SKIM_SECS = 2.5;                    // from one leaf the wind takes off the pile to the next
const SKIM_HEIGHT = 1;                    // it leaves a pile that is lower than this alone
const DRIFT = 2.5;                        // how far falling leafs swerve before they land

// leafs thrown up by the aardvark
const GRAVITY = 17;
const KICKED_FALL_SPEED = 5;              // they flutter down no faster than this

// petals of the flowers on the clock. They lie on the pile and move along with it, but are too thin to raise it
const PETAL_FALL_SPEED = [1.6, 2.8];
const PETAL_STRAY_CHANCE = 0.4;
const PETAL_SECS = 20 * 60;               // how long they lie there
const PETAL_SHRINK_SECS = 20;             // at the end of that
const PETAL_CLEAR_SECS = 15;              // in which they all go when the flowers are out of season
const MAX_PETALS = 350;                   // the oldest make way for more

const MAX_LEAFS = 2400;                   // falling, lying and blowing leafs and petals together
const MAX_CATCH_UP_SECS = 2 * 60 * 60;
const NEVER = 1e9;

const AUTUMN_COLORS = [0x8b5a2b, 0xa0522d, 0x7a4420, 0xb8742a, 0xc58b2c, 0x94402a, 0x6b4a2b]
    .map(hex => new Color(hex));

const COLUMNS = Math.ceil(PILE_HALF_WIDTH * 1.5) * 2;
const ROWS = PILE_HALF_DEPTH * 2;

/** Half the width of the ground that leafs land on, a little past the pile. */
export const GROUND_HALF_WIDTH = COLUMNS / 2;

/** Half the depth of the ground. */
export const GROUND_HALF_DEPTH = PILE_HALF_DEPTH;

const VERTEX_SHADER = `
    attribute vec3 leafColor;
    attribute vec3 autumnColor;
    attribute float opacity;
    attribute float landedAt;
    attribute float petal;
    uniform float now;
    uniform vec3 tint;
    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAutumn;
    varying float vOpacity;
    varying float vPetal;

    void main() {
        vUv = uv;
        vPetal = petal;
        vOpacity = opacity;
        float lying = now - landedAt;
        vAutumn = smoothstep(${AUTUMN_SECS[0].toFixed(1)}, ${AUTUMN_SECS[1].toFixed(1)}, lying);
        // a lying leaf is shaded by how it tilts, so the leafs of the pile stand apart
        float up = abs(normalize(mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)).y);
        float shade = mix(1.0, 0.45 + 0.6 * up, smoothstep(0.0, 1.0, lying));
        // a petal has its colors in its image, and only dries a little
        vColor = (petal < 0.0 ? mix(leafColor, autumnColor, vAutumn) : mix(vec3(1.0), vec3(0.88, 0.76, 0.62), vAutumn)) * shade;
        vec4 place = instanceMatrix * vec4(position, 1.0);
        // the leafs on the clock keep their colors in any light, so a falling leaf takes on the light on its way
        vColor *= mix(tint, vec3(1.0), smoothstep(${LIT_HEIGHT[0].toFixed(1)}, ${LIT_HEIGHT[1].toFixed(1)}, place.y));
        gl_Position = projectionMatrix * modelViewMatrix * place;
    }`;

const FRAGMENT_SHADER = `
    uniform sampler2D map;
    uniform sampler2D petals;
    uniform float petalKinds;
    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAutumn;
    varying float vOpacity;
    varying float vPetal;

    void main() {
        bool isPetal = vPetal > -0.5;
        vec4 texel = isPetal ? texture2D(petals, vec2((floor(vPetal + 0.5) + vUv.x) / petalKinds, vUv.y)) : texture2D(map, vUv);
        float alpha = texel.a * vOpacity;
        if (texel.a < 0.4 || alpha < 0.02) discard;
        // the leaf image is green, so an autumn color replaces it instead of tinting it
        gl_FragColor = vec4(mix(texel.rgb, vec3(1.0), isPetal ? 0.0 : vAutumn) * vColor, alpha);
    }`;

/** A leaf that has let go of its vine. */
type FallenLeaf = {
    slot: number,           // index in the instanced mesh
    state: 'falling' | 'settling' | 'lying' | 'blowing' | 'kicked' | 'carried',
    age: number,            // seconds in this state. Negative while a gust has not reached the leaf yet
    position: Vector3,
    rotation: Quaternion,
    scale: number,
    width: number,          // as a share of its length
    isPetal: boolean,
    opacity: number,

    // where the leaf's current move starts and ends
    from: Vector3,
    fromRotation: Quaternion,
    fromOpacity: number,
    to: Vector3,
    toRotation: Quaternion,

    velocity: Vector3,      // of a kicked leaf
    speed: number,
    hop: number,
    duration: number,
    sway: number,
    swayRate: number,
    phase: number,
    spin: number,
    cell: number
};

/** A leaf on a vine, and how to put it back after it falls. */
type VineLeaf = { waving: WavingLeaf, x: number, y: number, scale: number, opacity: number, seed: number };

/** A leaf on the clock that waves in the wind. */
type WavingLeaf = {
    sprite: Sprite,
    turn: number,           // how far the wind has turned the leaf from its own rotation
    shift: Vector2,         // and moved its middle, as the leaf swings from its stem
    rate: number,
    phase: number
};

/** The images of all petals side by side, so that they are drawn along with the leafs. */
export type PetalImages = { texture: Texture, count: number };

/** A petal on the ground. The time is that of LeafFall.now. */
type LyingPetal = { leaf: FallenLeaf, goneAt: number, length: number };

const randomIn = ([min, max]: number[]) => MathUtils.random(min, max);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);


/**
 * Sheds leafs from the vines, piles them up on the ground and grows new ones.
 *
 * @remarks
 * A leaf on a vine is a Sprite. When it lets go, the sprite is hidden and an instance in one
 * InstancedMesh takes its place, so a deep pile costs a single draw call.
 *
 * The ground is a grid of 1 x 1 cells, each a stack of leafs. Leafs land most often under the
 * middle of the clock and slide off steep spots, which builds a triangular pile. When the pile
 * gets tall a run of small gusts skims leafs off its surface, until about half are left.
 */
export class LeafFall {

    /** Add this to the scene. */
    readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;

    /** Called when a gust starts to blow. */
    onGust?: () => void;

    /** Called when leafs are thrown off the pile, with how many. */
    onKick?: (count: number) => void;

    private vineLeafs = new Array<VineLeaf>();
    private resting = new Array<VineLeaf>(); // off the vines until spring
    private month?: number;                 // see leafMonth()
    private fullness = 1;                   // how leafy the clock is at this time of year, from 0 to 1
    private wavingLeafs = new Array<WavingLeaf>();
    private moving = new Set<FallenLeaf>();
    private stacks: FallenLeaf[][] = Array.from({ length: COLUMNS * ROWS }, () => []);
    private freeSlots = Array.from({ length: MAX_LEAFS }, (_, i) => MAX_LEAFS - 1 - i);

    private leafColor = new InstancedBufferAttribute(new Float32Array(MAX_LEAFS * 3), 3);
    private autumnColor = new InstancedBufferAttribute(new Float32Array(MAX_LEAFS * 3), 3);
    private petal = new InstancedBufferAttribute(new Float32Array(MAX_LEAFS).fill(-1), 1); // which image, or -1 for a leaf
    private opacity = new InstancedBufferAttribute(new Float32Array(MAX_LEAFS), 1);
    private landedAt = new InstancedBufferAttribute(new Float32Array(MAX_LEAFS), 1);

    private petals = new Array<LyingPetal>(); // those that have landed, the oldest first
    private theme?: Theme;
    private running = false;
    private now = 0;
    private untilNextFall = 0;
    private flurry = new Array<number>();   // seconds until each leaf of a flurry falls
    private gustHeight = randomIn(GUST_HEIGHT);
    private gustsLeft = 0;                  // in the current windy spell
    private untilNextGust = 0;
    private gustAges = new Array<number>(); // seconds since each gust that still blows began
    private gustDirection = 1;
    private breeze?: Breeze;                // the wind of the town, if it blows
    private waving = false;
    private untilNextSkim = SKIM_SECS;

    /**
     * @param map - the leaf image
     * @param groundY - height of the ground
     * @param sourceRadius - outer radius of the ring the leafs fall from
     * @param camera - a falling leaf starts out facing it, as the sprite it replaces does
     * @param tint - the light of the scene, which falls on the pile
     * @param pace - 1 for the real pace. Higher sheds, regrows and browns leafs that much faster
     */
    constructor(map: Texture, private groundY: number, private sourceRadius: number,
        private camera: Camera, tint: { value: Color }, private pace = 1) {

        const geometry = new PlaneGeometry(1, 1);
        for (const attribute of [this.leafColor, this.autumnColor, this.opacity, this.landedAt, this.petal]) {
            attribute.setUsage(DynamicDrawUsage);
        }
        geometry.setAttribute('leafColor', this.leafColor);
        geometry.setAttribute('autumnColor', this.autumnColor);
        geometry.setAttribute('opacity', this.opacity);
        geometry.setAttribute('landedAt', this.landedAt);
        geometry.setAttribute('petal', this.petal);

        const material = new ShaderMaterial({
            uniforms: { map: { value: map }, now: { value: 0 }, tint, petals: { value: map }, petalKinds: { value: 1 } },
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            transparent: true,
            side: DoubleSide
        });

        this.mesh = new InstancedMesh(geometry, material, MAX_LEAFS);
        this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        // Draw before the leafs on the vines. They hide what is drawn after and behind them,
        // even through their transparent corners.
        this.mesh.renderOrder = -1;
        for (let slot = 0; slot < MAX_LEAFS; slot++) {
            this.mesh.setMatrixAt(slot, new Matrix4().makeScale(0, 0, 0));
        }
    }

    /**
     * Let a leaf on a vine fall and grow back. Call once its look is final, before it is animated.
     *
     * @param seed - sets when it buds and falls, see leaf-seasons.ts
     */
    addVineLeaf(sprite: Sprite, opacity: number, seed: number): void {
        this.vineLeafs.push({
            waving: this.addWavingLeaf(sprite), opacity, seed, x: sprite.position.x, y: sprite.position.y, scale: sprite.scale.x
        });
    }

    /** Let a leaf on the clock wave in the wind. Leafs from addVineLeaf() already do. */
    addWavingLeaf(sprite: Sprite): WavingLeaf {
        const leaf = {
            sprite, turn: 0, shift: new Vector2(), rate: MathUtils.random(5, 9), phase: MathUtils.random(0, 2 * Math.PI)
        };
        this.wavingLeafs.push(leaf);
        return leaf;
    }

    /**
     * Have as many leafs on the vines as fit the season. They change slowly while the clock runs, but
     * right away after a large step in time.
     *
     * @param month - see leafMonth(). Without it the clock is in full leaf
     */
    setSeason(month?: number): void {
        const apart = Math.abs((month ?? 6) - (this.month ?? 6));
        const jumps = Math.min(apart, 12 - apart) > JUMP_MONTHS;
        this.month = month;

        const leafs = [...this.vineLeafs, ...this.resting];
        if (leafs.length) this.fullness = leafs.reduce((sum, leaf) => sum + this.sizeOf(leaf), 0) / leafs.length;

        const waiting = this.resting;
        this.resting = [];
        for (const leaf of waiting) {
            if (!this.sizeOf(leaf)) this.resting.push(leaf);
            else if (this.running) this.regrow(leaf, jumps ? randomIn(JUMP_SECS) : undefined);
            else {
                // the clock still grows, and will fade it in
                leaf.waving.sprite.visible = true;
                this.vineLeafs.push(leaf);
            }
        }
        this.vineLeafs = this.vineLeafs.filter(leaf => {
            const { sprite } = leaf.waving;
            const size = this.sizeOf(leaf);
            if (size) {
                const scale = leaf.scale * size;
                if (this.running) gsap.to(sprite.scale, { duration: 2, x: scale, y: scale });
                else sprite.scale.set(scale, scale, 1);
                return true;
            }
            if (this.running && !jumps) return true; // it will fall before long
            this.resting.push(leaf);
            if (!this.running) sprite.visible = false;
            else gsap.to(sprite.material, {
                duration: randomIn(JUMP_SECS), opacity: 0, onComplete: () => { sprite.visible = false; }
            });
            return false;
        });
    }

    /** The size of a leaf in this season as a share of a full one, or 0 if it is off the vine. */
    private sizeOf(leaf: VineLeaf): number {
        return leafStage(this.month, leaf.seed).size;
    }

    /** Color the leafs that fell and the ones still to fall. Leafs on a vine are colored by the clock before this. */
    setTheme(theme?: Theme): void {
        this.theme = theme;
        for (let slot = 0; slot < MAX_LEAFS; slot++) {
            const like = this.randomVineLeaf();
            like.waving.sprite.material.color.toArray(this.leafColor.array, slot * 3);
            this.oldLeafColor(like).toArray(this.autumnColor.array, slot * 3);
        }
        this.leafColor.needsUpdate = this.autumnColor.needsUpdate = true;
    }

    /** Some are always there, also in winter. */
    private randomVineLeaf(): VineLeaf {
        return this.vineLeafs[Math.floor(Math.random() * this.vineLeafs.length)];
    }

    /** A random color for a leaf that has lain for a while. A gold or red one stays a little like it was on the vine. */
    private oldLeafColor(leaf?: VineLeaf): Color {
        const color = this.theme ?
            colorAt(this.theme.fallenLeafs, Math.random()) :
            AUTUMN_COLORS[Math.floor(Math.random() * AUTUMN_COLORS.length)].clone();
        if (leaf && !this.theme) {
            const { turned } = leafStage(this.month, leaf.seed);
            color.lerp(leafColor(leaf.waving.sprite.material.color), KEEPS_COLOR * turned);
        }
        return color.multiplyScalar(MathUtils.random(0.85, 1.25));
    }

    /** Call before the first petal falls. */
    setPetalImages({ texture, count }: PetalImages): void {
        const { uniforms } = this.mesh.material;
        uniforms.petals.value = texture;
        uniforms.petalKinds.value = count;
    }

    /** Start shedding leafs. */
    start(): void {
        this.running = true;
    }

    /**
     * Move the leafs. Call before each frame.
     *
     * @param seconds - since the last frame
     * @param breeze - the wind of the town. Unlike the gusts it blows for hours, so it leaves most of the pile
     */
    update(seconds: number, breeze?: Breeze): void {
        if (!this.running) return;
        this.breeze = breeze?.isStill() ? undefined : breeze;

        // The browser stops drawing a hidden page. Add the leafs that fell in the meantime.
        if (seconds > 2) {
            this.catchUp(Math.min(seconds * this.pace, MAX_CATCH_UP_SECS));
            seconds = 0;
        }

        if (this.gustsLeft > 0) {
            this.untilNextGust -= seconds;
            if (this.untilNextGust <= 0) this.gust();
        }

        const pace = this.gustsLeft > 0 ? Math.min(this.pace, MAX_SPELL_PACE) : this.pace;
        this.now += seconds * pace;
        this.mesh.material.uniforms.now.value = this.now;
        if (this.gustAges.length) {
            // a gust is over once it has blown past the far side
            const lastSecs = 2 * GROUND_HALF_WIDTH / GUST_FRONT_SPEED + GUST_SECS;
            this.gustAges = this.gustAges.map(age => age + seconds).filter(age => age < lastSecs);
        }
        const windy = this.gustAges.length > 0 || !!this.breeze;
        // once more after the wind has died down, so that they come to rest
        if (windy || this.waving) this.wave();
        this.waving = windy;

        const breezeNow = Math.abs(this.breeze?.at(0) ?? 0);
        this.untilNextFall -= seconds * pace * (1 + WINDY_FALLS * breezeNow);
        this.untilNextSkim -= seconds * pace * breezeNow ** 2;
        if (this.untilNextSkim <= 0) this.skim();
        while (this.untilNextFall <= 0) {
            this.shedLeaf();
            if (Math.random() < FLURRY_CHANCE) this.startFlurry();
            this.untilNextFall += this.nextInterval();
        }
        this.flurry = this.flurry.map(wait => wait - seconds).filter(wait => {
            if (wait <= 0) this.shedLeaf();
            return wait > 0;
        });

        for (const leaf of this.moving) {
            leaf.age += seconds;
            if (leaf.state == 'falling') this.fall(leaf, seconds);
            else if (leaf.state == 'settling') this.settle(leaf);
            else if (leaf.state == 'kicked') this.fly(leaf, seconds);
            else if (leaf.state == 'carried') this.carry(leaf, seconds);
            else this.blow(leaf, seconds);
        }
        this.wither();
        this.mesh.instanceMatrix.needsUpdate = true;
        this.opacity.needsUpdate = true;
    }

    /** Shed several leafs in a short time. */
    startFlurry(): void {
        const count = Math.round(randomIn(FLURRY_LEAFS)) - 1;
        for (let i = 0; i < count; i++) this.flurry.push(MathUtils.random(0, FLURRY_SECS));
    }

    /** How hard the gusts and the wind of the town blow at x, from -1 to 1. Above 0 it is to the right. */
    airAt(x: number): number {
        return clamp(this.gustAt(x) * this.gustDirection + (this.breeze?.at(x) ?? 0), -1, 1);
    }

    /** How hard a gust blows at x, from 0 to 1. It arrives at one side first. */
    private gustAt(x: number): number {
        let wind = 0;
        for (const age of this.gustAges) {
            const progress = (age - this.gustDelay(x)) / GUST_SECS;
            if (progress > 0 && progress < 1) wind += Math.sin(Math.PI * progress) ** 2;
        }
        return Math.min(1, wind);
    }

    /** Seconds until a new gust reaches x. */
    private gustDelay(x: number): number {
        return (GROUND_HALF_WIDTH + x * this.gustDirection) / GUST_FRONT_SPEED;
    }

    /** Turn the leafs on the clock with the wind. They return to rest as it dies down. */
    private wave(): void {
        const position = new Vector3();
        for (const leaf of this.wavingLeafs) {
            const air = this.airAt(leaf.sprite.getWorldPosition(position).x);
            const wind = Math.abs(air);
            const downwind = air > 0 ? 0 : Math.PI;
            const rotation = leaf.sprite.material.rotation - leaf.turn;
            this.turnLeaf(leaf, wind * (WAVE_LEAN * Math.sin(downwind - rotation) +
                WAVE_FLUTTER * Math.sin(performance.now() / 1000 * leaf.rate + leaf.phase)));
        }
    }

    /** Swing a leaf around its stem, by an angle from its own rotation. */
    private turnLeaf(leaf: WavingLeaf, turn: number): void {
        const { sprite, shift } = leaf;
        const rotation = sprite.material.rotation - leaf.turn;
        // a sprite's rotation is on screen, but its position turns with the hand it is on
        const angle = rotation - sprite.parent.rotation.z;
        const length = STEM * sprite.scale.x;
        sprite.position.x -= shift.x;
        sprite.position.y -= shift.y;
        shift.set(Math.cos(angle + turn) - Math.cos(angle), Math.sin(angle + turn) - Math.sin(angle))
            .multiplyScalar(length);
        sprite.position.x += shift.x;
        sprite.position.y += shift.y;
        sprite.material.rotation = rotation + turn;
        leaf.turn = turn;
    }

    // random waits with the average FALL_INTERVAL_SECS
    private nextInterval(): number {
        return -Math.log(1 - Math.random()) * FALL_INTERVAL_SECS / this.fallRate();
    }

    /** Fewer leafs fall when few are left, and buds hardly do. */
    private fallRate(): number {
        return Math.max(MIN_FULLNESS, this.fullness);
    }

    /** Shake some leafs loose from the vines within reach of a point. */
    shake(point: Vector3, reach: number, count: number): void {
        const position = new Vector3();
        for (let i = 0; i < count; i++) {
            const near = Array.from(this.vineLeafs.keys()).filter(index =>
                this.vineLeafs[index].waving.sprite.getWorldPosition(position).distanceTo(point) < reach);
            if (!near.length) return;
            this.shedLeaf(near[Math.floor(Math.random() * near.length)]);
        }
    }

    /** Let go of a leaf on the vines, a random one by default, and grow another in its place later. */
    private shedLeaf(index = Math.floor(Math.random() * this.vineLeafs.length)): void {
        if (!this.vineLeafs.length || !this.freeSlots.length) return;

        // the leaf leaves the list until its replacement has grown
        const vineLeaf = this.vineLeafs[index];
        this.vineLeafs[index] = this.vineLeafs[this.vineLeafs.length - 1];
        this.vineLeafs.pop();

        const sprite = vineLeaf.waving.sprite;
        const leaf = this.createLeaf(sprite.material.color, sprite.scale.x, vineLeaf);
        sprite.getWorldPosition(leaf.from);
        leaf.fromRotation.copy(this.camera.quaternion)
            .multiply(new Quaternion().setFromAxisAngle(Z_AXIS, sprite.material.rotation));
        leaf.fromOpacity = sprite.material.opacity;
        leaf.position.copy(leaf.from);
        leaf.rotation.copy(leaf.fromRotation);
        leaf.opacity = leaf.fromOpacity;
        leaf.to.copy(this.landingPoint(leaf.from.x));
        if (Math.random() < CARRIED_CHANCE * Math.abs(this.breeze?.at(leaf.from.x) ?? 0)) this.carryOff(leaf);
        this.moving.add(leaf);
        this.draw(leaf);

        this.regrow(vineLeaf);
    }

    /** Grow a leaf after some time, unless it is off the vine in this season. */
    private regrow(vineLeaf: VineLeaf, delay = randomIn(REGROW_DELAY_SECS) / this.pace): void {
        const { waving } = vineLeaf;
        const sprite = waving.sprite;
        sprite.material.opacity = 0;
        sprite.visible = false;
        gsap.killTweensOf([sprite.material, sprite.scale]);
        gsap.delayedCall(delay, () => {
            const scale = vineLeaf.scale * this.sizeOf(vineLeaf);
            if (!scale) {
                this.resting.push(vineLeaf);
                return;
            }
            sprite.visible = true;
            this.turnLeaf(waving, 0);
            sprite.position.x = vineLeaf.x + MathUtils.random(-0.3, 0.3);
            sprite.position.y = vineLeaf.y + MathUtils.random(-0.3, 0.3);
            sprite.material.rotation += MathUtils.random(-0.6, 0.6);
            sprite.scale.set(scale * 0.1, scale * 0.1, 1);
            const duration = MathUtils.random(3, 6);
            gsap.to(sprite.scale, { duration, x: scale, y: scale, ease: 'power1.out' });
            gsap.to(sprite.material, {
                duration,
                opacity: vineLeaf.opacity,
                onComplete: () => this.vineLeafs.push(vineLeaf)
            });
        });
    }

    /** @param from - the leaf on a vine that it was, if any */
    private createLeaf(color: Color, scale: number, from?: VineLeaf): FallenLeaf {
        const slot = this.freeSlots.pop();
        color.toArray(this.leafColor.array, slot * 3);
        this.oldLeafColor(from).toArray(this.autumnColor.array, slot * 3);
        this.landedAt.setX(slot, NEVER);
        this.petal.setX(slot, -1);
        this.petal.needsUpdate = true;
        this.leafColor.needsUpdate = this.autumnColor.needsUpdate = this.landedAt.needsUpdate = true;

        return {
            slot, scale, width: 1, isPetal: false, state: 'falling', age: 0, opacity: 1, fromOpacity: 1, cell: -1,
            position: new Vector3(), from: new Vector3(), to: new Vector3(),
            rotation: new Quaternion(), fromRotation: new Quaternion(), toRotation: new Quaternion(),
            velocity: new Vector3(), speed: randomIn(FALL_SPEED), hop: randomIn(HOP), duration: 0, sway: randomIn(SWAY), swayRate: MathUtils.random(1.6, 2.8),
            phase: MathUtils.random(0, 2 * Math.PI), spin: MathUtils.random(-1.5, 1.5)
        };
    }

    /**
     * Pick where a leaf comes down.
     *
     * Most of a ring is near its left and right edges, so leafs dropped straight down would
     * pile up there. Instead the spots across the ring map, in order, to spots spread in a
     * triangle: each leaf drifts towards the middle, the outer ones the most.
     */
    private landingPoint(x: number, strayChance = STRAY_CHANCE): Vector3 {
        const z = (Math.random() + Math.random() - 1) * GROUND_HALF_DEPTH;
        if (Math.random() < strayChance) {
            return new Vector3(MathUtils.random(-GROUND_HALF_WIDTH, GROUND_HALF_WIDTH), 0, z);
        }
        const share = 0.5 + Math.asin(clamp(x / this.sourceRadius, -1, 1)) / Math.PI;
        const landingX = share < 0.5 ?
            PILE_HALF_WIDTH * (Math.sqrt(2 * share) - 1) :
            PILE_HALF_WIDTH * (1 - Math.sqrt(2 * (1 - share)));
        return new Vector3(landingX + MathUtils.random(-1, 1), 0, z);
    }

    /**
     * Let a petal fall, and lie on the ground for a while.
     *
     * @param mesh - the petal so far. Its foot is at its origin. The caller takes it away
     * @param image - which of the petal images it has
     * @param share - how much of that image the petal fills
     */
    dropPetal(mesh: Object3D, image: number, share: number): void {
        const { x: width, y: length } = mesh.getWorldScale(new Vector3());
        const petal = this.createPetal(image, length / share, width / length);
        if (!petal) return;
        mesh.localToWorld(petal.from.set(0, 0.5, 0));
        mesh.getWorldQuaternion(petal.fromRotation);
        petal.position.copy(petal.from);
        petal.rotation.copy(petal.fromRotation);
        petal.to.copy(this.landingPoint(petal.from.x, PETAL_STRAY_CHANCE));
        if (Math.random() < CARRIED_CHANCE * Math.abs(this.breeze?.at(petal.from.x) ?? 0)) this.carryOff(petal);
        this.moving.add(petal);
        this.draw(petal);
    }

    /** Add a petal that fell while the page was hidden. @param secondsAgo - when it landed */
    addLyingPetal(image: number, length: number, width: number, secondsAgo: number): void {
        if (secondsAgo * this.pace >= PETAL_SECS) return;
        const petal = this.createPetal(image, length, width);
        if (!petal) return;
        petal.to.copy(this.landingPoint(this.sourceRadius * Math.cos(MathUtils.random(0, 2 * Math.PI)), PETAL_STRAY_CHANCE));
        this.place(petal);
        this.rest(petal);
        this.landedAt.setX(petal.slot, this.now - secondsAgo * this.pace);
        this.addToPetals(petal);
        this.draw(petal);
    }

    private createPetal(image: number, length: number, width: number): FallenLeaf | undefined {
        if (!this.freeSlots.length) return undefined;
        const petal = this.createLeaf(new Color(), length);
        this.petal.setX(petal.slot, image);
        petal.isPetal = true;
        petal.width = width;
        petal.speed = randomIn(PETAL_FALL_SPEED);
        return petal;
    }

    private addToPetals(leaf: FallenLeaf): void {
        this.petals.push({ leaf, goneAt: this.landedAt.getX(leaf.slot) + PETAL_SECS, length: leaf.scale });
    }

    /** Have the petals on the ground go soon, as the flowers are out of season. */
    clearPetals(): void {
        const latest = this.now + (PETAL_SHRINK_SECS + PETAL_CLEAR_SECS) * this.pace;
        for (const petal of this.petals) {
            if (petal.goneAt > latest) petal.goneAt = latest - MathUtils.random(0, PETAL_CLEAR_SECS) * this.pace;
        }
    }

    /** Shrink the petals that have lain for long, and take them away. */
    private wither(): void {
        const shrinkTime = PETAL_SHRINK_SECS * this.pace;
        for (let i = 0; i < this.petals.length - MAX_PETALS; i++) {
            this.petals[i].goneAt = Math.min(this.petals[i].goneAt, this.now + shrinkTime);
        }
        this.petals = this.petals.filter(({ leaf, goneAt, length }) => {
            if (!leaf.scale) return false; // blown away
            const left = (goneAt - this.now) / shrinkTime;
            if (left >= 1) return true;
            if (left > 0) {
                leaf.scale = length * left;
                this.draw(leaf);
                return true;
            }
            const stack = this.stacks[leaf.cell];
            const at = stack.indexOf(leaf);
            if (at >= 0) stack.splice(at, 1);
            this.remove(leaf);
            return false;
        });
    }

    private fall(leaf: FallenLeaf, seconds: number): void {
        const { position, from, to, age } = leaf;

        // a gust carries the leafs in the air along, but not so far that it flattens the pile
        const push = this.gustAt(position.x) * this.gustDirection * FALLING_PUSH * seconds;
        from.x += push;
        to.x = clamp(to.x + push, -GROUND_HALF_WIDTH + 0.1, GROUND_HALF_WIDTH - 0.1);

        const swing = leaf.swayRate * age + leaf.phase;
        const landingY = this.groundY + this.stackHeight(this.cellAt(to));
        // slowest at the ends of each swing, as a falling leaf is
        position.y -= leaf.speed * (0.6 + 0.8 * Math.cos(swing) ** 2) * Math.min(1, age / 0.8) * seconds;
        if (position.y <= landingY) {
            this.land(leaf);
            return;
        }

        const left = position.y - landingY;
        const progress = clamp((from.y - position.y) / (from.y - landingY), 0, 1);
        const sway = leaf.sway * Math.min(1, age / 1.5) * Math.min(1, left / 2);
        // the wind of the town only bends its way, or the pile would grow lopsided
        const drift = DRIFT * (this.breeze?.at(position.x) ?? 0) * Math.sin(Math.PI * progress);
        position.x = from.x + (to.x - from.x) * progress + drift + sway * Math.sin(swing);
        position.z = from.z + (to.z - from.z) * progress + 0.4 * sway * Math.cos(swing);

        leaf.toRotation.setFromEuler(new Euler(
            -0.7 + 0.8 * Math.sin(swing * 1.3), 0.6 * Math.sin(swing), leaf.phase + leaf.spin * age));
        leaf.rotation.slerpQuaternions(leaf.fromRotation, leaf.toRotation, smooth(Math.min(1, age / 1.5)));
        leaf.opacity = leaf.fromOpacity + (0.95 - leaf.fromOpacity) * Math.min(1, age);
        this.draw(leaf);
    }

    /** Let the wind of the town take a leaf along. */
    private carryOff(leaf: FallenLeaf): void {
        leaf.state = 'carried';
        leaf.speed = randomIn(CARRY_SPEED);
        leaf.duration = randomIn(CARRY_SECS);
        leaf.spin = MathUtils.random(2, 5);
    }

    /** Blow a leaf out of the view. It sinks slowly, and skips along the ground if it comes that far. */
    private carry(leaf: FallenLeaf, seconds: number): void {
        const { position, velocity, age } = leaf;
        if (age >= leaf.duration) {
            this.remove(leaf);
            return;
        }
        velocity.x += (leaf.speed * (this.breeze?.at(position.x) ?? 0) - velocity.x) * Math.min(1, seconds * 1.2);
        velocity.y = Math.min(1, age) * (-1.6 + 2.2 * Math.sin(leaf.swayRate * age + leaf.phase));
        position.addScaledVector(velocity, seconds);
        position.y = Math.max(position.y, this.surfaceY(position.x) + 0.2);
        const tumble = new Vector3(0.3 * leaf.sway, 0.5, -Math.sign(velocity.x)).normalize();
        leaf.rotation.premultiply(new Quaternion().setFromAxisAngle(tumble, leaf.spin * Math.min(1, age) * seconds));
        leaf.opacity = leaf.fromOpacity * smooth(Math.min(1, (leaf.duration - age) / 1.5));
        this.draw(leaf);
    }

    /** Have the wind of the town take a leaf off the top of the pile. */
    private skim(): void {
        this.untilNextSkim = SKIM_SECS * MathUtils.random(0.5, 1.5);
        if (this.pileHeight() < SKIM_HEIGHT) return;
        const leaf = this.stacks.reduce((a, b) => this.layers(b) > this.layers(a) ? b : a).pop();
        // one that has just landed may still be settling
        leaf.age = 0;
        leaf.fromOpacity = leaf.opacity;
        leaf.velocity.set(0, 0, 0);
        this.carryOff(leaf);
        this.moving.add(leaf);
    }

    /** Give a leaf its place on the pile, and start a windy spell if the pile is tall. */
    private land(leaf: FallenLeaf): void {
        this.place(leaf);
        leaf.state = 'settling';
        leaf.age = 0;
        leaf.from.copy(leaf.position);
        leaf.fromRotation.copy(leaf.rotation);
        // a kicked leaf has landed before, and stays as brown as it was
        if (this.landedAt.getX(leaf.slot) == NEVER) {
            this.landedAt.setX(leaf.slot, this.now);
            this.landedAt.needsUpdate = true;
            if (leaf.isPetal) this.addToPetals(leaf);
        }
        this.draw(leaf);

        if (!this.gustsLeft && this.pileHeight() > this.gustHeight) this.startSpell();
    }

    /** Find where a leaf comes to rest, and add it to the stack there. */
    private place(leaf: FallenLeaf): void {
        // slide down to a lower neighbor for as long as there is one
        let cell = this.cellAt(leaf.to);
        let slid = false;
        for (; ;) {
            const height = this.stackHeight(cell);
            const lower = this.neighbors(cell)
                .filter(neighbor => height - this.stackHeight(neighbor) > MAX_STEP)
                .sort((a, b) => this.stackHeight(a) - this.stackHeight(b))[0];
            if (lower === undefined) break;
            cell = lower;
            slid = true;
        }

        const column = Math.floor(cell / ROWS);
        const row = cell % ROWS;
        if (slid) {
            leaf.to.x = column - COLUMNS / 2 + Math.random();
            leaf.to.z = row - ROWS / 2 + Math.random();
        }
        // spread over the height of the leaf's layer, so the layers do not show
        leaf.to.y = this.groundY + 0.05 + this.stackHeight(cell) + MathUtils.random(-0.5, 0.5) * LEAF_THICKNESS;
        if (leaf.isPetal) leaf.to.y = this.groundY + 0.1 + this.stackHeight(cell); // on top, or it would hardly show
        leaf.to.y = Math.max(leaf.to.y, this.groundY + 0.05);

        // lie flat, turned any way, then tilt at random and a little towards the viewer
        const tilt = new Vector3(MathUtils.random(-1, 1), 0, MathUtils.random(-1, 1)).normalize();
        leaf.toRotation.setFromAxisAngle(X_AXIS, 0.3)
            .multiply(new Quaternion().setFromAxisAngle(tilt, MathUtils.random(0, 0.7)))
            .multiply(new Quaternion().setFromAxisAngle(Y_AXIS, MathUtils.random(0, 2 * Math.PI)))
            .multiply(new Quaternion().setFromAxisAngle(X_AXIS, -Math.PI / 2));

        leaf.cell = cell;
        this.stacks[cell].push(leaf);
    }

    private settle(leaf: FallenLeaf): void {
        const progress = smooth(Math.min(1, leaf.age / SETTLE_SECS));
        leaf.position.lerpVectors(leaf.from, leaf.to, progress);
        leaf.rotation.slerpQuaternions(leaf.fromRotation, leaf.toRotation, progress);
        if (progress == 1) this.rest(leaf);
        this.draw(leaf);
    }

    private rest(leaf: FallenLeaf): void {
        leaf.state = 'lying';
        leaf.position.copy(leaf.to);
        leaf.rotation.copy(leaf.toRotation);
        leaf.opacity = 0.95;
        this.moving.delete(leaf);
    }

    /** Start a run of gusts that all blow the same way. */
    private startSpell(): void {
        this.gustHeight = randomIn(GUST_HEIGHT);
        this.gustsLeft = Math.round(randomIn(GUSTS));
        this.gustDirection = Math.sign(this.breeze?.at(0) ?? 0) || (MathUtils.flipCoin() ? 1 : -1);
        this.untilNextGust = 0;
    }

    /** Take a few leafs off the top of the stacks. Returns them. */
    private thinPile(): FallenLeaf[] {
        const share = randomIn(GUST_SHARE);
        const taken = new Array<FallenLeaf>();
        this.stacks.forEach((stack, cell) => {
            // the thin sides lose a larger share, which keeps the pile a triangle
            const side = Math.abs(Math.floor(cell / ROWS) + 0.5 - COLUMNS / 2) / (COLUMNS / 2);
            // round at random, so that low stacks lose a leaf now and then too
            let count = Math.floor(this.layers(stack) * (share + 0.06 * side) + Math.random());
            // the petals on a leaf go along with it
            while (count > 0 && stack.length) {
                const leaf = stack.pop();
                taken.push(leaf);
                if (!leaf.isPetal) count--;
            }
        });
        return taken;
    }

    /** Skim a few leafs off the pile to one side. */
    private gust(): void {
        this.gustsLeft--;
        const pace = Math.min(this.pace, MAX_SPELL_PACE);
        this.untilNextGust = Math.max(MIN_GUST_WAIT_SECS, randomIn(GUST_WAIT_SECS) / pace);
        this.gustAges.push(0);
        if (this.onGust) this.onGust();

        for (const leaf of this.thinPile()) {
            leaf.state = 'blowing';
            leaf.age = -this.gustDelay(leaf.position.x) - MathUtils.random(0, 1);
            leaf.speed = randomIn(BLOW_SPEED) * this.gustDirection;
            leaf.duration = randomIn(BLOW_SECS);
            leaf.from.copy(leaf.position);
            leaf.fromOpacity = leaf.opacity;
            leaf.spin = MathUtils.random(2, 5);
            this.moving.add(leaf);
        }
    }

    /** Tumble a leaf down the side of the pile and along the ground, in low hops. */
    private blow(leaf: FallenLeaf, seconds: number): void {
        const { position, from, age } = leaf;
        if (age < 0) return;
        if (age >= leaf.duration) {
            this.remove(leaf);
            return;
        }
        const strength = smooth(Math.min(1, age / 1.2));
        position.x += leaf.speed * strength * seconds;
        position.z = from.z + 0.3 * strength * Math.sin(age * 2 + leaf.phase);
        const hop = leaf.hop * Math.abs(Math.sin(age * leaf.swayRate * 1.5));
        const skimY = this.surfaceY(position.x) + 0.15 + hop;
        position.y = from.y + (skimY - from.y) * strength;

        const tumble = new Vector3(0.3 * leaf.sway, 0.5, -this.gustDirection).normalize();
        leaf.rotation.premultiply(new Quaternion().setFromAxisAngle(tumble, leaf.spin * strength * seconds));
        leaf.opacity = leaf.fromOpacity * smooth(Math.min(1, 2 * (1 - age / leaf.duration)));
        this.draw(leaf);
    }

    /**
     * Throw leafs off the top of the pile. They land back on it, or on the ground.
     *
     * @param x - middle of the spot to take them from
     * @param halfWidth - half the width of that spot
     * @param count - how many. Fewer if there are not enough
     * @param velocity - picks the speed and direction of each leaf
     */
    kick(x: number, halfWidth: number, count: number, velocity: () => Vector3): void {
        const spot = this.stacks.filter((_, cell) =>
            Math.abs(Math.floor(cell / ROWS) + 0.5 - COLUMNS / 2 - x) <= halfWidth);
        let thrown = 0;
        for (; thrown < count; thrown++) {
            // mostly from the tallest stacks
            const stack = spot.filter(stack => stack.length)
                .sort((a, b) => b.length - a.length + MathUtils.random(-2, 2))[0];
            if (!stack) break;
            const leaf = stack.pop();
            leaf.state = 'kicked';
            leaf.age = 0;
            leaf.velocity.copy(velocity());
            leaf.spin = MathUtils.random(4, 9);
            this.moving.add(leaf);
        }
        if (thrown && this.onKick) this.onKick(thrown);
    }

    /** Throw a leaf that was drawn as a sprite. An instance of this color takes the sprite's place. */
    toss(sprite: Sprite, color: Color, velocity: Vector3): void {
        if (!this.freeSlots.length) return;
        const leaf = this.createLeaf(sprite.material.color, sprite.scale.x);
        leaf.state = 'kicked';
        sprite.getWorldPosition(leaf.position);
        // it has its autumn color already
        color.toArray(this.autumnColor.array, leaf.slot * 3);
        this.landedAt.setX(leaf.slot, this.now - AUTUMN_SECS[1]);
        leaf.rotation.copy(this.camera.quaternion)
            .multiply(new Quaternion().setFromAxisAngle(Z_AXIS, sprite.material.rotation));
        leaf.velocity.copy(velocity);
        leaf.spin = MathUtils.random(4, 9);
        this.moving.add(leaf);
        this.draw(leaf);
    }

    private fly(leaf: FallenLeaf, seconds: number): void {
        const { position, velocity } = leaf;
        velocity.y = Math.max(velocity.y - GRAVITY * seconds, -KICKED_FALL_SPEED);
        velocity.x *= Math.exp(-0.6 * seconds);
        position.addScaledVector(velocity, seconds);
        position.x = clamp(position.x, -GROUND_HALF_WIDTH + 0.1, GROUND_HALF_WIDTH - 0.1);
        position.z = clamp(position.z, -GROUND_HALF_DEPTH, GROUND_HALF_DEPTH);

        const tumble = new Vector3(0.3 * leaf.sway, 0.5, 1).normalize();
        leaf.rotation.premultiply(new Quaternion().setFromAxisAngle(tumble, leaf.spin * seconds));
        if (velocity.y < 0 && position.y <= this.groundY + this.stackHeight(this.cellAt(position))) {
            leaf.to.copy(position);
            this.land(leaf);
            return;
        }
        this.draw(leaf);
    }

    /** Height of the top of the pile at x, or of the ground beside it. */
    surfaceY(x: number): number {
        const heightOf = (column: number) => {
            if (column < 0 || column >= COLUMNS) return 0;
            const stacks = this.stacks.slice(column * ROWS, (column + 1) * ROWS);
            return Math.max(...stacks.map(stack => this.layers(stack))) * LEAF_THICKNESS;
        };
        // blend the columns on both sides of x, or leafs would jump from one to the next
        const at = x + COLUMNS / 2 - 0.5;
        const column = Math.floor(at);
        return this.groundY + heightOf(column) + (heightOf(column + 1) - heightOf(column)) * (at - column);
    }

    private remove(leaf: FallenLeaf): void {
        leaf.scale = 0;
        this.draw(leaf);
        this.moving.delete(leaf);
        this.freeSlots.push(leaf.slot);
    }

    /** Add the leafs that would have landed in some time, and thin the pile as gusts would have. */
    private catchUp(seconds: number): void {
        const start = this.now;
        this.now += seconds;
        const interval = FALL_INTERVAL_SECS / this.fallRate() /
            (1 + FLURRY_CHANCE * ((FLURRY_LEAFS[0] + FLURRY_LEAFS[1]) / 2 - 1));
        for (let time = start; time < this.now && this.freeSlots.length; time += interval) {
            const like = this.randomVineLeaf();
            const { material, scale } = like.waving.sprite;
            const leaf = this.createLeaf(material.color, scale.x, like);
            const angle = MathUtils.random(0, 2 * Math.PI);
            leaf.to.copy(this.landingPoint(this.sourceRadius * Math.cos(angle)));
            this.place(leaf);
            this.rest(leaf);
            this.landedAt.setX(leaf.slot, time);
            this.draw(leaf);
            if (this.pileHeight() > this.gustHeight) {
                this.startSpell();
                for (; this.gustsLeft > 0; this.gustsLeft--) {
                    this.thinPile().forEach(taken => this.remove(taken));
                }
            }
        }
    }

    private cellAt({ x, z }: Vector3): number {
        const column = clamp(Math.floor(x + COLUMNS / 2), 0, COLUMNS - 1);
        const row = clamp(Math.floor(z + ROWS / 2), 0, ROWS - 1);
        return column * ROWS + row;
    }

    private neighbors(cell: number): number[] {
        const row = cell % ROWS;
        const neighbors = [cell - ROWS, cell + ROWS];
        if (row > 0) neighbors.push(cell - 1);
        if (row < ROWS - 1) neighbors.push(cell + 1);
        return neighbors.filter(neighbor => neighbor >= 0 && neighbor < this.stacks.length);
    }

    /** How many leafs lie on each other in a stack. Petals do not count. */
    private layers(stack: FallenLeaf[]): number {
        let count = 0;
        for (const { isPetal } of stack) if (!isPetal) count++;
        return count;
    }

    private stackHeight(cell: number): number {
        return this.layers(this.stacks[cell]) * LEAF_THICKNESS;
    }

    /** Whether a run of gusts is going on. */
    isWindy(): boolean {
        return this.gustsLeft > 0 || this.gustAges.length > 0;
    }

    /** Which way a run of gusts blows: -1 to the left, 1 to the right, or 0 if there is none. */
    spellDirection(): number {
        return this.isWindy() ? this.gustDirection : 0;
    }

    /** Height of the tallest stack. */
    pileHeight(): number {
        return Math.max(...this.stacks.map(stack => this.layers(stack))) * LEAF_THICKNESS;
    }

    private draw(leaf: FallenLeaf): void {
        this.mesh.setMatrixAt(leaf.slot, new Matrix4().compose(
            leaf.position, leaf.rotation, new Vector3(leaf.scale * leaf.width, leaf.scale, leaf.scale)));
        this.opacity.setX(leaf.slot, leaf.opacity);
    }
}
