import {
    CatmullRomCurve3, Color, ConeGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera,
    SphereGeometry, Vector3
} from "./three-component";
import { LeafFall } from "./leaf-fall";
import { MathUtils } from "./util";
import { createStrands, Strand } from "./vine-strands";
import { VineTube } from "./vine-tube";
import { Birdsong } from "./wood-sound";
import { gsap } from "gsap";


const SIZE = 1.2;                         // the body below is about 4 units long, with its tail
const FLY_SPEED = 11;                     // units per second
const BRAKE_SECS = 1.6;                   // to slow down before it lands
const SPRING_SECS = 0.5;                  // to get up to speed when it leaves
const MAX_EDGE = 90;                      // it comes from no farther than this, however far the view reaches

const PERCH_ANGLES = [0.33, 0.67];        // the part of the ring it sits on, in half turns from the right
const PERCH_DEPTH = 1.1;                  // in front of the middle of the ring
const LANDING_LEAFS = [3, 6];             // leafs that shake loose when it lands
const HOP_LEAF_CHANCE = 0.3;
const STARTLED_LEAFS = 5;
const HUSH_CALL_CHANCE = 0.3;             // that it calls in its turn to sing, while the birds are silent
const SHAKE_REACH = 2;                    // how far from its feet leafs shake loose

const PERCH_PITCH = 0.7;                  // how upright it sits, in radians
const FLY_PITCH = 0.08;
const PERCH_HEIGHT = 1.05;                // from its feet to the middle of its body
const FACING_VIEWER = 0.35;               // how far it sits turned to the viewer

// Points along the body from rump to neck, as [x, y, radius]. It faces right, lying flat.
const SPINE = [
    [-1.2, 0.05, 0.1], [-0.75, 0.02, 0.36], [-0.2, -0.04, 0.58], [0.4, -0.02, 0.6],
    [0.85, 0.12, 0.46], [1.15, 0.24, 0.28]
];
const HEAD_SPINE = [
    [-0.5, -0.02, 0.14], [-0.28, 0.1, 0.38], [0, 0.14, 0.45], [0.26, 0.1, 0.36], [0.46, 0.04, 0.16]
];
const ARM_LENGTH = 0.75;                  // from the shoulder to the bend of the wing

const hsl = (hue: number[], saturation: number[], light: number[]) => () => new Color().setHSL(
    MathUtils.random(hue[0], hue[1]) % 1, MathUtils.random(saturation[0], saturation[1]),
    MathUtils.random(light[0], light[1]));
const STRAND = 0.05;                      // half the thickness of the vines of its body
const CORE = 0.72;                        // size of the shadow inside the head, which shows in the gaps
const SHADOW = new Color(0xa32a22);
const thinVine = hsl([0.95, 1.06], [0.7, 0.9], [0.3, 0.5]);
const redVine = hsl([0.95, 1.07], [0.75, 0.95], [0.38, 0.62]);
const wingVine = hsl([0.95, 1.05], [0.7, 0.9], [0.38, 0.56]);
const greenVine = hsl([0.24, 0.34], [0.5, 0.75], [0.28, 0.4]);
const legVine = hsl([0.03, 0.08], [0.4, 0.6], [0.15, 0.3]);

type Wing = { side: number, shoulder: Group, wrist: Group, feathers: Feather[] };

/** A feather, turned from pointing along the wing (0) to backwards (PI / 2). */
type Feather = { leaf: Group, spread: number, folded: number, base: number };

const { sin, cos, PI } = Math;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const randomIn = ([min, max]: number[]) => MathUtils.random(min, max);


/** Eases a flight: gather speed at the start, keep it, and slow down at the end. */
const flyEase = (gather: number, brake: number) => (progress: number) => {
    const speed = 1 / (1 - gather / 2 - brake / 2);
    if (progress < gather) return speed * progress * progress / (2 * gather);
    if (progress > 1 - brake) return 1 - speed * (1 - progress) ** 2 / (2 * brake);
    return speed * (progress - gather / 2);
};


