import { Color, DoubleSide, Group, Mesh, ShaderMaterial, Texture } from "./three-component";
import { Area, branchTop } from "./forest-art";
import { Part, paintDeer, paintOwl, paintSquirrel } from "./forest-animals-art";
import { MathUtils } from "./util";
import { gsap } from "gsap";

/** Adds a picture to the forest, see Forest.addPicture(). */
type AddPicture = (texture: Texture, area: Area, renderOrder: number) => Mesh<any, ShaderMaterial>;

type Light = { value: Color };

const random = MathUtils.random;

/**
 * An animal that comes by in the forest. It is made of flat pictures that turn around their joints.
 * A GSAP timeline moves its pose, and movePose() moves the parts to match.
 *
 * Call update() before each frame.
 */
abstract class ForestAnimal extends Group {

    private timeline?: gsap.core.Timeline;
    private onLeft?: () => void;
    private strength = { value: 0 };
    private parts = 0;

    /** @param renderOrder - of its first part. The others follow in tiny steps */
    constructor(private addPicture: AddPicture, private firstOrder: number) {
        super();
        this.visible = false;
    }

    /** Start a visit. @param onLeft - called when it is over */
    visit(onLeft: () => void): void {
        this.onLeft = onLeft;
        this.visible = true;
        this.timeline = gsap.timeline({ onComplete: () => this.leave() });
        this.plan(this.timeline);
    }

    /** End a visit at once. */
    leave(): void {
        this.timeline?.kill();
        this.timeline = undefined;
        this.visible = false;
        const { onLeft } = this;
        this.onLeft = undefined;
        onLeft?.();
    }

    /** @param seconds - since the last frame */
    update(seconds: number): void {
        if (this.visible) this.movePose(seconds);
    }

    protected abstract plan(timeline: gsap.core.Timeline): void;
    protected abstract movePose(seconds: number): void;

    protected addPart({ texture, area }: Part, light: Light, x: number, y: number, parent: Group = this): Mesh {
        const mesh = this.addPicture(texture, area, this.firstOrder + this.parts++ * 0.01);
        mesh.material.uniforms.light = light;
        mesh.material.uniforms.strength = this.strength;
        mesh.material.side = DoubleSide; // it is turned over to look the other way
        mesh.position.set(x, y, 0);
        parent.add(mesh);
        return mesh;
    }

    protected fadeTo(timeline: gsap.core.Timeline, value: number, duration: number, at?: string | number): void {
        timeline.to(this.strength, { value, duration, ease: 'none' }, at);
    }
}

/** A squirrel that dashes along the branch, stops here and there, and is gone among the leaves. */
export class Squirrel extends ForestAnimal {

    /** Called when it scolds. */
    onChatter?: () => void;

    private pose = { x: 0, facing: 1, upright: 0, flick: 0, nibble: 0, leap: 0 };
    private running = 0;                  // 0 to 1
    private stride = 0;
    private lastX = 0;

    private front = new Group();          // turns around the rump
    private tail: Mesh;
    private head: Mesh;
    private hindLegs: Mesh[];
    private frontLegs: Mesh[];

    constructor(addPicture: AddPicture, renderOrder: number, light: Light) {
        super(addPicture, renderOrder);
        const parts = paintSquirrel();
        const hip: [number, number] = [-0.72, 0.84];
        this.tail = this.addPart(parts.tail, light, hip[0] - 0.25, hip[1] + 0.1);
        const farHind = this.addPart(parts.hindLeg, light, hip[0] + 0.2, hip[1] + 0.03);
        const farFront = this.addPart(parts.frontLeg, light, 1.6, 0.1, this.front);
        this.front.position.set(...hip, 0);
        this.add(this.front);
        this.addPart(parts.body, light, 0, 0, this.front);
        this.head = this.addPart(parts.head, light, 1.95, 0.72, this.front);
        this.frontLegs = [farFront, this.addPart(parts.frontLeg, light, 1.4, 0.08, this.front)];
        this.hindLegs = [farHind, this.addPart(parts.hindLeg, light, ...hip)];
    }

