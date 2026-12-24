import {
    Color, Group, LineDashedMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera, SphereGeometry,
    Sprite, SpriteMaterial, Texture, Vector3
} from "./three-component";
import { GROUND_HALF_WIDTH, LeafFall } from "./leaf-fall";
import { MathUtils, ThreeUtils } from "./util";
import { VineTube } from "./vine-tube";
import { gsap } from "gsap";


const WALK_SPEED = 3.4;                   // units per second
const WADE_SPEED = 2.8;                   // through the pile and away
const RAMP_SECS = 0.7;                    // to get going, and to stop
const STRIDE = 2.6;                       // how far it walks while each foot takes one step
const STANCE = 0.64;                      // the share of a step the foot is on the ground
const STEP_HEIGHT = 0.5;
const WADE_DEPTH = 0.5;                   // how deep it sinks into the pile, as a share of its height
const DEPTH = 0.7;                        // it walks a little in front of the middle of the pile

const DIG_SECS = 4.2;
const DIG_RATE = 1.9;                     // strokes per second of each paw
const DIG_LEAFS = 6;                      // leafs each stroke flicks up
const DIG_HEIGHT = 1.3;                   // it digs where the pile gets this tall

const TRAIL_LINES = 6;                    // the vines it walks on beside the ground

// Points along the body from tail to snout, as [x, y, radius]. It faces right, y = 0 is the ground.
const SPINE = [
    [-5.3, 0.75, 0.05], [-4.3, 1.05, 0.24], [-3.2, 1.75, 0.48], [-2.2, 2.45, 0.95],
    [-1.1, 2.8, 1.28], [0.1, 2.85, 1.25], [1.2, 2.6, 1.0], [2.1, 2.55, 0.68],
    [2.85, 2.5, 0.6], [3.6, 2.15, 0.42], [4.4, 1.75, 0.28], [5.1, 1.45, 0.23], [5.3, 1.37, 0.12]
];
const TAIL = 3;                           // the points before this one are the tail
const NECK = 7;                           // the points from here on turn with the neck
const HEAD = 8;                           // and from here on with the head
const spineShare = (point: number) => point / (SPINE.length - 1);

type Leg = {
    x: number, y: number, z: number,      // where it joins the body
    bones: [number, number],
    radii: number[],
    knee: number,                         // 1 bends forwards, -1 backwards
    step: number,                         // its place in the walk, 0 to 1
    front: boolean,
    limb: VineTube,
    claws: VineTube
};

const SKIN = new Color(0xe3bfae);
const FAR_SKIN = new Color(0xc79f91);
const EAR = new Color(0x8cc152);
const FAR_EAR = new Color(0x6d9d3e);

const hsl = (hue: number[], saturation: number[], light: number[]) => () => new Color().setHSL(
    MathUtils.random(hue[0], hue[1]) % 1, MathUtils.random(saturation[0], saturation[1]),
    MathUtils.random(light[0], light[1]));
const skinVine = hsl([0.7, 1.08], [0.35, 0.75], [0.25, 0.5]);
const earVine = hsl([0.24, 0.36], [0.6, 0.9], [0.2, 0.36]);
const clawVine = hsl([0.03, 0.08], [0.4, 0.5], [0.15, 0.25]);


/** Eases a walk of some seconds: get going, keep one speed, then stop. */
const walkEase = (seconds: number) => (progress: number) => {
    const ramp = Math.min(0.5, RAMP_SECS / seconds);
    const speed = 1 / (1 - ramp);
    if (progress < ramp) return speed * progress * progress / (2 * ramp);
    if (progress > 1 - ramp) return 1 - speed * (1 - progress) ** 2 / (2 * ramp);
    return speed * (progress - ramp / 2);
};


/**
 * An aardvark of vines that walks in, digs in the pile of leafs and walks out the other side.
 *
 * @remarks
 * A GSAP timeline moves the numbers in `pose` during a visit, and update() bends the body to
 * match. The steps follow the distance walked, so the feet never slide.
 */