/**
 * A red bird of vines, with feathers of bent vines, that perches on top of the clock for a while.
 *
 * @remarks
 * Its parts are stiff and only turn, so it takes little work to draw. GSAP timelines move the
 * numbers in `pose`, and update() turns the parts to match. On its perch one timeline follows
 * another, each a random thing to do, until it is time to leave or something startles it.
 */
export class Bird extends Group {

    /** Called when it starts to sing, or calls. */
    onSing?: () => void;

    /** Called when it beats its wings hard, to land or take off. */
    onFlutter?: () => void;

    private pose = {
        yaw: 0,             // 0 faces right, -PI left, and -PI / 2 the viewer
        pitch: PERCH_PITCH,
        crouch: 0,
        lift: 0,            // height above the perch during a hop
        headYaw: 0,         // turns the head to the viewer, or away below 0
        headPitch: 0,       // turns it up
        headTilt: 0,
        nibble: 0,          // 1 is preening
        tail: 0,            // turns the tail up
        fluff: 0,           // 1 is fluffed up
        spread: 0,          // of the wings. 0 is folded
        flap: 0,            // how far they beat
        rate: 5,            // beats per second
        glide: 0,           // 1 holds the wings still now and then
        tuck: 0             // 1 has the legs drawn up
    };
    private state: 'away' | 'flying' | 'perched' | 'leaving' = 'away';
    private timeline = gsap.timeline();
    private flight = { path: new CatmullRomCurve3([new Vector3(), new Vector3(1, 0, 0)]), progress: 0 };
    private perchAngle = 0;
    private leaveAt = 0;
    private onLeft?: () => void;
    private plans = new Array<() => void>();
    private watching = false;
    private age = 0;
    private beat = 0;
    private bank = 0;
    private blinkAt = 0;

    private torso = new Group();
    private neck = new Group();     // keeps the head level
    private head = new Group();
    private tail = new Group();
    private beak: Mesh[];
    private eyes: Group[];
    private wings: Wing[];
    private legs: { side: number, limb: VineTube, toes: VineTube }[];

    /**
     * @param perchRadius - of the ring it sits on, around the middle of the scene
     * @param leafFall - leafs shake loose where it lands
     * @param camera - it comes and goes outside of this camera's view
     * @param secondHandTip - what it watches at times
     * @param perchSecs - picks how long it stays
     * @param birdsong - tells how the birds sing at the moment
     */
    constructor(private perchRadius: number, private leafFall: LeafFall, private camera: PerspectiveCamera,
        private secondHandTip: () => Vector3, private perchSecs: () => number,
        private birdsong: () => Birdsong) {
        super();
        this.rotation.order = 'YXZ';
        this.torso.rotation.order = 'ZYX';
        this.head.rotation.order = 'YZX';
        this.scale.setScalar(SIZE);
        this.visible = false;

        this.torso.add(createWeave(SPINE, 22, 3), this.neck, this.tail);
        this.neck.position.set(1.02, 0.42, 0);
        this.neck.add(this.head);
        this.head.add(createWeave(HEAD_SPINE, 13, 0, true));
        this.tail.position.set(-1.05, 0.05, 0);

        for (const turn of [-0.2, -0.07, 0.07, 0.2]) {
            const leaf = createFeather(1.75, 0.17);
            leaf.rotation.z = turn;
            leaf.position.z = turn * 0.3;   // apart, so they do not flicker
            this.tail.add(leaf);
        }
        // a crest of vines, one of them a loose tendril
        [[0.75, -0.75], [0.62, -0.45], [0.45, -0.15]].forEach(([length, turn], i) => {
            const leaf = createFeather(length, 0.13);
            leaf.position.set(0.12 - 0.14 * i, 0.42, 0.02 * (i - 1));
            leaf.rotation.z = turn;
            this.head.add(leaf);
        });
        this.head.add(createTendril(new Vector3(-0.1, 0.5, 0), 2.5, 0.75));
        this.torso.add(createTendril(new Vector3(-0.8, 0.3, 0.15), 2.6, 0.95));

        const ball = (radius: number, color: number) =>
            new Mesh(new SphereGeometry(radius, 16, 12), new MeshBasicMaterial({ color }));
        const mask = ball(0.27, 0x3a1518);
        mask.position.set(0.32, 0.03, 0);
        mask.scale.set(0.8, 0.9, 1.05);
        this.head.add(mask);
        this.eyes = [1, -1].map(side => {
            const eye = new Group();
            const glint = ball(0.045, 0xffffff);
            glint.position.set(0.04, 0.05, side * 0.1);
            eye.add(ball(0.12, 0x1d1420), glint);
            eye.position.set(0.14, 0.24, side * 0.43);
            return eye;
        });
        this.head.add(...this.eyes);
        this.beak = [0xf2a02c, 0xd9801c].map((color, i) => {
            const half = new Mesh(new ConeGeometry(i ? 0.11 : 0.15, i ? 0.36 : 0.46, 10),
                new MeshBasicMaterial({ color }));
            half.geometry.rotateZ(-PI / 2).translate(0.2, 0, 0);
            half.position.set(0.45, i ? -0.06 : 0.04, 0);
            return half;
        });
        this.head.add(...this.beak);

        this.wings = [1, -1].map(side => this.createWing(side));
        this.legs = [1, -1].map(side => {
            const limb = new VineTube({ vines: 5, stations: 6, vineColor: legVine, fill: new Color(0x6b4226) });
            const toes = new VineTube({ vines: 5, stations: 4, vineColor: legVine, fill: new Color(0x6b4226) });
            this.add(limb, toes);
            return { side, limb, toes };
        });
        this.add(this.torso);
    }

