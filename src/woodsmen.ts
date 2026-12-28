import { Color, Group, MathUtils as ThreeMath, Mesh, OneFactor, ShaderMaterial, Vector2, Vector3 } from "./three-component";
import { AddPicture, ForestAnimal, Light } from "./forest-animals";
import { BRANCH, CROWN, LOWER_FORK_PLACE, Point, Trunk, UPPER_FORK_PLACE, UPPER_HAND, WOODS, branchWidth, topOfLimb, twigWidth } from "./forest-art";
import { HeadParts, paintDroppedLeaf, paintDroppedSnow, paintFingers, paintLantern, fadeInMist, paintWoodsmanHead } from "./woodsmen-art";
import { Part } from "./forest-animals-art";
import { MathUtils, prefersCalm } from "./util";
import { WoodsmanNoise, WoodsmanSound } from "./wood-sound";
import { OPENING } from "./opening";
import { gsap } from "gsap";

const LANTERN_FLAME = -1.6;               // how far below his hand it is
const LANTERN_LIGHT = new Color(1, 0.85, 0.6);
const LANTERN_EYE_LIGHT = new Color(0.85, 1, 1.25); // or his blue eyes would look gray
const GLOW_COLOR = new Color(1, 0.6, 0.22);

const BOTH_SHARE = 0.65;                  // how often the brothers come together
const GAME_SHARE = 0.7;                   // and how often the upper one then drops leaves on the lower one
const DROPPED = 5;                        // leaves
const DROP_FROM_Y = -0.75;                // below the hand that lets them go
const LANDED: Point[] = [[-0.5, 1.75], [0.35, 1.95], [-0.05, 1.6], [0.8, 1.55], [-0.95, 1.35]]; // on his hair
const BLOWN_AWAY_TO = new Vector3();        // the middle of the clock, for the leaf of the opening
const SHAKEN_OFF = 5;                     // they fall this far when he shakes his head

const PEEK_SOUND_SHARE = 0.2;             // how often one of them giggles or whispers as he comes out
const QUIET_NIGHTS = 0.5;                 // how many of their visits at night are silent

const random = MathUtils.random;

/** What the parts are behind or in front of: the old tree, or the nearest row of the far trees. */
type Layer = 'behind' | 'front' | 'behindWoods' | 'frontOfWoods';

type AddPart = (part: Part, light: Light, x: number, y: number, parent: Group, layer: Layer) => Mesh<any, ShaderMaterial>;

/** One of the forks of the tree, where either of the brothers can peek out. */
type Fork = {
    place: Point,                         // of his head when he looks at the viewer
    leftHand: number,                     // on the limb below him, across
    rightHand: Point,                     // on the edge of the trunk
    limbTop: (x: number) => { y: number, slope: number },
    // he is hidden below this line along the middle of the limb, or he would show under it: its height at x = 0, and its slope
    hiddenBelow: [number, number]
};

const LOWER_FORK: Fork = {
    place: LOWER_FORK_PLACE, leftHand: 25.5, rightHand: [31.3, 14.2],
    limbTop: x => topOfLimb(BRANCH, branchWidth, x), hiddenBelow: [36.2, -0.86]
};
const UPPER_FORK: Fork = {
    place: UPPER_FORK_PLACE, leftHand: 26.8, rightHand: UPPER_HAND,
    limbTop: x => topOfLimb(CROWN[1].points, twigWidth(CROWN[1].width), x), hiddenBelow: [51.3, -1.02]
};
const DROP_HAND_X = 28.45;                // on the upper limb, right above the head of the other one
const SINK = 6.1;                         // how far down they are when they hide
const SIZES = { big: 1.05, little: 0.92 };
const HAND_SIZES = { big: 1.05, little: 0.62 };

/** A side of a far tree, where one of the brothers can lean out: -1 for the left one and 1 for the right one. */
export type Hideout = { trunk: Trunk, side: number };

const FAR_SHARE = 1 / 3;                  // how often they are behind the far trees, and not in the old one
const FAR_BASE = WOODS[WOODS.length - 1].base;
const FAR_SIZE = 0.62;                    // in times their size in the old tree
const FAR_HEIGHTS = { big: 6.3, little: 5.2 }; // from their feet to the middle of the head, in times their size
const LEAN_OUT = 0.5;                     // how far past the edge of the trunk the middle of his head gets
const LEAN_IN = 0.8;                      // how far past the middle of the trunk it is when he hides. The other side of him does not show
const STEEP = 1000;
const FAR_HAND = 0.62;                    // how high he holds on to the trunk, in times the height of his head

/** @returns whether the brothers can hide behind a trunk */
export const isWideEnough = (trunk: Trunk) => trunk.halfWidthAt(3) > 1;

/** What it is like in the forest as they come. */
export type WoodsmenScene = {
    isNight: boolean,
    isCold: boolean,
    isSnowy: boolean,
    /** a color of the leaves right now */
    leafColor: () => Color,
    /** whether the forks of the old tree are in view */
    canClimb: boolean,
    /** the far trees in view to hide behind */
    trunks: Trunk[]
};

/** One of the brothers. Woodsmen moves his pose, and move() moves his parts to match. */
class Woodsman extends Group {

    // rise goes from 0, hidden, to 1. turn is of his head and gaze of his eyes: x to the right and y up, up to 1.
    // The rest go from 0 to 1
    readonly pose = {
        rise: 0, turnX: 0, turnY: 0, gazeX: 0, gazeY: 0, tilt: 0, closed: 0, laugh: 0,
        leftGrip: 0, rightGrip: 0, dropGrip: 0, lantern: 0
    };
    /** How wide open his mouth is as he calls something out, from 0 to 1. */
    readonly call = { open: 0 };
    readonly light: Light = { value: new Color() };
    readonly head = new Group();

    /** Called when he can be heard. seconds is how long he laughs. */
    onNoise?: (noise: WoodsmanNoise, seconds: number) => void;