export class Aardvark extends Group {

    private pose = {
        x: 0,               // of the body, along the way it walks. 0 is the middle of the pile
        neck: 0,            // these turn up from the resting pose, in radians
        head: 0,
        look: 0,            // turns the head to the viewer
        ears: 0,            // 1 is folded back
        twitch: 0,
        sniff: 0,           // 1 is sniffing
        dig: 0,             // 1 is digging
        blink: 0
    };
    private direction = 1;  // 1 walks to the right
    private visiting = false;
    private age = 0;
    private strokes = 0;
    private rustledAt = 0;
    private height = 0;     // of the ground below the body
    private pitch = 0;

    private figure = new Group();
    private body: VineTube;
    private ears: VineTube[];
    private eyes: Group[];
    private nose: Mesh;
    private legs: Leg[];
    private sprouts = new Array<{ sprite: Sprite, share: number, angle: number }>();

    /**
     * @param leafImage - for the leafs that sprout on its back
     * @param groundY - height of the ground
     * @param leafFall - the pile it digs in
     * @param camera - it comes and goes outside of this camera's view
     */
    constructor(leafImage: Texture, private groundY: number, private leafFall: LeafFall,
        private camera: PerspectiveCamera) {
        super();

        this.body = new VineTube({ vines: 110, stations: 72, vineColor: skinVine, fill: SKIN });
        this.ears = [EAR, FAR_EAR].map(fill => new VineTube(
            { vines: 12, stations: 16, vineColor: earVine, fill, flatness: 0.2, wobble: 0.08 }));
        this.figure.add(this.body, ...this.ears);

        const leg = (front: boolean, near: boolean, step: number): Leg => {
            const limb = new VineTube({
                vines: 28, stations: 18, vineColor: skinVine, fill: near ? SKIN : FAR_SKIN
            });
            const claws = new VineTube({ vines: 6, stations: 4, vineColor: clawVine, wobble: 0.3 });
            this.figure.add(limb, claws);
            return {
                ...(front ?
                    { x: 1.15, y: 2.2, bones: [1.1, 1.05], radii: [0.6, 0.42, 0.28, 0.2], knee: -1 } :
                    { x: -1.6, y: 2.3, bones: [1.2, 1.15], radii: [0.9, 0.55, 0.28, 0.22], knee: 1 }),
                z: near ? 0.6 : -0.6, step, front, limb, claws
            } as Leg;
        };
        // each hind foot steps just before the front foot on its side, as in a real walk
        this.legs = [leg(false, true, 0), leg(true, true, 0.25), leg(false, false, 0.5), leg(true, false, 0.75)];

        const ball = (radius: number, color: number) =>
            new Mesh(new SphereGeometry(radius, 16, 12), new MeshBasicMaterial({ color }));
        this.eyes = [1, -1].map(side => {
            const eye = new Group();
            const glint = ball(0.055, 0xffffff);
            glint.position.set(0.05, 0.07, side * 0.13);
            eye.add(ball(0.16, 0x1d1420), glint);
            return eye;
        });
        this.nose = ball(0.17, 0x4a2a35);
        this.figure.add(...this.eyes, this.nose);

        for (let i = 0; i < 16; i++) {
            const sprite = new Sprite(new SpriteMaterial({
                map: leafImage, transparent: true, alphaTest: 0.4,
                color: new Color(1, MathUtils.random(0.6, 1), 0),
                rotation: MathUtils.random(0, 2 * Math.PI)
            }));
            const scale = MathUtils.random(0.5, 0.8);
            sprite.scale.set(scale, scale, 1);
            // the first few make a tuft at the end of the tail
            const share = i < 4 ? MathUtils.random(0, 0.05) : MathUtils.random(0.12, 0.6);
            this.sprouts.push({ sprite, share, angle: MathUtils.random(-0.8, 0.8) });
            this.figure.add(sprite);
        }

        this.figure.visible = false;
        this.add(this.figure);
    }