    /** A wing lies in its own xy plane: y runs along it and -x points back. */
    private createWing(side: number): Wing {
        const shoulder = new Group();
        const wrist = new Group();
        shoulder.position.set(0.6, 0.18, side * 0.42);
        shoulder.add(wrist);
        this.torso.add(shoulder);

        const feathers = new Array<Feather>();
        const addFeather = (parent: Group, length: number, spread: number, folded: number, base: number) => {
            const leaf = createFeather(length, 0.2);
            // each a little under the last
            leaf.position.z = -0.025 * feathers.length * side;
            parent.add(leaf);
            feathers.push({ leaf, spread, folded, base });
        };
        for (let i = 0; i < 4; i++) addFeather(shoulder, 1.15 + 0.07 * i, 1.6 - 0.14 * i, 1.72 - 0.07 * i, i / 4);
        for (let i = 0; i < 5; i++) addFeather(wrist, 1.5 + 0.06 * i, 1.12 - 0.27 * i, 1.62 - 0.04 * i, 0);
        return { side, shoulder, wrist, feathers };
    }

    /** Start a visit, unless one is going on. Calls onLeft when it has left. */
    visit(onLeft?: () => void): void {
        if (this.state != 'away') return;
        this.onLeft = onLeft;
        this.perchAngle = PI * randomIn(PERCH_ANGLES);
        const perch = this.perchAt(this.perchAngle);
        const side = MathUtils.flipCoin() ? 1 : -1;     // where it comes from

        // swoop in, dip a little below the perch and flutter up to it
        const start = new Vector3(side * this.edge(), MathUtils.random(6, 17), MathUtils.random(2, 5));
        const between = start.clone().lerp(perch, 0.5).add(
            new Vector3(0, MathUtils.random(-1, 4), MathUtils.random(1, 3)));
        this.position.copy(start);
        Object.assign(this.pose, {
            yaw: side > 0 ? -PI : 0, pitch: FLY_PITCH, crouch: 0, lift: 0, headYaw: 0, headPitch: 0, headTilt: 0,
            nibble: 0, tail: 0, fluff: 0, spread: 1, flap: 1, rate: 4.5, glide: 1, tuck: 1
        });
        const seconds = this.fly([
            start, between,
            perch.clone().add(new Vector3(side * 5, MathUtils.random(0, 1.5), 2)),
            perch.clone().add(new Vector3(side * 1.6, 0.7, 0.6)), perch
        ], 0, BRAKE_SECS);

        const pose = this.pose;
        const flutter = seconds - 1.2;
        this.timeline
            .to(pose, { glide: 0, rate: 8, pitch: 0.95, tail: -0.35, duration: 0.6 }, flutter)
            .call(() => this.onFlutter?.(), null, flutter)
            .to(pose, { tuck: 0, duration: 0.4 }, seconds - 0.6)
            .call(() => this.land(), null, seconds);
    }