    private age = random(0, 10);
    private eyeLight: Light = { value: new Color() };
    private headParts = {} as { [part in keyof HeadParts]: Mesh };
    private hands: { [grip in 'leftGrip' | 'rightGrip' | 'dropGrip']: Mesh };
    private lantern = new Group();        // hangs from his left hand, in front of the limb
    private fork = LOWER_FORK;
    private hideout?: Hideout;            // instead of the fork
    private size: number;
    private handSize: number;
    private flame: Mesh;
    private glowStrength = { value: 0 };
    private hiddenBelow = new Vector2(-1e4, 0); // see Fork

    /** @param daylight - the light that falls on him */
    constructor(readonly isLittle: boolean, private isFar: boolean, parts: HeadParts, addPart: AddPart, private daylight: Light) {
        super();
        const { light } = this;
        const scale = isFar ? FAR_SIZE : 1;
        this.size = scale * (isLittle ? SIZES.little : SIZES.big);
        this.handSize = scale * (isLittle ? HAND_SIZES.little : HAND_SIZES.big);
        const [behind, front]: Layer[] = isFar ? ['behindWoods', 'frontOfWoods'] : ['behind', 'front'];
        for (const name of ['body', 'standing', 'back', 'face', 'features', 'smile', 'laugh', 'pupils', 'lids', 'fringe', 'scarf', 'hat'] as const) {
            const mesh = addPart(parts[name], name == 'pupils' ? this.eyeLight : light, 0, 0, this.head, behind);
            mesh.material.uniforms.hiddenBelow.value = this.hiddenBelow;
            this.headParts[name] = mesh;
        }
        this.head.scale.setScalar(this.size);
        this.add(this.head, this.lantern);

        const { lantern, flame, glow } = paintLantern();
        const glowPart = addPart(glow, { value: GLOW_COLOR }, 0, LANTERN_FLAME, this.lantern, front);
        glowPart.material.blendDst = OneFactor; // it brightens what is there
        glowPart.material.uniforms.strength = this.glowStrength;
        addPart(lantern, light, 0, 0, this.lantern, front);
        this.flame = addPart(flame, { value: new Color(0xffffff) }, 0, LANTERN_FLAME, this.lantern, front);

        const fingers = paintFingers();
        const addHand = () => addPart(fingers, light, 0, 0, this, front);
        this.hands = { leftGrip: addHand(), rightGrip: addHand(), dropGrip: addHand() };
        this.headParts.body.visible = !isFar;
        this.headParts.standing.visible = isFar;
        this.visible = false;
    }

    /** Where his head is when he looks at the viewer, in the scene. */
    get place(): Vector3 {
        const [x, y] = this.hideout ? this.leanTo(1) : this.fork.place;
        return this.parent.localToWorld(new Vector3(x, y, 0));
    }

    /** Whether he is out, or about to be. */
    get isOut(): boolean {
        return this.pose.rise > 0;
    }

    /** Get ready to lean out from behind a tree. The trees are as tall as in WOODS, from its base up. */
    hideBehind(hideout: Hideout): void {
        this.hideout = hideout;
        const { trunk, side } = hideout;
        const above = this.height * FAR_HAND;
        // only his own side of the tree shows: the line is steep, and goes up the middle of the trunk
        const scale = this.parent.getWorldScale(new Vector3()).x;
        this.hiddenBelow.set(side * STEEP * scale * trunk.middleAt(this.height), -side * STEEP);
        const { rightGrip } = this.hands;
        rightGrip.position.set(trunk.middleAt(above) + side * trunk.halfWidthAt(above), FAR_BASE + above, 0);
        rightGrip.rotation.z = -side * Math.PI / 2;
        this.lantern.position.set(rightGrip.position.x - side * 0.5 * this.handSize, rightGrip.position.y - 0.5 * this.handSize, 0);
    }

    private get height(): number {
        return this.size * (this.isLittle ? FAR_HEIGHTS.little : FAR_HEIGHTS.big);
    }

    /** @returns where his head is, for a rise from 0 to 1 */
    private leanTo(rise: number): Point {
        const { trunk, side } = this.hideout;
        const { height } = this;
        return [trunk.middleAt(height) + side * ThreeMath.lerp(-LEAN_IN, trunk.halfWidthAt(height) + LEAN_OUT, rise), FAR_BASE + height];
    }

    /** Get ready to come out of a fork. */
    climbInto(fork: Fork): void {
        this.fork = fork;
        this.hiddenBelow.set(...fork.hiddenBelow);
        const { leftGrip, rightGrip, dropGrip } = this.hands;
        for (const [hand, x] of [[leftGrip, fork.leftHand], [dropGrip, DROP_HAND_X]] as const) {
            const { y, slope } = fork.limbTop(x);
            hand.position.set(x, y, 0);
            hand.rotation.z = Math.atan(slope);
        }
        rightGrip.position.set(...fork.rightHand, 0);
        rightGrip.rotation.z = Math.PI / 2 + 0.1; // it reaches around the trunk to the right
        this.lantern.position.set(leftGrip.position.x, leftGrip.position.y - 0.55 * this.handSize, 0);
    }

    /** Get dressed for the weather, and hide. */
    prepare({ isNight, isCold }: WoodsmenScene): void {
        for (const key of Object.keys(this.pose) as (keyof Woodsman['pose'])[]) this.pose[key] = 0;
        this.headParts.hat.visible = this.headParts.scarf.visible = isCold;
        this.headParts.fringe.visible = !isCold;
        this.lantern.visible = isNight;
    }

    /** First his fingers show, then his hair, and then his eyes. @returns the time when he is up */
    climb(timeline: gsap.core.Timeline, at: number): number {
        const { pose } = this;
        timeline.to(pose, { rightGrip: 1, duration: 0.3, ease: 'back.out(2)' }, at);
        timeline.to(pose, { leftGrip: 1, duration: 0.3, ease: 'back.out(2)' }, at + 0.6);
        timeline.to(pose, { rise: 0.42, duration: 1.7, ease: 'sine.inOut' }, at + 0.9);
        timeline.to(pose, { rise: 0.87, duration: 1.2, ease: 'sine.inOut' }, at + 3.2);
        timeline.to(pose, { lantern: 1, duration: 1.1, ease: 'back.out(1.2)' }, at + 3.9);
        this.blink(timeline, at + 4.9);
        this.makeNoise(timeline, at + 0.9, 'rustle');
        if (Math.random() < PEEK_SOUND_SHARE) this.makeNoise(timeline, at + 4.5, Math.random() < 0.6 ? 'hee' : 'psst');
        return at + 5.2;
    }