    protected plan(timeline: gsap.core.Timeline): void {
        const { pose } = this;
        // from the trunk to the tip of the branch, or the other way
        const fromTrunk = Math.random() < 0.6;
        const stops = [random(9, 13), random(-1.5, 1.5), random(-13, -9)];
        const [start, end] = [29, -21];
        const places = fromTrunk ? [start, ...stops, end] : [end, ...stops.reverse(), start];
        Object.assign(pose, { x: places[0], facing: fromTrunk ? -1 : 1, upright: 0, flick: 0, nibble: 0, leap: 0 });
        this.lastX = pose.x;

        this.fadeTo(timeline, 1, 0.35);
        for (let i = 1; i < places.length; i++) {
            const last = i == places.length - 1;
            timeline.to(pose, {
                x: places[i], duration: Math.abs(places[i] - places[i - 1]) / random(11, 14), ease: last ? 'power1.in' : 'power1.inOut'
            }, i == 1 ? 0.1 : '>');
            if (!last) this.pause(timeline);
        }
        if (fromTrunk) timeline.to(pose, { leap: 1, duration: 0.45, ease: 'none' }, '<80%');
        this.fadeTo(timeline, 0, 0.25, '>-0.25');
    }

    /** Sit up, and do one thing or another. */
    private pause(timeline: gsap.core.Timeline): void {
        const { pose } = this;
        timeline.to(pose, { upright: 1, duration: 0.3, ease: 'back.out(1.6)' }, `>${random(0.1, 0.4)}`);
        const choice = Math.random();
        if (choice < 0.45) {
            const bites = Math.round(random(8, 16));
            timeline.fromTo(pose, { nibble: 0 }, { nibble: bites, duration: bites * 0.17, ease: 'none' }, '>0.2');
            timeline.set(pose, { nibble: 0 });
        } else if (choice < 0.75) {
            timeline.call(() => this.onChatter?.(), null, '>0.2');
            timeline.to(pose, { flick: 1, duration: 0.09, repeat: 11, yoyo: true, ease: 'sine.inOut' }, '<');
        } else {
            // look back over its shoulder
            timeline.set(pose, { facing: -pose.facing }, `>${random(0.5, 1)}`);
            timeline.set(pose, { facing: pose.facing }, `>${random(0.7, 1.4)}`);
        }
        timeline.to(pose, { upright: 0, duration: 0.2 }, `>${random(0.3, 1.5)}`);
    }

    protected movePose(seconds: number): void {
        const { x, facing, upright, flick, nibble, leap } = this.pose;
        const moved = Math.abs(x - this.lastX);
        this.lastX = x;
        const speed = seconds > 0 ? moved / seconds : 0;
        this.running += (Math.min(1, speed / 6) - this.running) * Math.min(1, seconds * 14);
        this.stride += moved * 1.7;
        const { running } = this;
        const swing = Math.sin(this.stride);

        const { y, slope } = branchTop(x);
        const hop = running * 0.42 * Math.max(0, Math.sin(this.stride + 0.6));
        this.position.set(x, y - 0.06 + hop + 3.2 * leap * (1 - 0.4 * leap), 0);
        this.scale.x = facing;
        this.rotation.z = Math.atan(slope);

        const bite = Math.sin(nibble * 2 * Math.PI);
        this.front.rotation.z = 0.95 * upright + running * 0.16 * swing;
        this.head.rotation.z = -0.85 * upright - running * 0.12 * swing + 0.1 * bite;
        this.tail.rotation.z = 0.75 * running - 0.3 * upright + 0.35 * flick + running * 0.16 * Math.sin(this.stride - 1);
        this.hindLegs.forEach((leg, i) => leg.rotation.z = running * 0.85 * Math.sin(this.stride + i * 0.35));
        this.frontLegs.forEach((leg, i) => leg.rotation.z =
            -running * 0.95 * Math.sin(this.stride + 0.4 + i * 0.35) + upright * (0.35 + (nibble ? 0.45 : 0)) + 0.08 * bite);
    }
}

/** A deer that steps out of the mist between the far trees, grazes for a while and fades away again. */
export class Deer extends ForestAnimal {

    /** How far the woods around it have moved sideways, as the clock was turned. */
    pan = 0;

    private pose = { x: 0, facing: 1, neck: 0 };
    private walking = 0;                  // 0 to 1
    private stride = 0;
    private lastX = 0;
    private neck = new Group();
    private head: Mesh;
    private body: Mesh;
    private legs: { thigh: Mesh, shin: Group, phase: number }[] = [];