    /** Scare it off its perch. */
    startle(): void {
        if (this.state == 'perched') this.leave(true);
    }

    /** Move the bird. Call before each frame with the seconds since the last one. */
    update(seconds: number): void {
        if (this.state == 'away') return;
        seconds = Math.min(seconds, 0.1); // the page may have been hidden
        this.age += seconds;
        if (this.state == 'flying') this.followPath(seconds);
        else this.position.copy(this.perchAt(this.perchAngle)).y += this.pose.lift;
        if (this.watching) this.watch(seconds);
        this.movePose(seconds);
    }

    private perchAt(angle: number): Vector3 {
        return new Vector3(this.perchRadius * cos(angle), this.perchRadius * sin(angle), PERCH_DEPTH);
    }

    /** How far to the side all of it is out of view. */
    private edge(): number {
        const halfWidth = this.camera.position.length() * this.camera.aspect * Math.tan(this.camera.fov * PI / 360);
        return Math.min(MAX_EDGE, Math.max(20, halfWidth) + 5);
    }

    /** 1 faces right, -1 left. */
    private facing(): number {
        return cos(this.pose.yaw) >= 0 ? 1 : -1;
    }

    private yawFor(facing: number): number {
        return facing > 0 ? -FACING_VIEWER : FACING_VIEWER - PI;
    }

    /** Start a new timeline with a flight along these points. Returns the seconds it takes. */
    private fly(points: Vector3[], gatherSecs: number, brakeSecs: number): number {
        this.state = 'flying';
        this.visible = true;
        this.flight.path = new CatmullRomCurve3(points, false, 'centripetal');
        this.flight.progress = 0;
        const seconds = this.flight.path.getLength() / FLY_SPEED + (gatherSecs + brakeSecs) / 2;
        this.timeline.kill();
        this.timeline = gsap.timeline();
        this.timeline.to(this.flight, {
            progress: 1, duration: seconds, ease: flyEase(gatherSecs / seconds, brakeSecs / seconds)
        }, 0);
        return seconds;
    }

    /** Head the way it flies, and lean into the turns. */
    private followPath(seconds: number): void {
        const { path, progress } = this.flight;
        path.getPointAt(progress, this.position);
        const heading = path.getTangentAt(progress);
        const target = Math.atan2(-heading.z, heading.x);
        const turn = Math.atan2(sin(target - this.pose.yaw), cos(target - this.pose.yaw));
        const follow = 1 - Math.exp(-7 * seconds);
        this.pose.yaw += turn * follow;
        this.bank += (clamp(turn, -0.7, 0.7) - this.bank) * follow;
    }

    private land(): void {
        const { pose } = this;
        this.state = 'perched';
        this.leaveAt = this.age + this.perchSecs();
        this.plans = [];
        // keep between -PI and 0, so that it turns around by way of the viewer
        const turns = Math.round((pose.yaw + PI / 2) / (2 * PI));
        pose.yaw -= turns * 2 * PI;
        this.leafFall.shake(this.position, SHAKE_REACH, Math.round(randomIn(LANDING_LEAFS)));

        // catch its balance, then fold the wings
        this.timeline = gsap.timeline({ onComplete: () => this.next() });
        this.timeline
            .to(pose, { crouch: 0.35, pitch: 0.4, duration: 0.14, ease: 'power2.out' }, 0)
            .to(pose, { yaw: this.yawFor(this.facing()), duration: 0.4 }, 0)
            .to(pose, { tail: 0.5, duration: 0.18 }, 0.05)
            .to(pose, { flap: 0.3, duration: 0.3 }, 0)
            .to(pose, { crouch: 0, pitch: PERCH_PITCH, duration: 0.5, ease: 'back.out(2)' }, 0.18)
            .to(pose, { tail: 0, duration: 0.5, ease: 'back.out(2)' }, 0.25)
            .to(pose, { spread: 0, flap: 0, duration: 0.4, ease: 'power2.inOut' }, 0.3);
    }