    /** @returns the time when he is gone */
    hide(timeline: gsap.core.Timeline, at: number): number {
        const { pose } = this;
        this.look(timeline, at, 0, 0);
        timeline.to(pose, { tilt: 0, laugh: 0, duration: 0.4 }, at);
        timeline.to(pose, { lantern: 0, duration: 1.1, ease: 'sine.in' }, at);
        timeline.to(pose, { rise: 0, duration: 1.8, ease: 'sine.inOut' }, at + 0.2);
        timeline.to(pose, { leftGrip: 0, duration: 0.2 }, at + 1.9);
        timeline.to(pose, { rightGrip: 0, duration: 0.2 }, at + 2.2);
        return at + 2.4;
    }

    /** Hide at once, as when someone comes too close. */
    duck(timeline: gsap.core.Timeline, at: number): void {
        const { pose } = this;
        timeline.to(pose, { turnX: 0, turnY: 0, gazeX: 0, gazeY: 0, closed: 0, duration: 0.08 }, at);
        timeline.to(pose, { rise: 0, lantern: 0, dropGrip: 0, duration: 0.3, ease: 'power2.in' }, at + 0.1);
        timeline.to(pose, { leftGrip: 0, rightGrip: 0, duration: 0.12 }, at + 0.35);
    }

    /** Slip back behind the tree, as in hide and seek. @returns the time when he is gone */
    slipAway(timeline: gsap.core.Timeline, at: number): number {
        this.look(timeline, at, 0, 0);
        timeline.to(this.pose, { rise: 0, lantern: 0, tilt: 0, laugh: 0, duration: 0.55, ease: 'power2.in' }, at + 0.1);
        timeline.to(this.pose, { rightGrip: 0, duration: 0.15 }, at + 0.7);
        return at + 0.9;
    }

    /** Come out quickly. @returns the time when he is out */
    popOut(timeline: gsap.core.Timeline, at: number): number {
        timeline.to(this.pose, { rightGrip: 1, duration: 0.2, ease: 'back.out(2)' }, at);
        timeline.to(this.pose, { rise: 1, duration: 0.6, ease: 'back.out(1.3)' }, at + 0.35);
        timeline.to(this.pose, { lantern: 1, duration: 0.8, ease: 'back.out(1.2)' }, at + 0.6);
        this.makeNoise(timeline, at + 0.35, 'rustle');
        return at + 1;
    }

    /** Look somewhere: 0, 0 is at the viewer. The eyes go first, and the head follows. */
    look(timeline: gsap.core.Timeline, at: number, x: number, y: number): void {
        const { pose } = this;
        timeline.to(pose, { gazeX: x, gazeY: y, duration: 0.18, ease: 'power2.out' }, at);
        timeline.to(pose, { turnX: x, turnY: y, tilt: -0.05 * x, duration: 0.55, ease: 'power2.inOut' }, at + 0.15);
    }

    /** Look to both sides. @returns the time when he is done */
    lookAround(timeline: gsap.core.Timeline, at: number): number {
        const side = Math.random() < 0.5 ? -1 : 1;
        for (const to of [side, -side]) {
            this.look(timeline, at, to, 0);
            if (Math.random() < 0.5) this.blink(timeline, at + 1);
            at += random(1.5, 2.2);
        }
        return at;
    }

    /** Look at the viewer, and come up a little more. @returns the time when he has seen enough */
    greet(timeline: gsap.core.Timeline, at: number): number {
        this.look(timeline, at, 0, 0);
        timeline.to(this.pose, { rise: 1, tilt: random(0.08, 0.13) * (Math.random() < 0.5 ? -1 : 1), duration: 0.7, ease: 'sine.inOut' }, at + 0.8);
        this.blink(timeline, at + 2.3);
        this.blink(timeline, at + 2.6);
        return at + random(3.4, 4.2);
    }

    /** Laugh so that he shakes. */
    laugh(timeline: gsap.core.Timeline, at: number, duration: number): void {
        timeline.to(this.pose, { laugh: 1, duration: 0.15 }, at);
        timeline.to(this.pose, { laugh: 0, duration: 0.25 }, at + duration);
        this.makeNoise(timeline, at, 'laugh', duration);
    }

    /** Call something out, in a few syllables. */
    callOut(syllables: number[]): void {
        gsap.killTweensOf(this.call);
        const timeline = gsap.timeline();
        let at = 0;
        for (const seconds of syllables) {
            timeline.to(this.call, { open: 1, duration: 0.07 }, at).to(this.call, { open: 0, duration: 0.1 }, at + seconds);
            at += seconds + 0.12;
        }
    }

    private makeNoise(timeline: gsap.core.Timeline, at: number, noise: WoodsmanNoise, seconds = 0): void {
        timeline.call(() => this.onNoise?.(noise, seconds), null, at);
    }

    blink(timeline: gsap.core.Timeline, at: number): void {
        timeline.set(this.pose, { closed: 1 }, at).set(this.pose, { closed: 0 }, at + 0.14);
    }