    /** Start a visit, unless one is going on. Calls onLeft when it has left. */
    visit(onLeft?: () => void): void {
        if (this.visiting) return;
        this.visiting = true;
        this.direction = MathUtils.flipCoin() ? 1 : -1;
        this.figure.scale.x = this.direction;

        // far enough to the side that all of it is out of view
        const viewDistance = Math.max(30, this.camera.position.length());
        const viewHalfWidth = viewDistance * this.camera.aspect *
            Math.tan(this.camera.fov * Math.PI / 360);
        const edge = Math.min(70, Math.max(GROUND_HALF_WIDTH, viewHalfWidth) + 6);

        // look from the middle outwards, past it may be leafs thrown there on an earlier visit
        let digAt = -2;
        while (digAt > -GROUND_HALF_WIDTH && this.pileHeight(digAt) > DIG_HEIGHT) digAt -= 0.25;
        const digX = digAt - 3.1;
        const sniffX = digX - 3.4;

        const pose = this.pose;
        Object.assign(pose, {
            x: -edge, neck: -0.12, head: -0.1, look: 0, ears: 0, twitch: 0, sniff: 0, dig: 0, blink: 0
        });
        this.age = this.strokes = this.height = this.pitch = 0;
        this.rustledAt = -edge;

        const timeline = gsap.timeline();
        const walkTo = (x: number, from: number, speed: number) => {
            const duration = (x - from) / speed + RAMP_SECS;
            timeline.to(pose, { x, duration, ease: walkEase(duration) });
        };
        const twitch = (at: string) => timeline.to(
            pose, { twitch: 1, duration: 0.07, repeat: 5, yoyo: true, ease: 'sine.inOut' }, at);

        const trails = [-1, 1].map(side => this.createTrail(side * this.direction, edge + 6));
        const grow = (trail: typeof trails[0], at?: string) => trail.lines.forEach(line =>
            timeline.to(line, { dashSize: trail.length, duration: MathUtils.random(1.2, 2) }, at));

        // amble in, nose to the ground
        grow(trails[0], '0');
        timeline.call(() => { this.figure.visible = true; });
        walkTo(sniffX, -edge, WALK_SPEED);

        // sniff at a stray leaf until it hops
        timeline.addLabel('sniff')
            .to(pose, { neck: -0.3, head: -0.12, sniff: 1, duration: 0.5 }, 'sniff')
            .call(() => this.kick(pose.x + 5.4, 1.5, 1, () => new Vector3(1.5, 5, 0.3)), null, 'sniff+=1.5')
            .to(pose, { neck: 0.12, head: 0.1, sniff: 0, duration: 0.35, ease: 'back.out' }, 'sniff+=1.55')
            .to(pose, { blink: 1, duration: 0.09, repeat: 3, yoyo: true }, 'sniff+=2');
        twitch('sniff+=1.7');

        // notice the pile and poke the snout in
        timeline.to(pose, { neck: 0, head: 0, duration: 0.5 }, 'sniff+=2.7').addLabel('approach', 'sniff+=2.7');
        const approach = (digX - sniffX) / WALK_SPEED + RAMP_SECS;
        timeline.to(pose, { x: digX, duration: approach, ease: walkEase(approach) }, 'approach')
            .addLabel('poke', `approach+=${approach}`)
            .to(pose, { neck: -0.24, head: -0.1, sniff: 1, duration: 0.6 }, 'poke')
            .call(() => this.kick(pose.x + 5, 1, 3, () => this.flick(0.4)), null, 'poke+=0.6');
        twitch('poke+=0.8');
        twitch('poke+=1.6');

        // dig
        timeline.addLabel('dig', 'poke+=2.2')
            .to(pose, { dig: 1, ears: 0.7, sniff: 0, neck: -0.12, head: -0.05, duration: 0.4 }, 'dig')
            .to(pose, { dig: 0, ears: 0, duration: 0.4 }, `dig+=${DIG_SECS}`);

        // look up at whoever is watching
        timeline.addLabel('look', `dig+=${DIG_SECS + 0.3}`)
            .to(pose, { neck: 0.3, head: 0.12, look: 0.75, duration: 0.6, ease: 'back.out' }, 'look')
            .to(pose, { blink: 1, duration: 0.09, repeat: 3, yoyo: true }, 'look+=1')
            .to(pose, { look: 0, neck: 0.05, head: 0, duration: 0.6 }, 'look+=2');
        twitch('look+=0.8');

        // wade through the pile and out
        timeline.addLabel('leave', 'look+=2.3');
        grow(trails[1], 'leave');
        const leaving = (edge - digX) / WADE_SPEED + RAMP_SECS;
        timeline.to(pose, { x: edge, duration: leaving, ease: walkEase(leaving) }, 'leave')
            .to(pose, { neck: -0.12, head: -0.1, duration: 2 }, 'leave+=5');

        timeline.call(() => { this.figure.visible = false; });
        for (const trail of trails) {
            timeline.to(trail.lines, { dashSize: 0, duration: 2 }, `leave+=${leaving + 0.3}`);
        }
        timeline.call(() => {
            trails.forEach(trail => trail.remove());
            this.visiting = false;
            if (onLeft) onLeft();
        });
    }