    /** Pick the next thing to do on the perch. It does each once before it repeats one. */
    private next(): void {
        if (this.age >= this.leaveAt) {
            this.leave(false);
            return;
        }
        if (!this.plans.length) {
            this.plans = [this.lookAround, this.lookAround, this.hopAlong, this.hopAlong, this.sing, this.preen, this.watchHand]
                .map(plan => ({ plan, order: Math.random() }))
                .sort((a, b) => a.order - b.order)
                .map(({ plan }) => plan);
        }
        this.timeline = gsap.timeline({ delay: MathUtils.random(0.3, 1.8), onComplete: () => this.next() });
        this.plans.pop().call(this);
    }

    /** Turn the head in quick jerks, as birds do. */
    private lookAround(): void {
        const { pose, timeline } = this;
        const looks = Math.round(MathUtils.random(2, 5));
        for (let i = 0; i < looks; i++) {
            timeline.to(pose, {
                headYaw: MathUtils.random(-0.8, 1.5), headPitch: MathUtils.random(-0.3, 0.35),
                headTilt: MathUtils.random(-0.5, 0.5), duration: 0.12, ease: 'power2.out'
            }, i ? `+=${MathUtils.random(0.4, 1.5)}` : 0);
        }
        this.flickTail();
        timeline.to(pose, { headYaw: 0, headPitch: 0, headTilt: 0, duration: 0.15 }, '+=0.6');
    }

    /** Lift the head and chirp twice, or call just once when the birds do not sing. */
    private sing(): void {
        const { pose, timeline } = this;
        const birdsong = this.birdsong();
        if (birdsong == 'hush' && Math.random() > HUSH_CALL_CHANCE) {
            this.lookAround();
            return;
        }
        const sings = birdsong == 'song';
        const beats = sings ? 7 : 1; // it opens and shuts its beak
        const lowerBeak = this.beak[1].rotation;
        timeline.to(pose, { headPitch: 0.35, headYaw: 0.4, duration: 0.2, ease: 'power2.out' }, 0);
        for (const at of sings ? [0.2, 1.8] : [0.2]) {
            timeline.call(() => this.onSing?.(), null, at)
                .to(lowerBeak, { z: -0.4, duration: 0.09, repeat: beats, yoyo: true, ease: 'sine.inOut' }, at)
                .to(pose, { tail: 0.2, duration: 0.09, repeat: beats, yoyo: true, ease: 'sine.inOut' }, at);
        }
        timeline.to(pose, { headPitch: 0, headYaw: 0, duration: 0.2 }, sings ? 2.9 : 1);
    }

    private flickTail(): void {
        this.timeline.to(this.pose, { tail: 0.45, duration: 0.09, repeat: 3, yoyo: true, ease: 'sine.inOut' }, '+=0.2');
    }

    /** Hop a few times along the ring, towards the middle if it is near the end of its part. */
    private hopAlong(): void {
        const middle = PI / 2;
        const room = PI * (PERCH_ANGLES[1] - PERCH_ANGLES[0]) / 2;
        const offCenter = (this.perchAngle - middle) / room;    // above 0 is to the left
        const facing = Math.random() < 0.5 + 0.5 * offCenter ? 1 : -1;
        if (facing != this.facing()) this.turnAround();
        const hops = Math.round(MathUtils.random(1, 4));
        let angle = this.perchAngle;
        for (let i = 0; i < hops; i++) {
            angle -= facing * MathUtils.random(0.07, 0.12);
            angle = clamp(angle, middle - room, middle + room);
            this.hop({ perchAngle: angle }, {}, 0.55);
        }
    }

    private turnAround(): void {
        this.hop({}, { yaw: this.yawFor(-this.facing()) }, 0.4);
    }