    move(seconds: number): void {
        const { rise, turnX, turnY, gazeX, gazeY, tilt, closed, laugh, lantern, leftGrip, rightGrip } = this.pose;
        const { size } = this;
        this.visible = this.isOut || leftGrip > 0 || rightGrip > 0;
        this.age += seconds;
        const { age } = this;
        const breath = 0.05 * Math.sin(age * 2.2);
        const giggle = 0.13 * laugh * Math.abs(Math.sin(age * 10)) + 0.28 * this.call.open;
        if (this.hideout) {
            // his feet stay behind the tree
            const [x, y] = this.leanTo(rise);
            this.head.position.set(x, y + (breath + giggle) * size, 0);
            this.head.rotation.z = tilt - Math.asin((x - this.leanTo(0)[0]) / this.height) * 0.6;
        } else {
            const [x, y] = this.fork.place;
            this.head.position.set(x, y - SINK * (1 - rise) + breath + giggle, 0);
            this.head.rotation.z = tilt;
        }

        // what is nearer to the viewer moves farther as he turns
        const { body, back, face, features, smile, laugh: laughter, pupils, lids, fringe, hat, scarf } = this.headParts;
        const shift = (part: Mesh, across: number, up: number) => part.position.set(across * turnX, up * turnY, 0);
        shift(body, -0.05, 0);
        shift(back, -0.14, -0.1);
        shift(face, 0.04, 0.03);
        for (const part of [features, smile, laughter, pupils, lids]) {
            shift(part, 0.3, 0.27);
            part.scale.set(1 - 0.1 * Math.abs(turnX), 1 - 0.07 * Math.abs(turnY), 1);
        }
        pupils.position.x += 0.13 * gazeX;
        pupils.position.y += 0.15 * gazeY;
        shift(fringe, 0.12, 0.1);
        shift(hat, 0.12, 0.1);
        shift(scarf, 0.08, 0.05);
        lids.visible = closed > 0.5;
        laughter.visible = laugh > 0.5 || this.call.open > 0.3;
        smile.visible = !laughter.visible;

        for (const grip of ['leftGrip', 'rightGrip', 'dropGrip'] as const) {
            const mesh = this.hands[grip];
            const share = this.pose[grip];
            mesh.visible = share > 0.02 && !(this.isFar && grip == 'leftGrip');
            mesh.scale.set(this.handSize, this.handSize * Math.max(0.02, share), 1);
        }

        this.lantern.scale.setScalar((size + this.handSize) / 2 * Math.max(0.01, lantern));
        this.lantern.rotation.z = 0.09 * Math.sin(age * 2.6);
        const flicker = 0.9 + 0.06 * Math.sin(age * 9.1) + 0.04 * Math.sin(age * 23);
        this.flame.scale.y = flicker + 0.1 * Math.sin(age * 13);
        const shine = this.lantern.visible ? lantern * flicker : 0;
        this.glowStrength.value = 0.45 * shine;
        const lit = 0.85 * Math.min(1, shine);
        this.light.value.copy(this.daylight.value).lerp(LANTERN_LIGHT, lit);
        this.eyeLight.value.copy(this.daylight.value).lerp(LANTERN_EYE_LIGHT, lit);
    }
}

/** A leaf that the upper one drops, or a clump of snow. */
type Dropped = {
    leaf: Mesh, snow: Mesh,
    light: Light, color: Color, strength: { value: number },
    fall: number,                         // from 0, in his hand, to 1, on the hair of the other one
    off: number,                          // from there to 1, shaken off
    away: number,                         // from there to 1, blown away to the clock
    swing: number, spin: number, start: number
};

/**
 * The woodsman and his little brother: two shy, cheerful boys who peek out of the forks of the old tree,
 * one above the other. They come together or one alone, and either can be the upper one. They look up and
 * down at each other, and the upper one likes to drop leaves on the other one's head, which makes both laugh.
 *
 * Now and then they are behind the far trees instead, where they lean out and play hide and seek.
 *
 * At night they let down lanterns, and in winter they wear hats and scarves, and drop snow.
 */
export class Woodsmen extends ForestAnimal {

    /** Set before a visit, to have both come and play. They take turns between the old tree and the far ones. */
    isCalled = false;

    /** Called when one of them can be heard, with the place of his head in the scene. */
    onSound?: (sound: Omit<WoodsmanSound, 'x'>, place: Vector3) => void;
    /** Called when they have to be silent at once. */
    onHush?: () => void;

    private big: Woodsman;
    private little: Woodsman;
    private farBig: Woodsman;
    private farLittle: Woodsman;
    private isFar = false;
    private wasFar = true;                // the last time they were called
    private spots = new Array<Vector3>();
    private upper: Woodsman;
    private lower: Woodsman;
    private dropped: Dropped[];
    private isDucking = false;
    private isNight = false;
    private isQuiet = false;              // for this visit

    /**
     * @param orders - the render order of each layer
     * @param overLeaves - the one of what they drop, in front of the leaves of the tree
     * @param daylight - the light that falls on them
     * @param woods - is where the nearest row of far trees is
     */
    constructor(addPicture: AddPicture, orders: { [layer in Layer]: number }, overLeaves: number, daylight: Light, woods: Group,
        private getScene: () => WoodsmenScene) {
        super(addPicture, orders.behind);
        const addPart: AddPart = (part, light, x, y, parent, layer) => {
            this.firstOrder = orders[layer];
            return this.addPart(part, light, x, y, parent);
        };
        const [bigParts, littleParts] = [paintWoodsmanHead(false), paintWoodsmanHead(true)];
        this.big = new Woodsman(false, false, bigParts, addPart, daylight);
        this.little = new Woodsman(true, false, littleParts, addPart, daylight);
        this.farBig = new Woodsman(false, true, fadeInMist(bigParts), addPart, daylight);
        this.farLittle = new Woodsman(true, true, fadeInMist(littleParts), addPart, daylight);
        woods.add(this.farBig, this.farLittle);
        this.add(woods);
        this.upper = this.little;
        this.lower = this.big;
        this.add(this.big, this.little);

        for (const brother of [this.big, this.little, this.farBig, this.farLittle]) {
            brother.onNoise = (noise, seconds) => {
                if (this.isQuiet) return;
                const { isLittle } = brother;
                this.onSound?.({ noise, seconds, isLittle, isFar: this.isFar, isNight: this.isNight }, brother.place);
            };
        }

        this.firstOrder = overLeaves;
        const [leaf, snow] = [paintDroppedLeaf(), paintDroppedSnow()];
        this.dropped = Array.from({ length: DROPPED }, () => {
            const light = { value: new Color() };
            const strength = { value: 0 };
            const add = (part: Part) => {
                const mesh = this.addPart(part, light, 0, 0);
                mesh.material.uniforms.strength = strength;
                return mesh;
            };
            return { leaf: add(leaf), snow: add(snow), light, color: new Color(), strength, fall: 0, off: 0, away: 0, swing: 0, spin: 0, start: 0 };
        });
    }