    /** Move the aardvark. Call before each frame with the seconds since the last one. */
    update(seconds: number): void {
        if (!this.figure.visible) return;
        seconds = Math.min(seconds, 0.1); // the page may have been hidden
        this.age += seconds;

        if (this.pose.dig > 0.8) {
            // both paws take turns
            const strokes = Math.floor(this.age * DIG_RATE * 2);
            if (strokes != this.strokes) {
                this.kick(this.pose.x + 3.4, 1.6, DIG_LEAFS, () => this.flick(1));
            }
            this.strokes = strokes;
        }
        // rustle through the leafs, and shuffle them back to the middle
        if (this.pose.x - this.rustledAt > 0.7) {
            this.rustledAt = this.pose.x;
            if (this.pileHeight(this.pose.x + 1.5) > 0.4) {
                const inwards = this.pose.x < -1.5 ? 1 : -1;
                this.kick(this.pose.x + 1.5, 1.5, 4, () => new Vector3(
                    inwards * MathUtils.random(0.5, 5), MathUtils.random(3, 6), MathUtils.random(-1, 2)));
            }
        }
        this.movePose(seconds);
    }

    /** A throw up and back, over its shoulders. */
    private flick(strength: number): Vector3 {
        return new Vector3(MathUtils.random(-10, -1.5), MathUtils.random(8, 14), MathUtils.random(-1.5, 2))
            .multiplyScalar(strength);
    }

    /** Throw leafs near x. Here x and the throws point the way the aardvark walks. */
    private kick(x: number, halfWidth: number, count: number, velocity: () => Vector3): void {
        this.leafFall.kick(x * this.direction, halfWidth, count, () => {
            const thrown = velocity();
            thrown.x *= this.direction;
            return thrown;
        });
    }

    /** Height of the pile around x, without its bumps. */
    private pileHeight(x: number): number {
        const spots = [-1.5, -0.75, 0, 0.75, 1.5];
        return spots.reduce((sum, spot) =>
            sum + this.leafFall.surfaceY((x + spot) * this.direction) - this.groundY, 0) / spots.length;
    }

    private footing(x: number): number {
        return this.pileHeight(x) * (1 - WADE_DEPTH);
    }