    /** Add a hop to the timeline that moves the bird, and its pose, to these values. */
    private hop(place: { perchAngle?: number }, turned: { yaw?: number }, height: number): void {
        const { pose, timeline } = this;
        const label = `hop${timeline.duration()}`;
        timeline.addLabel(label, '+=0.15')
            .to(pose, { crouch: 0.25, duration: 0.1 }, label)
            .to(pose, { crouch: 0, duration: 0.08 }, `${label}+=0.1`)
            .to(pose, { lift: height, duration: 0.14, repeat: 1, yoyo: true, ease: 'power2.out' }, `${label}+=0.12`)
            .to(pose, { spread: 0.3, flap: 0.5, duration: 0.14, repeat: 1, yoyo: true }, `${label}+=0.12`)
            .to(this, { ...place, duration: 0.28, ease: 'none' }, `${label}+=0.12`)
            .to(pose, { ...turned, duration: 0.28, ease: 'none' }, `${label}+=0.12`)
            .call(() => {
                if (Math.random() < HOP_LEAF_CHANCE) this.leafFall.shake(this.position, SHAKE_REACH, 1);
            }, null, `${label}+=0.4`)
            .to(pose, { crouch: 0.2, duration: 0.07, repeat: 1, yoyo: true }, `${label}+=0.4`);
    }

    /** Fluff up and comb the feathers of a wing. */
    private preen(): void {
        const { pose, timeline } = this;
        timeline.to(pose, { fluff: 1, headYaw: 2.3, headPitch: -0.55, headTilt: 0.3, duration: 0.35 }, 0)
            .to(pose, { spread: 0.14, duration: 0.4 }, 0.2);
        for (let i = 0; i < 3; i++) {
            timeline.to(pose, { nibble: 1, duration: 0.15 }, '+=0.15')
                .to(pose, { headPitch: MathUtils.random(-0.75, -0.35), headYaw: MathUtils.random(2.1, 2.6), duration: 0.9 })
                .to(pose, { nibble: 0, duration: 0.15 });
        }
        // shake it all back in place
        timeline.to(pose, { headYaw: 0, headPitch: 0, headTilt: 0, duration: 0.3 })
            .to(pose, { spread: 0.2, flap: 0.25, rate: 11, duration: 0.15 })
            .to(pose, { spread: 0, flap: 0, fluff: 0, duration: 0.3 }, '+=0.35');
    }

    /** Bend down and follow the second hand for a while. */
    private watchHand(): void {
        const { pose, timeline } = this;
        const side = this.secondHandTip().x > this.position.x ? 1 : -1;
        if (side != this.facing()) this.turnAround();
        timeline.to(pose, { pitch: 0.3, tail: 0.15, duration: 0.4 }, '+=0.1')
            .call(() => { this.watching = true; })
            .to(pose, { headTilt: 0.45, duration: 0.15 }, `+=${MathUtils.random(2, 4)}`)
            .to(pose, { headTilt: -0.3, duration: 0.15 }, `+=${MathUtils.random(1.5, 3)}`)
            .call(() => { this.watching = false; }, null, `+=${MathUtils.random(1, 3)}`)
            .to(pose, { pitch: PERCH_PITCH, tail: 0, headYaw: 0, headPitch: 0, headTilt: 0, duration: 0.3 });
    }

    private watch(seconds: number): void {
        const { pose } = this;
        const from = this.head.getWorldPosition(new Vector3());
        const to = this.secondHandTip().sub(from);
        // jerk after each tick of the hand
        const follow = 1 - Math.exp(-14 * seconds);
        const pitch = Math.atan2(to.y, Math.max(1.5, to.x * this.facing()));
        pose.headPitch += (Math.max(-0.8, pitch) - pose.headPitch) * follow;
        pose.headYaw += (0.5 - pose.headYaw) * follow;
    }