    /** Whether they play the opening, and are not shy. */
    isOpening = false;

    /**
     * Play the joke that a first visit opens with, and then watch the clock grow. It works without sound,
     * as there is none yet, and is the same each time, as the view follows it. See Opening.
     */
    playOpening(onLeft: () => void): void {
        this.visit(onLeft);               // for all that a visit sets up
        this.isFar = false;
        const scene = this.getScene();
        for (const brother of [this.farBig, this.farLittle]) brother.visible = false;
        this.isNight = scene.isNight;
        this.isQuiet = false;
        this.isOpening = true;
        [this.upper, this.lower] = [this.little, this.big];
        this.upper.climbInto(UPPER_FORK);
        this.lower.climbInto(LOWER_FORK);
        for (const brother of [this.big, this.little]) brother.prepare(scene);
        this.spots = [this.upper.place, this.lower.place];
        for (const one of this.dropped) {
            one.leaf.visible = true;      // even in snow, as one of them has to fly
            one.snow.visible = false;
            one.fall = one.off = one.away = 0;
            one.color.copy(scene.leafColor());
        }
        this.replan(timeline => this.planOpening(timeline));
    }

    private planOpening(timeline: gsap.core.Timeline): void {
        const { lower: big, upper: little } = this;
        const { depart, land, wide } = OPENING;
        this.fadeTo(timeline, 1, 0.01, 0);

        // the big one enjoys the view, and has no idea
        Object.assign(big.pose, { leftGrip: 1, rightGrip: 1, rise: 0.95, lantern: 1 });
        big.look(timeline, 0, -0.6, -0.1);
        big.blink(timeline, 1.3);

        // up comes the little one, checks on him and on us
        timeline.to(little.pose, { leftGrip: 1, rightGrip: 1, duration: 0.25, ease: 'back.out(2)' }, 0.4);
        timeline.to(little.pose, { rise: 1, duration: 0.7, ease: 'back.out(1.3)' }, 0.7);
        timeline.to(little.pose, { lantern: 1, duration: 0.8, ease: 'back.out(1.2)' }, 0.9);
        this.lookAtBrother(timeline, little, 1.3);
        little.look(timeline, 2, 0, 0);
        little.laugh(timeline, 2.1, 0.5);
        big.look(timeline, 2, -0.8, 0.1);

        this.lookAtBrother(timeline, little, 2.7);
        timeline.to(little.pose, { rightGrip: 0, duration: 0.15 }, 2.4);
        timeline.to(little.pose, { dropGrip: 1, duration: 0.25, ease: 'back.out(2)' }, 2.6);
        this.dropped.forEach((one, i) => {
            Object.assign(one, { swing: [0.4, -0.5, 0.3, -0.35, 0.55][i], spin: [2, -2.5, 1.5, 2.8, -1.8][i], start: i * 1.3 });
            const start = 2.95 + i * 0.12;
            timeline.to(one.strength, { value: 1, duration: 0.12 }, start);
            timeline.to(one, { fall: 1, duration: 1.05 + 0.07 * i, ease: 'sine.in' }, start);
        });

        // they land. He looks at us for a moment, and then he knows
        big.blink(timeline, 4.1);
        big.look(timeline, 4.2, 0, 0);
        big.blink(timeline, 4.75);
        little.laugh(timeline, 4.35, 2.3);
        this.lookAtBrother(timeline, big, 5.15);
        big.laugh(timeline, 5.6, 1);

        // he shakes them off
        big.look(timeline, 6.4, 0, 0);
        timeline.to(big.pose, { tilt: 0.17, duration: 0.09, repeat: 7, yoyo: true, ease: 'sine.inOut' }, 6.7);
        const [flying, ...rest] = this.dropped;
        rest.forEach((one, i) => {
            const start = 6.8 + i * 0.08;
            timeline.to(one, { off: 1, duration: 1.2, ease: 'sine.in' }, start);
            timeline.to(one.strength, { value: 0, duration: 0.4 }, start + 0.8);
        });
        timeline.to(little.pose, { dropGrip: 0, duration: 0.2 }, 6.7);
        timeline.to(little.pose, { rightGrip: 1, duration: 0.3, ease: 'back.out(2)' }, 6.9);

        // but one blows away, and both look after it
        timeline.to(flying, { away: 1, duration: land - depart, ease: 'sine.inOut' }, depart);
        timeline.to(flying.strength, { value: 0, duration: 0.35 }, land - 0.1);
        big.look(timeline, depart + 0.15, -0.9, 0.2);
        little.look(timeline, depart + 0.3, -0.9, -0.3);

        // they watch the clock grow, like what they see, and leave us alone with it
        big.look(timeline, land, -0.9, -0.35);
        little.look(timeline, land + 0.2, -0.9, -0.55);
        big.blink(timeline, land + 1.5);
        little.blink(timeline, land + 2.1);
        for (const [i, brother] of [big, little].entries()) {
            this.lookAtBrother(timeline, brother, wide + 0.3 * i);
            brother.laugh(timeline, wide + 0.6 + 0.15 * i, 1.4);
            brother.look(timeline, wide + 2.4 + 0.2 * i, -0.9, -0.4);
            brother.blink(timeline, wide + 4 + 0.5 * i);
            brother.look(timeline, wide + 5 + 0.3 * i, 0, 0);
            brother.hide(timeline, wide + 7 + 0.8 * i);
        }
        timeline.call(() => { this.isOpening = false; }, undefined, wide + 7);
    }

    /** Whether they watch the new year begin, and are not shy. */
    isPartying = false;