    /** Bend all the parts to match the pose. x is forwards here, whichever way it walks. */
    private movePose(seconds: number): void {
        const { pose, age } = this;
        const step = pose.x / STRIDE;

        const front = this.footing(pose.x + 1.3);
        const back = this.footing(pose.x - 1.6);
        const follow = 1 - Math.exp(-6 * seconds);
        this.height += ((front + back) / 2 - this.height) * follow;
        this.pitch += (Math.atan2(front - back, 2.9) - this.pitch) * follow;

        this.figure.position.set(pose.x * this.direction, this.groundY + 0.05, DEPTH);

        // the body sways with the steps, and crouches and shakes while it digs
        const digging = age * DIG_RATE * 2 * Math.PI;
        const bob = 0.07 * Math.sin(step * 4 * Math.PI) + 0.03 * Math.sin(age * 2);
        const pitch = this.pitch - 0.2 * pose.dig + 0.03 * Math.sin(step * 2 * Math.PI);
        const shift = new Vector3(
            0.1 * pose.dig * Math.sin(digging * 2),
            this.height + bob - 0.12 * pose.dig + 0.05 * pose.dig * Math.sin(digging * 2), 0);
        const pivot = new Vector3(-0.8, 2.2, 0);
        const toBody = (point: Vector3) =>
            turn(point, pivot, pitch).add(shift);

        const points = SPINE.map(([x, y]) => new Vector3(x, y, 0));
        const sniffing = pose.sniff * Math.sin(age * 19);
        const nod = 0.04 * Math.sin(step * 4 * Math.PI + 1);
        // the head goes against a tilted body, so it keeps looking ahead
        const neck = pose.neck + nod - 0.5 * this.pitch;
        for (let i = NECK; i < points.length; i++) turn(points[i], new Vector3(1.5, 2.6, 0), neck);
        const headPivot = points[HEAD].clone();
        for (let i = HEAD + 1; i < points.length; i++) {
            turn(points[i], headPivot, pose.head + 0.035 * sniffing);
        }
        for (let i = NECK; i < points.length; i++) {
            // turn to the viewer
            const reach = points[i].x - points[NECK - 1].x;
            points[i].x -= reach * (1 - Math.cos(pose.look));
            points[i].z += reach * Math.sin(pose.look);
        }
        for (let i = 0; i < TAIL; i++) {
            const loose = (TAIL - i) / TAIL;
            points[i].y += loose * (0.15 * Math.sin(age * 2.3 - loose) + 0.7 * pose.dig);
            points[i].z += loose * (0.5 * Math.sin(step * 2 * Math.PI - loose) +
                0.7 * pose.dig * Math.sin(digging - loose));
        }
        points.forEach(toBody);
        this.body.bend(points, SPINE.map(([, , radius], i) =>
            // it breathes
            i >= TAIL && i < NECK ? radius * (1 + 0.012 * Math.sin(age * 2.6)) : radius));

        this.moveHead();
        for (const leg of this.legs) this.moveLeg(leg, toBody, digging);
        for (const { sprite, share, angle } of this.sprouts) {
            sprite.position.copy(this.body.pointAt(share, angle, 1.18));
        }
    }