    private leave(startled: boolean): void {
        const { pose } = this;
        this.state = 'leaving';
        this.watching = false;
        this.beak[1].rotation.z = 0;
        this.leafFall.shake(this.position, SHAKE_REACH, startled ? STARTLED_LEAFS : 2);

        const side = MathUtils.flipCoin() ? 1 : -1;
        const ready = startled ? 0.1 : 0.35;
        const to = new Vector3(side * this.edge(), MathUtils.random(8, 18), MathUtils.random(2, 6));

        // look where to go and crouch, then spring up
        this.timeline.kill();
        this.timeline = gsap.timeline({
            onComplete: () => {
                const from = this.position.clone();
                const seconds = this.fly([
                    from, from.clone().add(new Vector3(side * 1.8, 2, 1)),
                    from.clone().lerp(to, 0.5).add(new Vector3(0, MathUtils.random(0, 3), 1)), to
                ], SPRING_SECS, 0);
                this.timeline
                    .to(pose, { tuck: 1, duration: 0.3 }, 0.1)
                    .to(pose, { pitch: FLY_PITCH, tail: 0, duration: 0.7 }, 0.1)
                    .to(pose, { rate: 4.5, glide: 1, duration: 0.8 }, 0.9)
                    .call(() => {
                        this.state = 'away';
                        this.visible = false;
                        if (this.onLeft) this.onLeft();
                    }, null, seconds);
            }
        });
        this.timeline
            .to(pose, {
                yaw: this.yawFor(side), headYaw: 0, headPitch: 0.2, headTilt: 0, nibble: 0, fluff: 0, lift: 0,
                duration: ready
            }, 0)
            .to(pose, { crouch: 0.4, pitch: 0.5, tail: 0.3, duration: ready }, 0)
            .set(pose, { rate: startled ? 9 : 7 }, ready)
            .call(() => this.onFlutter?.(), null, ready)
            .to(pose, { spread: 1, flap: 1.1, crouch: 0, duration: 0.12 }, ready);
    }

    /** Turn all the parts to match the pose. */
    private movePose(seconds: number): void {
        const { pose, age, torso, head } = this;
        const perched = this.state != 'flying';
        this.beat += pose.rate * 2 * PI * seconds;
        if (perched) this.bank *= Math.exp(-10 * seconds);

        // small birds beat their wings in bursts, and glide in between
        const gliding = pose.glide * clamp(3 * sin(age * 3.1) - 1.2, 0, 1);
        const flap = pose.flap * (1 - gliding);
        const breath = 0.012 * sin(age * 5);

        this.rotation.y = pose.yaw;
        torso.rotation.set(this.bank * (perched ? 1 : 0.8), 0, pose.pitch);
        torso.position.set(0.05, PERCH_HEIGHT - pose.crouch - (perched ? 0 : 0.16 * flap * sin(this.beat)), 0);
        const plump = 1 + breath + 0.13 * pose.fluff;
        torso.scale.set(1, plump, plump);

        // to the viewer is the other way when it faces left
        const near = -this.facing();
        this.neck.rotation.z = -pose.pitch;
        head.rotation.set(pose.headTilt, near * pose.headYaw, pose.headPitch + 0.1 * pose.nibble * sin(age * 34));
        this.beak[1].rotation.z = -0.25 * pose.nibble * (0.5 + 0.5 * sin(age * 34));

        if (age > this.blinkAt + 0.13) this.blinkAt = age + MathUtils.random(1.5, 5);
        for (const eye of this.eyes) eye.scale.y = age > this.blinkAt ? 0.15 : 1;

        this.tail.rotation.set(0.9 * near, 0, pose.tail - 0.12);
        const fan = 1 + 1.3 * pose.spread * (pose.pitch > 0.3 ? 1 : 0.4);
        this.tail.scale.set(1, fan, 1);

        for (const wing of this.wings) this.moveWing(wing, flap, gliding);
        for (const leg of this.legs) this.moveLeg(leg);
    }

    private moveWing({ side, shoulder, wrist, feathers }: Wing, flap: number, gliding: number): void {
        const { spread } = this.pose;
        // the wings close a little on the way up
        const open = spread * (1 - 0.3 * flap * Math.max(0, cos(this.beat)));
        const raised = 0.15 + 0.95 * flap * sin(this.beat) + 0.1 * gliding;
        // folded, a wing hangs down against the body
        const turn = mix(PI - 0.12, PI / 2 - raised, Math.min(1, spread * 1.4));
        shoulder.rotation.x = side * turn;
        wrist.position.y = ARM_LENGTH * open;
        // the tips lag behind
        wrist.rotation.x = -side * 0.55 * flap * sin(this.beat - 1.1) * open;
        for (const feather of feathers) {
            feather.leaf.rotation.z = mix(feather.folded, feather.spread, open) - PI / 2;
            feather.leaf.position.y = feather.base * ARM_LENGTH * open;
        }
    }