    /**
     * Come out for the new year, count down, and watch the fireworks. Or start over, if the time has changed.
     *
     * @param toMidnight - seconds until then
     * @param until - seconds after midnight when they leave
     */
    celebrate(toMidnight: number, until: number, onLeft: () => void): void {
        const isUp = this.isInOldTree;
        if (this.visible && !isUp) this.leave();
        this.isPartying = true;
        if (!isUp) {
            this.visit(onLeft);           // for all that a visit sets up
            this.isFar = false;
            const scene = this.getScene();
            for (const brother of [this.farBig, this.farLittle]) brother.visible = false;
            this.isNight = scene.isNight;
            [this.upper, this.lower] = [this.little, this.big];
            this.upper.climbInto(UPPER_FORK);
            this.lower.climbInto(LOWER_FORK);
            this.spots = [this.upper.place, this.lower.place];
        }
        this.isQuiet = false;
        this.isDucking = false;
        this.replan(timeline => this.planParty(timeline, toMidnight, until));
    }

    /** They call out a number, or the greeting. */
    callOut(isGreeting: boolean): void {
        if (!this.isPartying) return;
        for (const [brother, late] of [[this.big, 0], [this.little, 0.07]] as const) {
            gsap.delayedCall(late, () => brother.callOut(isGreeting ? [0.28, 0.14, 0.22] : [0.34]));
        }
    }

    /** Stop it at once, as the time has changed. */
    endParty(): void {
        if (!this.isPartying) return;
        this.isPartying = false;
        if (this.visible) this.replan(timeline => {
            for (const brother of this.brothers) brother.hide(timeline, 0);
        });
    }

    private planParty(timeline: gsap.core.Timeline, toMidnight: number, until: number): void {
        const both = [this.lower, this.upper];
        this.fadeTo(timeline, 1, 0.01, 0);
        for (const { strength } of this.dropped) timeline.to(strength, { value: 0, duration: 0.3 }, 0);
        both.forEach((brother, i) => {
            const { pose } = brother;
            const quick = toMidnight < 9 || pose.rise > 0.3;
            const at = quick ? 0 : 0.1 + i * 1.1;
            if (quick) {
                timeline.to(pose, { leftGrip: 1, rightGrip: 1, dropGrip: 0, laugh: 0, closed: 0, duration: 0.25 }, 0);
                timeline.to(pose, { rise: 1, lantern: 1, duration: 0.7, ease: 'back.out(1.2)' }, 0.1);
            } else timeline.to(pose, { rise: 1, duration: 0.8, ease: 'sine.inOut' }, brother.climb(timeline, at) + 0.1);
        });
        const midnight = Math.max(0, toMidnight);
        const lookAtClock = (brother: Woodsman, at: number) => brother.look(timeline, at, -0.85, brother == this.upper ? -0.55 : -0.3);
        if (toMidnight > 14) {
            // they are looking forward to it
            this.lookAtBrother(timeline, this.lower, midnight - 13.4);
            this.lookAtBrother(timeline, this.upper, midnight - 13);
            for (const brother of both) brother.laugh(timeline, midnight - 12.6, 1);
        }
        // they count along with the clock, and look at us now and then
        for (let count = Math.min(11, Math.floor(midnight)); count > 0; count--) {
            both.forEach((brother, i) => {
                const at = midnight - count + 0.45 + i * 0.12;
                if (count % 4 == 2 * i % 4) brother.look(timeline, at, 0, 0);
                else if (count == 11 || count % 4 == (2 * i + 2) % 4) lookAtClock(brother, at);
                if (count % 4 == 3 - i) brother.blink(timeline, at + 0.2);
            });
        }
        for (const brother of both) {
            brother.look(timeline, midnight, 0, 0);
            timeline.to(brother.pose, { rise: 1.08, duration: 0.3, ease: 'back.out(2)' }, midnight);
            if (!prefersCalm.matches) timeline.to(brother.pose, { tilt: 0.1, duration: 0.22, repeat: 5, yoyo: true, ease: 'sine.inOut' }, midnight + 1.2);
        }
        // then they watch the sky, and laugh about it with each other
        const end = midnight + until - Math.max(0, -toMidnight);
        both.forEach((brother, i) => {
            let at = midnight + 1.7 + i * 0.4;
            for (let turn = i; at < end - 3.5; turn++) {
                if (turn % 4 == 3) {
                    this.lookAtBrother(timeline, brother, at);
                    brother.laugh(timeline, at + 0.6, random(0.9, 1.5));
                } else {
                    brother.look(timeline, at, [-0.9, 0.35, -0.5, 0.8][(turn + i) % 4], 1);
                    if (turn % 4 == 1) brother.laugh(timeline, at + 0.7, random(0.7, 1.2));
                    else brother.blink(timeline, at + 1.1);
                }
                at += random(2.1, 2.9);
            }
            brother.look(timeline, end - 1.8, 0, 0);
            brother.hide(timeline, end + i * 0.7);
        });
        timeline.call(() => { this.isPartying = false; }, undefined, end + 3);
    }

    /** Where those who are out right now have their heads, in the scene. */
    get places(): { place: Vector3, brother: Woodsman }[] {
        return this.visible ? this.brothers.filter(({ isOut }) => isOut).map(brother => ({ place: brother.place, brother })) : [];
    }

    /** All the places in the scene where they show up during this visit. */
    get visitedPlaces(): Vector3[] {
        return this.spots;
    }

    private get brothers(): Woodsman[] {
        return this.isFar ? [this.farBig, this.farLittle] : [this.big, this.little];
    }

    /** Hide at once, as when someone comes too close to one of them. The other one is a moment slower. */
    duck(shyOne: Woodsman): void {
        if (!this.visible || this.isDucking || this.isPartying || this.isOpening) return;
        this.isDucking = true;
        this.onHush?.();
        this.replan(timeline => {
            for (const brother of this.brothers) brother.duck(timeline, brother == shyOne ? 0 : 0.25);
            for (const { strength } of this.dropped) timeline.to(strength, { value: 0, duration: 0.3 }, 0);
        });
    }

    leave(): void {
        this.isOpening = false;
        this.onHush?.();
        super.leave();
    }

