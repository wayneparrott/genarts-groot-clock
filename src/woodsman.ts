import { Color, Group, Mesh, OneFactor, ShaderMaterial } from "./three-component";
import { AddPicture, ForestAnimal, Light } from "./forest-animals";
import { HeadParts, paintFingers, paintLantern, paintWoodsmanHead } from "./woodsman-art";
import { Point, WOODSMAN_PLACE, branchTop } from "./forest-art";
import { MathUtils } from "./util";
import { gsap } from "gsap";

const HEAD_SIZE = 1.05;
const SINK = 6.1;                         // how far down he is when he hides
const LEFT_HAND_X = 25.5;                 // on the branch
const RIGHT_HAND: Point = [31.3, 14.2];   // on the edge of the trunk
// he is hidden below this line along the middle of the branch, or he would show under it: its height at x = 0, and its slope
const HIDDEN_BELOW = [36.2, -0.86];

const LANTERN_FLAME = -1.6;               // how far below his hand it is
const LANTERN_LIGHT = new Color(1, 0.85, 0.6);
const LANTERN_EYE_LIGHT = new Color(0.85, 1, 1.25); // or his blue eyes would look gray
const GLOW_COLOR = new Color(1, 0.6, 0.22);

const random = MathUtils.random;

/**
 * The woodsman: a shy little boy with blond curls who peeks out of the fork of the old tree, looks
 * around and slides back down. At night he lets down a lantern, and in winter he wears a hat and a scarf.
 */
export class Woodsman extends ForestAnimal {

    // rise goes from 0, hidden, to 1. turn goes from -1, to the left, to 1
    private pose = { rise: 0, turn: 0, gaze: 0, tilt: 0, closed: 0, leftGrip: 0, rightGrip: 0, lantern: 0 };
    private isDucking = false;
    private age = 0;
    private light: Light = { value: new Color() };
    private eyeLight: Light = { value: new Color() };

    private head = new Group();
    private headParts = {} as { [part in keyof HeadParts]: Mesh };
    private hands: Mesh[];
    private lantern = new Group();        // hangs from his left hand, in front of the branch
    private flame: Mesh;
    private glow: Mesh<any, ShaderMaterial>;
    private glowStrength = { value: 0 };

    /**
     * @param renderOrder - behind the tree
     * @param frontOrder - in front of its wood, for his fingers
     * @param daylight - the light that falls on him
     * @param getScene - whether it is dark, and cold
     */
    constructor(addPicture: AddPicture, renderOrder: number, frontOrder: number, private daylight: Light,
        private getScene: () => { isNight: boolean, isCold: boolean }) {
        super(addPicture, renderOrder);
        const { light } = this;
        const parts = paintWoodsmanHead();
        for (const name of ['body', 'back', 'face', 'features', 'pupils', 'lids', 'fringe', 'scarf', 'hat'] as const) {
            const mesh = this.headParts[name] = this.addPart(parts[name], name == 'pupils' ? this.eyeLight : light, 0, 0, this.head);
            mesh.material.uniforms.hiddenBelow.value.set(...HIDDEN_BELOW);
        }
        this.head.scale.setScalar(HEAD_SIZE);
        this.add(this.head, this.lantern);

        this.firstOrder = frontOrder;
        const { lantern, flame, glow } = paintLantern();
        const { y, slope } = branchTop(LEFT_HAND_X);
        this.lantern.position.set(LEFT_HAND_X, y - 0.55, 0);
        this.glow = this.addPart(glow, { value: GLOW_COLOR }, 0, LANTERN_FLAME, this.lantern);
        this.glow.material.blendDst = OneFactor; // it brightens what is there
        this.glow.material.uniforms.strength = this.glowStrength;
        this.addPart(lantern, light, 0, 0, this.lantern);
        this.flame = this.addPart(flame, { value: new Color(0xffffff) }, 0, LANTERN_FLAME, this.lantern);
        const fingers = paintFingers();
        this.hands = [this.addPart(fingers, light, LEFT_HAND_X, y), this.addPart(fingers, light, ...RIGHT_HAND)];
        this.hands[0].rotation.z = Math.atan(slope);
        this.hands[1].rotation.z = Math.PI / 2 + 0.1; // they reach around the trunk to the right
    }

    /** Hide at once, as when someone comes too close. */
    duck(): void {
        if (!this.visible || this.isDucking) return;
        this.isDucking = true;
        const { pose } = this;
        this.replan(timeline => timeline
            .to(pose, { turn: 0, gaze: 0, closed: 0, duration: 0.08 })
            .to(pose, { rise: 0, lantern: 0, duration: 0.3, ease: 'power2.in' }, 0.1)
            .to(pose, { leftGrip: 0, rightGrip: 0, duration: 0.12 }, 0.35));
    }