    private moveLeg({ side, limb, toes }: { side: number, limb: VineTube, toes: VineTube }): void {
        const { tuck } = this.pose;
        this.torso.updateMatrix();
        const hip = new Vector3(-0.15, -0.42, side * 0.22).applyMatrix4(this.torso.matrix);
        const tucked = new Vector3(-0.75, -0.62, side * 0.2).applyMatrix4(this.torso.matrix);
        const foot = new Vector3(0, 0.03, side * 0.22).lerp(tucked, tuck);
        const knee = hip.clone().lerp(foot, 0.5).add(new Vector3(-0.12, 0, 0));
        limb.bend([hip, knee, foot], [0.09, 0.06, 0.05]);
        toes.bend(
            [foot.clone().add(new Vector3(-0.16, -0.02, 0)), foot, foot.clone().add(new Vector3(0.3, -0.05, 0))],
            [0.03, 0.07, 0.03]);
    }
}

/** A body part woven from vines that wind around it both ways. You can see through the gaps, unless it is filled. */
function createWeave(spine: number[][], strands: number, greens: number, filled = false): Group {
    const weave = new Group();
    const points = spine.map(([x, y]) => new Vector3(x, y, 0));
    const radii = spine.map(([, , radius]) => radius);
    const surface = new VineTube({ vines: 14, stations: 28, vineColor: thinVine, wobble: 0.15 });
    surface.bend(points, radii);
    if (filled) {
        const core = new VineTube({ vines: 1, stations: 28, vineColor: () => SHADOW, fill: SHADOW });
        core.bend(points, radii.map(radius => radius * CORE));
        weave.add(core);
    }

    weave.add(surface, createStrands(Array.from({ length: strands }, (_, i): Strand => {
        const angle = 2 * PI * (i + MathUtils.random(-0.3, 0.3)) / strands;
        const twist = (i % 2 ? 1 : -1) * MathUtils.random(0.8, 2.6);
        const phase = MathUtils.random(0, 2 * PI);
        const color = i < greens ? greenVine : redVine;
        return {
            path: Array.from({ length: 14 }, (_, at) => {
                const share = at / 13;
                return surface.pointAt(share, angle + twist * share + 0.25 * sin(7 * share + phase),
                    0.97 + 0.07 * sin(9 * share + phase));
            }),
            radius: STRAND * MathUtils.random(0.75, 1.15),
            colors: [color(), color()]
        };
    })));
    return weave;
}

/** A feather that points to -x from its stem: a vine bent into the outline of a leaf, and its rib. */
function createFeather(length: number, halfWidth: number): Group {
    const feather = new Group();
    const edge = [[0, 0], [0.2, 0.6], [0.5, 1], [0.8, 0.65], [1, 0], [0.8, -0.65], [0.5, -1], [0.2, -0.6]];
    const uneven = () => MathUtils.random(-0.02, 0.02);
    feather.add(createStrands([
        {
            path: edge.map(([along, across]) =>
                new Vector3(-length * along + uneven(), halfWidth * across + uneven(), uneven())),
            radius: 0.032, colors: [wingVine(), wingVine()], closed: true
        },
        {
            path: [0, 0.35, 0.7, 1].map(along => new Vector3(-length * along, uneven(), uneven())),
            radius: 0.026, colors: [redVine(), wingVine()]
        }
    ]));
    return feather;
}

/** A loose green vine that curls up at its end. */
function createTendril(from: Vector3, angle: number, length: number): Mesh {
    const at = from.clone();
    const path = [from];
    const steps = 16;
    for (let i = 0; i < steps; i++) {
        // turns ever tighter
        const bend = angle - 9 * (i / steps) ** 2.2;
        at.add(new Vector3(cos(bend), sin(bend), 0.15).multiplyScalar(1.7 * length / steps * (1.3 - i / steps)));
        path.push(at.clone());
    }
    return createStrands([{ path, radius: 0.028, colors: [greenVine(), greenVine()] }]);
}