    /** Whether they are at the branch, rather than among the far trees. */
    get isInOldTree(): boolean {
        return this.visible && !this.isFar;
    }

    protected plan(timeline: gsap.core.Timeline): void {
        const scene = this.getScene();
        const { isCalled } = this;
        this.isCalled = false;
        this.isDucking = false;
        this.isFar = scene.trunks.length > 0 && (!scene.canClimb || (isCalled ? !this.wasFar : Math.random() < FAR_SHARE));
        if (isCalled) this.wasFar = this.isFar;
        this.isNight = scene.isNight;
        this.isQuiet = scene.isNight && !isCalled && Math.random() < QUIET_NIGHTS;
        for (const brother of [this.big, this.little, this.farBig, this.farLittle]) brother.prepare(scene);
        for (const { strength } of this.dropped) strength.value = 0;
        this.fadeTo(timeline, 1, 0.01, 0);
        if (this.isFar) {
            this.planFar(timeline, scene.trunks);
            return;
        }

        [this.upper, this.lower] = Math.random() < 0.5 ? [this.little, this.big] : [this.big, this.little];
        this.upper.climbInto(UPPER_FORK);
        this.lower.climbInto(LOWER_FORK);
        this.spots = [this.upper.place, this.lower.place];
        for (const one of this.dropped) {
            one.leaf.visible = !scene.isSnowy;
            one.snow.visible = scene.isSnowy;
            one.fall = one.off = one.away = 0;
            if (scene.isSnowy) one.color.set(0xffffff);
            else one.color.copy(scene.leafColor());
        }
        if (isCalled || Math.random() < BOTH_SHARE) this.planBoth(timeline, isCalled || Math.random() < GAME_SHARE);
        else this.planOne(timeline, Math.random() < 0.5 ? this.big : this.little);
    }

    /** They peek out from behind the far trees. */
    private planFar(timeline: gsap.core.Timeline, trunks: Trunk[]): void {
        const brothers = Math.random() < 0.5 ? [this.farBig, this.farLittle] : [this.farLittle, this.farBig];
        const hideouts = [...trunks].sort(() => Math.random() - 0.5).map((trunk): Hideout => ({ trunk, side: Math.random() < 0.5 ? -1 : 1 }));
        this.spots = [];
        if (hideouts.length > 1 && Math.random() < 0.5) this.playHideAndSeek(timeline, brothers, hideouts);
        else this.meetAroundTree(timeline, brothers, hideouts[0].trunk);
    }

    /** One of them peeks out here and there, and then his brother joins him from behind another tree. */
    private playHideAndSeek(timeline: gsap.core.Timeline, [one, other]: Woodsman[], hideouts: Hideout[]): void {
        const goTo = (brother: Woodsman, hideout: Hideout) => {
            brother.hideBehind(hideout);
            this.spots.push(brother.place);
        };
        const [first, second] = hideouts;
        goTo(one, second);
        goTo(other, first);
        goTo(one, first);
        let at = one.lookAround(timeline, one.climb(timeline, 0.1) + 0.2);
        at = one.slipAway(timeline, at + 0.3);
        // to the next tree, unseen
        timeline.call(() => one.hideBehind(second), null, at + 0.2);
        at = one.popOut(timeline, at + 1.4);
        one.laugh(timeline, at + 0.7, 1);
        one.blink(timeline, at + 2);

        // his brother has taken the first tree by now, and they find each other
        at = other.popOut(timeline, at + 2.4);
        other.blink(timeline, at + 0.6);
        const towards = Math.sign(second.trunk.middleAt(0) - first.trunk.middleAt(0));
        other.look(timeline, at + 1, towards, 0);
        one.look(timeline, at + 1.6, -towards, 0);
        for (const brother of [one, other]) brother.laugh(timeline, at + 2.3 + random(0, 0.3), 1.6);
        at += 4.5;
        for (const brother of [one, other]) {
            brother.look(timeline, at, 0, 0);
            brother.blink(timeline, at + random(0.8, 1.2));
        }
        other.hide(timeline, at + 1.8);
        one.hide(timeline, at + random(2.6, 3.4));
    }

    /** They lean out on both sides of the same tree, and find each other. */
    private meetAroundTree(timeline: gsap.core.Timeline, brothers: Woodsman[], trunk: Trunk): void {
        const firstSide = Math.random() < 0.5 ? -1 : 1;
        const sides = [firstSide, -firstSide];
        brothers.forEach((brother, i) => {
            brother.hideBehind({ trunk, side: sides[i] });
            this.spots.push(brother.place);
        });
        const [one, other] = brothers;
        one.lookAround(timeline, one.climb(timeline, 0.1) + 0.2);
        let at = other.climb(timeline, 4.2) + 0.2;
        // both look the wrong way first
        brothers.forEach((brother, i) => brother.look(timeline, at + 0.2 * i, sides[i], 0));
        at += 1.6;
        // the little one looks up, and the big one down
        const lookAtOther = (i: number, when: number) => brothers[i].look(timeline, when, -sides[i], brothers[i].isLittle ? 0.5 : -0.5);
        lookAtOther(1, at);
        lookAtOther(0, at + 0.7);
        for (const brother of brothers) {
            timeline.to(brother.pose, { rise: 1.12, duration: 0.5, ease: 'back.out(1.5)' }, at + 1.3);
            brother.laugh(timeline, at + 1.5 + random(0, 0.3), 1.8);
        }
        at += 4;
        brothers.forEach((brother, i) => {
            brother.look(timeline, at + 0.3 * i, 0, 0);
            brother.blink(timeline, at + 1.2 + 0.4 * i);
        });
        at += random(2.4, 3.2);
        other.hide(timeline, at);
        one.hide(timeline, at + random(0.5, 1.2));
    }

    private planOne(timeline: gsap.core.Timeline, brother: Woodsman): void {
        const up = brother.climb(timeline, 0.1);
        brother.hide(timeline, brother.greet(timeline, brother.lookAround(timeline, up + 0.3)));
    }