    protected plan(timeline: gsap.core.Timeline): void {
        const { pose } = this;
        const { isNight, isCold } = this.getScene();
        this.isDucking = false;
        this.headParts.hat.visible = this.headParts.scarf.visible = isCold;
        this.headParts.fringe.visible = !isCold;
        this.lantern.visible = isNight;
        Object.assign(pose, { rise: 0, turn: 0, gaze: 0, tilt: 0, closed: 0, leftGrip: 0, rightGrip: 0, lantern: 0 });
        this.fadeTo(timeline, 1, 0.01, 0);

        // first his fingers, then his hair, and then his eyes
        timeline.to(pose, { rightGrip: 1, duration: 0.3, ease: 'back.out(2)' }, 0.1);
        timeline.to(pose, { leftGrip: 1, duration: 0.3, ease: 'back.out(2)' }, 0.7);
        timeline.to(pose, { rise: 0.42, duration: 1.8, ease: 'sine.inOut' }, 1);
        timeline.to(pose, { rise: 0.85, duration: 1.3, ease: 'sine.inOut' }, '>0.7');
        if (isNight) timeline.to(pose, { lantern: 1, duration: 1.1, ease: 'back.out(1.2)' }, '>-0.5');
        this.blink(timeline, '>0.5');

        const side = Math.random() < 0.5 ? -1 : 1;
        for (const to of [side, -side]) {
            // the eyes go first
            timeline.to(pose, { gaze: to, duration: 0.18, ease: 'power2.out' }, `>${random(0.3, 0.7)}`);
            timeline.to(pose, { turn: to, tilt: -0.05 * to, duration: 0.6, ease: 'power2.inOut' }, '>0.05');
            if (Math.random() < 0.5) this.blink(timeline, `>${random(0.2, 0.5)}`);
            timeline.to(pose, { gaze: 0.5 * to, duration: 0.2 }, `>${random(0.5, 1.1)}`);
        }

        // now he notices the viewer, and comes up a little more
        timeline.to(pose, { gaze: 0, duration: 0.2, ease: 'power2.out' }, '>0.3');
        timeline.to(pose, { turn: 0, tilt: 0, duration: 0.5, ease: 'power2.inOut' }, '<0.1');
        timeline.to(pose, { rise: 1, tilt: 0.12 * side, duration: 0.7, ease: 'sine.inOut' }, '>0.4');
        this.blink(timeline, `>${random(0.8, 1.4)}`);
        this.blink(timeline, '>0.12');
        timeline.addLabel('down', `>${random(0.7, 1.4)}`);
        timeline.to(pose, { tilt: 0, duration: 0.4 }, 'down');
        timeline.to(pose, { lantern: 0, duration: 1.1, ease: 'sine.in' }, 'down');
        timeline.to(pose, { rise: 0, duration: 1.9, ease: 'sine.inOut' }, 'down+=0.2');
        timeline.to(pose, { leftGrip: 0, duration: 0.2 }, 'down+=2');
        timeline.to(pose, { rightGrip: 0, duration: 0.2 }, 'down+=2.3');
    }

    private blink(timeline: gsap.core.Timeline, at: string): void {
        timeline.set(this.pose, { closed: 1 }, at).set(this.pose, { closed: 0 }, '>0.14');
    }

    protected movePose(seconds: number): void {
        const { rise, turn, gaze, tilt, closed, leftGrip, rightGrip, lantern } = this.pose;
        this.age += seconds;
        const { age } = this;
        const breath = 0.05 * Math.sin(age * 2.2);
        this.head.position.set(WOODSMAN_PLACE[0], WOODSMAN_PLACE[1] - SINK * (1 - rise) + breath, 0);
        this.head.rotation.z = tilt;

        // what is nearer to the viewer moves farther as he turns
        const { body, back, face, features, pupils, lids, fringe, hat, scarf } = this.headParts;
        body.position.x = -0.05 * turn;
        back.position.x = -0.14 * turn;
        face.position.x = 0.04 * turn;
        features.position.x = lids.position.x = 0.3 * turn;
        pupils.position.x = 0.3 * turn + 0.13 * gaze;
        fringe.position.x = hat.position.x = 0.12 * turn;
        scarf.position.x = 0.08 * turn;
        for (const part of [features, pupils, lids]) part.scale.x = 1 - 0.1 * Math.abs(turn);
        lids.visible = closed > 0.5;

        this.hands.forEach((hand, i) => {
            const grip = i ? rightGrip : leftGrip;
            hand.visible = grip > 0.02;
            hand.scale.set(1, Math.max(0.02, grip), 1);
        });

        this.lantern.scale.setScalar(Math.max(0.01, lantern));
        this.lantern.rotation.z = 0.09 * Math.sin(age * 2.6);
        const flicker = 0.9 + 0.06 * Math.sin(age * 9.1) + 0.04 * Math.sin(age * 23);
        this.flame.scale.y = flicker + 0.1 * Math.sin(age * 13);
        const shine = lantern * flicker;
        this.glowStrength.value = 0.55 * shine;
        const lit = 0.85 * Math.min(1, shine);
        this.light.value.copy(this.daylight.value).lerp(LANTERN_LIGHT, lit);
        this.eyeLight.value.copy(this.daylight.value).lerp(LANTERN_EYE_LIGHT, lit);
    }
}