    /**
     * @param y - of the ground it walks on
     * @param size - makes up for the distance
     * @param viewWidth - gives half the width of the view, as that can change
     */
    constructor(addPicture: AddPicture, renderOrder: number, light: Light, private y: number, private size: number,
        private viewWidth: () => number) {
        super(addPicture, renderOrder);
        const parts = paintDeer();
        const addLeg = (x: number, phase: number) => {
            const shin = new Group();
            const leg = new Group();
            leg.position.set(x, 3.55, 0);
            this.add(leg);
            shin.position.set(0, -1.7, 0);
            this.addPart(parts.shin, light, 0, 0, shin);
            const thigh = this.addPart(parts.thigh, light, 0, 0, leg);
            thigh.add(shin);
            this.legs.push({ thigh, shin, phase });
        };
        // the legs on the far side come first. A deer walks with one leg after the other
        addLeg(-1.55, 0.5);
        addLeg(1.6, 0.75);
        this.body = this.addPart(parts.body, light, 0, 4.2);
        this.add(this.neck);
        this.addPart(parts.neck, light, 0, 0, this.neck);
        this.head = this.addPart(parts.head, light, 1.15, 2.45, this.neck);
        addLeg(-1.85, 0);
        addLeg(1.3, 0.25);
    }

    protected plan(timeline: gsap.core.Timeline): void {
        const { pose } = this;
        const facing = Math.random() < 0.5 ? 1 : -1;
        const room = Math.min(27, this.viewWidth() * 0.8);
        // to one side of the clock if there is room, so that the leaf pile does not hide it
        const from = room > 20 ? (facing > 0 ? random(-27, -24) : random(24, 27)) : -facing * room;
        const stops = room > 20 ? [from + facing * random(4, 6), from + facing * random(9, 11)] : [from + facing * random(3, 5), -from * 0.7];
        Object.assign(pose, { x: from, facing, neck: 0 });
        this.lastX = from;

        this.fadeTo(timeline, 1, 4);
        let x = from;
        stops.forEach((stop, i) => {
            timeline.to(pose, { x: stop, duration: Math.abs(stop - x) / 1.7, ease: 'sine.inOut' }, i ? '>' : 0.5);
            x = stop;
            // graze, and look up now and then
            for (let meals = Math.round(random(1, 2)); meals > 0; meals--) {
                timeline.to(pose, { neck: 1, duration: 1.8, ease: 'sine.inOut' }, `>${random(0.4, 1.5)}`);
                timeline.to(pose, { neck: 0.93, duration: 0.5, repeat: 2 * Math.round(random(2, 4)) - 1, yoyo: true, ease: 'sine.inOut' });
                timeline.to(pose, { neck: 0, duration: 1.1, ease: 'power2.out' });
            }
        });
        timeline.to(pose, { x: x + facing * 5, duration: 3.4, ease: 'sine.in' }, `>${random(1, 2.5)}`);
        this.fadeTo(timeline, 0, 3, '<0.4');
    }

    protected movePose(seconds: number): void {
        const { x, facing, neck } = this.pose;
        const moved = Math.abs(x - this.lastX);
        this.lastX = x;
        const speed = seconds > 0 ? moved / seconds : 0;
        this.walking += (Math.min(1, speed / 1.1) - this.walking) * Math.min(1, seconds * 5);
        this.stride += moved / 4.6;       // a full step of all four legs
        const { walking } = this;

        this.position.set((x + this.pan) * this.size, this.y * this.size, this.position.z);
        this.scale.set(facing * this.size, this.size, 1);
        for (const { thigh, shin, phase } of this.legs) {
            const angle = 2 * Math.PI * (this.stride + phase);
            thigh.rotation.z = walking * 0.36 * Math.sin(angle);
            // the leg bends as it swings forward
            shin.rotation.z = -walking * 0.75 * Math.max(0, Math.cos(angle)) ** 1.5;
        }
        const nod = walking * 0.05 * Math.sin(4 * Math.PI * this.stride);
        this.body.rotation.z = -0.1 * neck;
        this.neck.position.set(1.85, 4.55 - 0.4 * neck, 0);
        this.neck.rotation.z = -2.2 * neck + nod;
        this.head.rotation.z = 1.2 * neck - nod;
    }
}

/** An owl that glides in at night, sits on the branch, turns its head, blinks and hoots. */
export class Owl extends ForestAnimal {

    /** Called when it hoots. */
    onHoot?: () => void;

    private pose = { x: 0, y: 0, flying: 0, turn: 0, tilt: 0, puff: 0, lean: 0 };
    private flaps = 0;
    private untilBlink = 2;
    private torso = new Group();
    private face = new Group();
    private lids: Mesh;
    private wings: Mesh[];