    private planBoth(timeline: gsap.core.Timeline, play: boolean): void {
        const { lower, upper } = this;
        // one is up first and looks around, while the other one comes out
        const [first, second] = Math.random() < 0.6 ? [lower, upper] : [upper, lower];
        first.lookAround(timeline, first.climb(timeline, 0.1) + 0.2);
        let at = second.climb(timeline, 4.8) + 0.2;

        // the second one looks for his brother, who notices. Then they smile at each other
        this.lookAtBrother(timeline, second, at);
        this.lookAtBrother(timeline, first, at + 0.9);
        first.blink(timeline, at + 1.9);
        for (const brother of [lower, upper]) {
            timeline.to(brother.pose, { rise: 1, duration: 0.6, ease: 'sine.inOut' }, at + 1.6);
            brother.laugh(timeline, at + 2.3 + random(0, 0.3), 1.2);
        }
        at += 4.4;

        if (play) at = this.dropLeaves(timeline, at);

        // a look at the viewer, and one more at each other
        lower.look(timeline, at, 0, 0);
        upper.look(timeline, at + 0.3, 0, 0);
        lower.blink(timeline, at + 1.3);
        upper.blink(timeline, at + 1.7);
        at += random(2.2, 3);
        this.lookAtBrother(timeline, upper, at);
        this.lookAtBrother(timeline, lower, at + 0.4);
        at += random(1.8, 2.4);
        const [leaves, stays] = Math.random() < 0.5 ? [upper, lower] : [lower, upper];
        leaves.hide(timeline, at);
        stays.look(timeline, at + 2.2, 0, 0);
        stays.blink(timeline, at + 3);
        stays.hide(timeline, at + 3.5);
    }

    /** @returns the time when both have laughed about it */
    private dropLeaves(timeline: gsap.core.Timeline, at: number): number {
        const { lower, upper } = this;
        // the lower one looks away, and the upper one takes his hand off the trunk
        lower.look(timeline, at, -0.7, 0);
        timeline.to(upper.pose, { rightGrip: 0, duration: 0.2 }, at + 0.5);
        timeline.to(upper.pose, { dropGrip: 1, duration: 0.3, ease: 'back.out(2)' }, at + 0.9);
        const drop = at + 1.5;
        let landed = drop;
        this.dropped.forEach((one, i) => {
            const start = drop + i * 0.17;
            const duration = one.snow.visible ? random(0.7, 0.85) : random(1.3, 1.6);
            Object.assign(one, { swing: random(0.25, 0.6) * (i % 2 ? 1 : -1), spin: random(-3, 3), start: random(0, 6) });
            timeline.to(one.strength, { value: 1, duration: 0.12 }, start);
            timeline.to(one, { fall: 1, duration, ease: one.snow.visible ? 'power1.in' : 'sine.in' }, start);
            landed = Math.max(landed, start + duration);
        });

        // the first ones land: he blinks, looks up and sees who it was
        const surprise = landed - 0.5;
        lower.blink(timeline, surprise);
        lower.look(timeline, surprise + 0.1, 0, 0);
        lower.blink(timeline, surprise + 0.6);
        upper.laugh(timeline, surprise + 0.2, 2.6);
        this.lookAtBrother(timeline, lower, surprise + 1);
        lower.laugh(timeline, surprise + 1.7, 1.6);

        // then he shakes his head, and they fall off
        const shake = surprise + 3.4;
        lower.look(timeline, shake - 0.3, 0, 0);
        timeline.to(lower.pose, { tilt: 0.17, duration: 0.09, repeat: 7, yoyo: true, ease: 'sine.inOut' }, shake + 0.45);
        for (const one of this.dropped) {
            const start = shake + random(0.5, 0.9);
            const duration = random(1.1, 1.5);
            timeline.to(one, { off: 1, duration, ease: 'sine.in' }, start);
            timeline.to(one.strength, { value: 0, duration: 0.4 }, start + duration - 0.4);
        }
        timeline.to(upper.pose, { dropGrip: 0, duration: 0.2 }, shake);
        timeline.to(upper.pose, { rightGrip: 1, duration: 0.3, ease: 'back.out(2)' }, shake + 0.4);
        lower.laugh(timeline, shake + 1.3, 0.9);
        return shake + 2.6;
    }

    private lookAtBrother(timeline: gsap.core.Timeline, one: Woodsman, at: number): void {
        const up = one == this.lower;
        one.look(timeline, at, up ? 0.25 : -0.3, up ? 1 : -1);
    }

    protected movePose(seconds: number): void {
        const { lower } = this;
        for (const brother of this.brothers) brother.move(seconds);
        if (this.isFar) return;
        const handY = UPPER_FORK.limbTop(DROP_HAND_X).y + DROP_FROM_Y;
        this.dropped.forEach(({ leaf, snow, light, color, strength, fall, off, away, swing, spin, start }, i) => {
            if (!strength.value) return;
            // what lies on his hair moves along with his head
            const [landedX, landedY] = LANDED[i];
            const { x, y } = lower.head.localToWorld(leaf.position.clone().set(landedX, landedY, 0));
            const side = landedX < 0 ? -1 : 1;
            for (const mesh of [leaf, snow]) {
                mesh.position.set(
                    ThreeMath.lerp(DROP_HAND_X, x, fall) + swing * Math.sin(fall * 9) * (1 - fall) * (snow.visible ? 0.3 : 1.4) + side * 2.2 * Math.sqrt(off),
                    ThreeMath.lerp(handY, y, fall) - SHAKEN_OFF * off, 0);
                mesh.rotation.z = start + spin * (fall + off) + 9 * away;
                mesh.scale.setScalar(1 + 0.5 * away);
                if (away > 0) {
                    // it is carried up a little, and dips on the way
                    const to = this.worldToLocal(BLOWN_AWAY_TO.clone());
                    mesh.position.lerp(to, away);
                    mesh.position.y += 3 * Math.sin(Math.PI * away) + 0.9 * Math.sin(away * 4 * Math.PI) * (1 - away);
                }
            }
            light.value.copy(color).multiply(lower.light.value);
        });
    }
}