    private moveHead(): void {
        const { pose, age } = this;
        this.eyes.forEach((eye, i) => {
            eye.position.copy(this.body.pointAt(spineShare(8.65), i ? -1.05 : 1.05, 0.98));
            eye.scale.y = Math.max(0.1, 1 - pose.blink);
        });
        this.nose.position.copy(this.body.pointAt(1, 0, 0));

        const crown = this.body.pointAt(spineShare(HEAD), 0, 0);
        const ahead = this.body.pointAt(spineShare(HEAD + 1), 0, 0).sub(crown);
        const tilt = Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)) + 0.44;
        this.ears.forEach((ear, i) => {
            const side = i ? -1 : 1;
            const base = this.body.pointAt(spineShare(7.75), side * 0.55, 0.8);
            const sway = 0.05 * Math.sin(age * 1.7 + i) + 0.3 * pose.twitch * side;
            const angle = Math.PI / 2 + 0.15 - 0.35 * i + tilt + 0.75 * pose.ears + sway;
            const points = [0, 0.35, 0.7, 1].map(share => {
                const bent = angle + 0.25 * share;
                return new Vector3(Math.cos(bent), Math.sin(bent), side * 0.22)
                    .multiplyScalar(2.6 * share).add(base);
            });
            ear.bend(points, [0.16, 0.5, 0.42, 0.01]);
        });
    }

    private moveLeg(leg: Leg, toBody: (point: Vector3) => Vector3, digging: number): void {
        const { pose } = this;
        const top = toBody(new Vector3(leg.x, leg.y, leg.z));

        // on the ground the foot moves back as fast as the body moves forward
        const phase = ((pose.x / STRIDE + leg.step) % 1 + 1) % 1;
        const reach = STRIDE * STANCE / 2;
        const swing = Math.max(0, (phase - STANCE) / (1 - STANCE));
        const footX = leg.x + (phase < STANCE ?
            reach - 2 * reach * phase / STANCE :
            -reach + 2 * reach * swing * swing * (3 - 2 * swing));
        const ankle = new Vector3(
            footX, this.footing(pose.x + footX) + 0.3 + STEP_HEIGHT * Math.sin(Math.PI * swing), leg.z);
        let toe = 0.25 - 0.9 * Math.sin(Math.PI * swing);

        if (leg.front && pose.dig > 0) {
            const turnBy = digging + (leg.z > 0 ? 0 : Math.PI);
            const paw = new Vector3(
                leg.x + 1.15 + 0.75 * Math.cos(turnBy), this.height + 0.95 + 0.6 * Math.sin(turnBy), leg.z);
            ankle.lerp(paw, pose.dig);
            toe -= 0.6 * pose.dig;
        }

        // find the knee, with the foot within reach
        const [upper, lower] = leg.bones;
        const line = ankle.clone().sub(top).setZ(0);
        const length = Math.min(Math.max(line.length(), 0.3), (upper + lower) * 0.995);
        line.setLength(length);
        ankle.copy(top).add(line);
        const along = (upper * upper - lower * lower + length * length) / (2 * length);
        const out = leg.knee * Math.sqrt(Math.max(0, upper * upper - along * along));
        line.normalize();
        const knee = new Vector3(
            top.x + line.x * along - line.y * out, top.y + line.y * along + line.x * out, leg.z);

        const foot = new Vector3(Math.cos(toe), -Math.sin(toe), 0);
        const toes = ankle.clone().addScaledVector(foot, 0.42);
        leg.limb.bend([top, knee, ankle, toes], leg.radii);
        leg.claws.bend([toes, toes.clone().addScaledVector(foot, leg.front ? 0.42 : 0.28)], [0.16, 0.2]);
    }

    /** Vines beside the ground that grow out to the edge of the view, for it to walk on. */
    private createTrail(side: number, end: number) {
        const start = GROUND_HALF_WIDTH * 0.8;
        const lines = Array.from({ length: TRAIL_LINES }, () => {
            const z = () => MathUtils.random(-0.8, 1.1);
            const path = [0, 0.33, 0.66, 1].map(share =>
                new Vector3(side * (start + (end - start) * share), this.groundY, z()));
            const line = ThreeUtils.createPathLine(path, {
                color: [new Color('saddlebrown'), new Color('yellowgreen')],
                perturbance: 0.12,
                segmentCount: 20,
                material: new LineDashedMaterial({ vertexColors: true, dashSize: 0, gapSize: 1e10 })
            });
            this.add(line);
            return line;
        });
        return {
            lines: lines.map(line => line.material as LineDashedMaterial),
            length: (end - start) * 1.3,
            remove: () => lines.forEach(line => {
                this.remove(line);
                line.geometry.dispose();
                (line.material as LineDashedMaterial).dispose();
            })
        };
    }
}

/** Turn a point around a pivot, seen from the front. */
function turn(point: Vector3, pivot: Vector3, angle: number): Vector3 {
    const x = point.x - pivot.x;
    const y = point.y - pivot.y;
    point.x = pivot.x + x * Math.cos(angle) - y * Math.sin(angle);
    point.y = pivot.y + x * Math.sin(angle) + y * Math.cos(angle);
    return point;
}