    constructor(addPicture: AddPicture, renderOrder: number, light: Light, eyeLight: Light, private viewWidth: () => number) {
        super(addPicture, renderOrder);
        const parts = paintOwl();
        this.add(this.torso);
        this.wings = [-1, 1].map(side => {
            const wing = this.addPart(parts.wing, light, side * 0.55, 1.95, this.torso);
            wing.scale.x = side;
            return wing;
        });
        this.addPart(parts.body, light, 0, 0, this.torso);
        this.face.position.set(0, 2.2, 0);
        this.torso.add(this.face);
        this.addPart(parts.head, light, 0, 0, this.face);
        this.addPart(parts.eyes, eyeLight, 0, 0, this.face);
        this.lids = this.addPart(parts.lids, light, 0, 0, this.face);
    }

    protected plan(timeline: gsap.core.Timeline): void {
        const { pose } = this;
        const width = this.viewWidth();
        const perch = Math.min(11.5, width * 0.7);
        const y = branchTop(perch).y;
        const side = Math.random() < 0.5 ? -1 : 1;
        const away = Math.min(45, width + 6);
        Object.assign(pose, { x: side * away, y: 13, flying: 1, turn: 0, tilt: 0, puff: 0, lean: -side * 0.2 });

        this.fadeTo(timeline, 1, 0.3);
        timeline.to(pose, { x: perch, duration: 4.2, ease: 'sine.out' }, 0);
        timeline.to(pose, { y: y + 0.7, duration: 3.5, ease: 'sine.inOut' }, 0);
        timeline.to(pose, { y, duration: 0.7, ease: 'sine.in' }, 3.5);
        timeline.to(pose, { lean: 0, duration: 1 }, 3.2);
        timeline.to(pose, { flying: 0, duration: 0.45 }, 4.1);

        for (let i = Math.round(random(7, 14)); i > 0; i--) {
            const choice = Math.random();
            const wait = `>${random(0.8, 3.5)}`;
            if (choice < 0.45) {
                timeline.to(pose, { turn: random(-1, 1), tilt: 0, duration: 0.45, ease: 'power2.inOut' }, wait);
            } else if (choice < 0.65) {
                timeline.to(pose, { tilt: random(0.25, 0.5) * (Math.random() < 0.5 ? -1 : 1), duration: 0.5, ease: 'power2.inOut' }, wait);
            } else {
                timeline.to(pose, { turn: 0, tilt: 0, duration: 0.4 }, wait);
                timeline.call(() => this.onHoot?.());
                // hoo, hoo-hoo
                for (const [at, seconds] of [['>', 0.5], ['<0.85', 0.22], ['<0.4', 0.6]] as [string, number][]) {
                    timeline.to(pose, { puff: 1, duration: seconds / 2, repeat: 1, yoyo: true, ease: 'sine.inOut' }, at);
                }
            }
        }

        timeline.to(pose, { turn: 0, tilt: 0, duration: 0.3 }, '>1');
        timeline.to(pose, { flying: 1, duration: 0.3 });
        timeline.to(pose, { x: -side * away, duration: 3.6, ease: 'sine.in' }, '<');
        timeline.to(pose, { y: 14, duration: 3.6, ease: 'sine.inOut' }, '<');
        timeline.to(pose, { lean: side * 0.25, duration: 1 }, '<');
    }

    protected movePose(seconds: number): void {
        const { x, y, flying, turn, tilt, puff, lean } = this.pose;
        this.flaps += seconds * 8.5;
        const beat = Math.sin(this.flaps);
        this.position.set(x, y - flying * 0.22 * beat, 0);
        this.torso.rotation.z = lean * flying;
        this.torso.scale.set(1 + 0.07 * puff, 1 - 0.02 * puff, 1);
        this.wings.forEach((wing, i) => {
            wing.visible = flying > 0.05;
            wing.scale.set((i ? 1 : -1) * flying, 0.35 + 0.65 * flying, 1);
            wing.rotation.z = (i ? 1 : -1) * (0.12 + 0.55 * beat) * flying;
        });
        this.face.position.x = 0.2 * turn;
        this.face.rotation.z = tilt;
        this.face.scale.x = 1 - 0.14 * Math.abs(turn);

        this.untilBlink -= seconds;
        this.lids.visible = this.untilBlink < 0.16;
        if (this.untilBlink < 0) this.untilBlink = random(1.5, 6);
    }
}
