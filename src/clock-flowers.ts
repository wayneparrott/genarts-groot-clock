import {
    CanvasTexture, Group, MathUtils as ThreeMath, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3
} from "./three-component";
import { LeafFall, PetalImages } from "./leaf-fall";
import { MathUtils } from "./util";

/*
 * Flowers that open on the ring and the hands of the clock, stay for a few minutes and then lose their petals.
 * LeafFall has the petals fall, and lie on the ground for a while. There are none in winter, and none while it snows or snow lies.
 */

// Add ?flowers to the page address to see them open and fade within seconds. In winter it needs ?month=7 too.
const PREVIEW = new URLSearchParams(location.search).has('flowers');

/** How wide the flowers on the ring are, in the units of the clock. In spring and fall only the first few of them grow. */
const RING_SIZES = [1.3, 0.6, 1.8, 0.8, 0.5, 1.5, 0.7, 1, 0.55, 1.7, 0.65, 1.2, 0.5, 0.9];
const RING_SECS = PREVIEW ? [15, 30] : [180, 540];         // how long each stays
const RING_WAIT_SECS = PREVIEW ? [1, 5] : [5, 60];         // until the next one opens in its stead
const RING_FIRST_WAIT_SECS = PREVIEW ? [0, 5] : [0, 40];
const RING_RADII = [9.4, 10.4];
const RING_DEPTHS = [2.6, 3];                              // in front of the leafs
const RING_GAP = 1;                                        // between the edges of two flowers

const HAND_SIZES = [0.5, 0.7];
const HAND_SECS = PREVIEW ? [10, 20] : [120, 300];
const HAND_WAIT_SECS = PREVIEW ? [3, 10] : [180, 600];
const HAND_FIRST_WAIT_SECS = PREVIEW ? [0, 5] : [10, 200];
const HAND_DEPTH = 0.35;
const HAND_STRAY = 0.12;                                   // to the side of the hand

// from the first flowers in March to all of them, and from the last days of summer to the last one in November
const SPRING = [2, 4.5];
const FALL = [8.6, 11];
const FIRST_SHARE = 0.2;

const OPEN_SECS = PREVIEW ? [3, 5] : [10, 18];
const FADE_SECS = PREVIEW ? [3, 5] : [8, 20];              // in which the petals let go one after another
const HEART_SECS = 1.5;                                    // it goes last
const TURN = 0.7;                                          // how far a flower turns as it opens, in radians
const SWAY = 0.05;
const WIND_SWAY = 0.35;

const MAX_STEP_SECS = 2;                                   // the page was hidden for longer than that
const LITTER_SECS = 20 * 60;                               // then petals are added as if they had fallen for at most this long

const PIXELS = 160;                                        // of a petal, enough for the closest zoom
const MARGIN = 0.1;                                        // around it in the image for the ground, so that none shows the next one
const IN_MARGIN = 1 - 2 * MARGIN;

type Kind = {
    petals: number,
    width: number,          // of a petal, as a share of its length
    notch: number,          // how deep its end is cut in, or below 0 how pointed it is
    colors: [string, string, string][],     // of a petal at its foot, in the middle and at its end
    heart: number,          // its size, as a share of the flower
    heartColors: [string, string]
};

const KINDS: Kind[] = [
    // wild rose
    { petals: 5, width: 1.08, notch: 0.13, heart: 0.24, heartColors: ['#ffd84a', '#c98a1c'],
        colors: [['#fff3e6', '#ff9cc4', '#f0629f'], ['#fff6d8', '#ffc3d6', '#ff8fb5'], ['#ffe3ef', '#e65a94', '#c93277']] },
    // daisy
    { petals: 13, width: 0.36, notch: 0, heart: 0.32, heartColors: ['#ffcf33', '#d98a14'],
        colors: [['#eef0dc', '#ffffff', '#ffffff'], ['#f2e4f0', '#ffffff', '#ffd9ec']] },
    // buttercup
    { petals: 5, width: 1, notch: -0.02, heart: 0.26, heartColors: ['#ffe873', '#c9930f'],
        colors: [['#f0a80c', '#ffd028', '#ffe04d']] },
    // star flower
    { petals: 6, width: 0.6, notch: -0.3, heart: 0.22, heartColors: ['#fff0a0', '#e0a92a'],
        colors: [['#f1eaff', '#a98bf5', '#7a55e0'], ['#eaf4ff', '#86b4ff', '#4f7fe8']] },
    // forget-me-not
    { petals: 5, width: 0.98, notch: 0, heart: 0.27, heartColors: ['#ffe14d', '#ffffff'],
        colors: [['#ffffff', '#7cc0ff', '#4d9df5'], ['#ffffff', '#ffb0d0', '#f58ab8']] }
];

/** What a flower is made of, shared by all of its kind. Its petals come in several colors. */
type Bloom = { kind: Kind, petals: Petal[], heart: MeshBasicMaterial };

/** @param image - which one it is in the images for the ground */
type Petal = { material: MeshBasicMaterial, image: number };

const petalShape = new PlaneGeometry(1, 1).translate(0, 0.5, 0);    // it turns around its foot
const heartShape = new PlaneGeometry(1, 1);

const { clamp, smoothstep } = ThreeMath;
const randomIn = ([min, max]: number[]) => MathUtils.random(min, max);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Put all petals side by side in one picture. Each is stretched to its full width, as on the flower. */
function joinPetals(petals: Petal[]): PetalImages {
    const canvas = document.createElement('canvas');
    canvas.width = PIXELS * petals.length;
    canvas.height = PIXELS;
    const context = canvas.getContext('2d');
    const edge = MARGIN * PIXELS;
    petals.forEach(({ material, image }) =>
        context.drawImage(material.map.image as HTMLCanvasElement, image * PIXELS + edge, edge, PIXELS - 2 * edge, PIXELS - 2 * edge));
    return { texture: new CanvasTexture(canvas), count: petals.length };
}

function paint(draw: (context: CanvasRenderingContext2D) => void): MeshBasicMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PIXELS;
    const context = canvas.getContext('2d');
    context.scale(PIXELS, PIXELS);
    draw(context);
    return new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false });
}

/** Paint a petal with its foot at the middle of the lower edge. */
function paintPetal({ notch }: Kind, [foot, middle, end]: [string, string, string]): MeshBasicMaterial {
    return paint(context => {
        const top = 0.03 + Math.max(0, -notch) * 0.05;
        context.beginPath();
        context.moveTo(0.46, 0.99);
        if (notch < -0.1) {
            context.bezierCurveTo(0.05, 0.75, -0.02, 0.42, 0.5, top);
            context.bezierCurveTo(1.02, 0.42, 0.95, 0.75, 0.54, 0.99);
        } else {
            context.bezierCurveTo(0.2, 0.8, 0.02, 0.6, 0.03, 0.36);
            context.bezierCurveTo(0.04, 0.12, 0.3, top - 0.03, 0.5, top + Math.max(0, notch));
            context.bezierCurveTo(0.7, top - 0.03, 0.96, 0.12, 0.97, 0.36);
            context.bezierCurveTo(0.98, 0.6, 0.8, 0.8, 0.54, 0.99);
        }
        context.closePath();
        const colors = context.createLinearGradient(0, 1, 0, 0);
        colors.addColorStop(0.1, foot);
        colors.addColorStop(0.5, middle);
        colors.addColorStop(1, end);
        context.fillStyle = colors;
        context.fill();
        context.save();
        context.clip();

        // fine veins that fan out from the foot
        context.strokeStyle = end;
        context.globalAlpha = 0.45;
        context.lineWidth = 0.012;
        for (const side of [-0.34, -0.2, -0.07, 0.07, 0.2, 0.34]) {
            context.beginPath();
            context.moveTo(0.5 + side * 0.1, 0.9);
            context.quadraticCurveTo(0.5 + side * 1.1, 0.6, 0.5 + side, 0.2 + Math.abs(side) * 0.3);
            context.stroke();
        }
        context.restore();
        // a soft edge keeps petals of the same color apart
        context.globalAlpha = 0.3;
        context.strokeStyle = '#5a2a4a';
        context.lineWidth = 0.022;
        context.stroke();
    });
}

function paintHeart([light, dark]: [string, string]): MeshBasicMaterial {
    return paint(context => {
        context.fillStyle = dark;
        context.beginPath();
        context.arc(0.5, 0.5, 0.42, 0, 2 * Math.PI);
        context.fill();
        // dots in a spiral, as in a real one
        context.fillStyle = light;
        for (let i = 0; i < 60; i++) {
            const radius = 0.4 * Math.sqrt(i / 60);
            context.beginPath();
            context.arc(0.5 + radius * Math.cos(i * 2.4), 0.5 + radius * Math.sin(i * 2.4), 0.035, 0, 2 * Math.PI);
            context.fill();
        }
    });
}

/** One flower, from its bud until its last petal has let go. */
class Flower extends Group {

    private petals: { mesh: Mesh, delay: number }[];
    private heart: Mesh;
    private petal = pick(this.bloom.petals);
    private turned = MathUtils.random(0, 2 * Math.PI);
    private phase = MathUtils.random(0, 2 * Math.PI);
    private age = 0;
    private fading = 0;                     // seconds since it began to fade
    private openSecs = randomIn(OPEN_SECS);
    private fadeSecs = randomIn(FADE_SECS);

    /** @param size - how wide it is once open */
    constructor(private bloom: Bloom, readonly size: number, private staySecs: number) {
        super();
        const { kind } = bloom;
        this.petals = Array.from({ length: kind.petals }, (_, i) => {
            const mesh = new Mesh(petalShape, this.petal.material);
            mesh.rotation.z = 2 * Math.PI * (i + MathUtils.random(-0.12, 0.12)) / kind.petals;
            mesh.position.z = 0.002 * i;
            this.add(mesh);
            return { mesh, delay: Math.random() };
        });
        this.heart = new Mesh(heartShape, bloom.heart);
        this.heart.position.z = 0.002 * (kind.petals + 1);
        this.add(this.heart);
        this.pose(0);
    }

    get isGone(): boolean {
        return this.fading > this.fadeSecs + HEART_SECS;
    }

    /** Begin to fade now. */
    fade(): void {
        this.staySecs = Math.min(this.staySecs, this.age);
    }

    /**
     * @param air - how hard the wind blows on it, from -1 to 1
     * @param letGo - takes over a petal that falls
     */
    update(seconds: number, air: number, letGo: (petal: Mesh, image: number) => void): void {
        this.age += seconds;
        this.pose(air);
        if (this.age < this.staySecs) return;
        this.fading += seconds;
        const staying = this.petals.filter(({ delay }) => this.fading < delay * this.fadeSecs);
        for (const petal of this.petals) if (staying.indexOf(petal) < 0) letGo(petal.mesh, this.petal.image);
        this.petals = staying;
        const left = 1 - smoothstep(this.fading, this.fadeSecs, this.fadeSecs + HEART_SECS);
        this.heart.scale.setScalar(this.size * this.bloom.kind.heart * this.openAt(0) * left + 1e-4);
    }

    /** How far it has opened, from 0 to 1. @param delay - of a petal, as a share of the time */
    private openAt(delay: number): number {
        return smoothstep(this.age / this.openSecs, delay, delay + 0.6);
    }

    private pose(air: number): void {
        const { width, heart } = this.bloom.kind;
        const length = this.size / 2;
        this.rotation.z = this.turned + TURN * this.openAt(0.2)
            + SWAY * Math.sin(this.age * 0.8 + this.phase) + WIND_SWAY * air * (0.7 + 0.3 * Math.sin(this.age * 7 + this.phase));
        for (const { mesh, delay } of this.petals) {
            // a petal comes out of the bud narrow, and then spreads
            const long = this.openAt(0.15 + 0.1 * delay);
            const wide = this.openAt(0.25 + 0.15 * delay);
            mesh.scale.set(length * width * (0.25 + 0.75 * wide) * long + 1e-4, length * long + 1e-4, 1);
        }
        if (!this.fading) this.heart.scale.setScalar(this.size * heart * this.openAt(0) + 1e-4);
    }
}

/** A place for one flower after another. */
type Spot = {
    parent: Object3D,
    pickSize: () => number,
    /** @returns undefined if there is no room now */
    pickPlace: (size: number) => Vector3 | undefined,
    stay: number[],
    wait: number[],
    untilNext: number,
    flower?: Flower
};

export class ClockFlowers extends Group {

    private blooms: Bloom[];
    private ringSpots: Spot[];
    private handSpots: Spot[];
    private share = 1;                      // how many of the flowers there are in this season, from 0 to 1

    constructor(minuteHand: Object3D, hourHand: Object3D, private leafFall: LeafFall) {
        super();
        let image = 0;
        this.blooms = KINDS.map(kind => ({
            kind, petals: kind.colors.map(colors => ({ material: paintPetal(kind, colors), image: image++ })), heart: paintHeart(kind.heartColors)
        }));
        leafFall.setPetalImages(joinPetals(this.blooms.reduce<Petal[]>((all, { petals }) => all.concat(petals), [])));

        this.ringSpots = RING_SIZES.map(size => ({
            parent: this, pickSize: () => size * MathUtils.random(0.9, 1.1), pickPlace: size => this.pickRingPlace(size),
            stay: RING_SECS, wait: RING_WAIT_SECS, untilNext: randomIn(RING_FIRST_WAIT_SECS)
        }));
        const onHand = (parent: Object3D, from: number, to: number): Spot => ({
            parent, pickSize: () => randomIn(HAND_SIZES),
            pickPlace: () => new Vector3(MathUtils.random(-HAND_STRAY, HAND_STRAY), MathUtils.random(from, to), HAND_DEPTH),
            stay: HAND_SECS, wait: HAND_WAIT_SECS, untilNext: randomIn(HAND_FIRST_WAIT_SECS)
        });
        // clear of the tips, as they tell the time
        this.handSpots = [onHand(minuteHand, 2.4, 4.6), onHand(minuteHand, 5.4, 7.4), onHand(hourHand, 1.8, 3.8)];
    }

    /** @param month - see leafMonth(). Without it they bloom all year */
    setSeason(month?: number): void {
        if (month === undefined) this.share = 1;
        else if (month < SPRING[0] || month >= FALL[1]) this.share = 0;
        else this.share = FIRST_SHARE + (1 - FIRST_SHARE) * Math.min(
            clamp((month - SPRING[0]) / (SPRING[1] - SPRING[0]), 0, 1), clamp((FALL[1] - month) / (FALL[1] - FALL[0]), 0, 1));
    }

    /** @param canBloom - whether the clock has grown and is free of snow */
    update(seconds: number, canBloom: boolean): void {
        const share = canBloom ? this.share : 0;
        if (!share) this.leafFall.clearPetals();
        if (seconds > MAX_STEP_SECS) {
            this.catchUp(Math.min(seconds, LITTER_SECS), share);
            seconds = 0;
        }
        for (const spots of [this.ringSpots, this.handSpots]) {
            const count = Math.ceil(share * spots.length);
            spots.forEach((spot, i) => this.updateSpot(spot, seconds, i < count));
        }
    }

    /** Add the petals that would have fallen from the ring while the page was hidden. The flowers stay as they were. */
    private catchUp(seconds: number, share: number): void {
        const cycle = (RING_SECS[0] + RING_SECS[1] + RING_WAIT_SECS[0] + RING_WAIT_SECS[1]) / 2;
        for (const spot of this.ringSpots.slice(0, Math.ceil(share * this.ringSpots.length))) {
            for (let time = MathUtils.random(0, cycle); time < seconds; time += cycle) {
                const { kind, petals } = pick(this.blooms);
                const { image } = pick(petals);
                const length = spot.pickSize() / 2;
                for (let i = 0; i < kind.petals; i++) this.leafFall.addLyingPetal(image, length / IN_MARGIN, kind.width, time);
            }
        }
    }

    private updateSpot(spot: Spot, seconds: number, inBloom: boolean): void {
        const { flower } = spot;
        if (flower) {
            if (!inBloom) flower.fade();
            flower.update(seconds, this.leafFall.airAt(flower.getWorldPosition(new Vector3()).x), (petal, image) => this.letGo(petal, image));
            if (!flower.isGone) return;
            flower.removeFromParent();
            spot.flower = undefined;
            spot.untilNext = randomIn(spot.wait);
        } else if (inBloom && (spot.untilNext -= seconds) <= 0) {
            const size = spot.pickSize();
            const place = spot.pickPlace(size);
            if (!place) {
                spot.untilNext = randomIn(RING_WAIT_SECS);
                return;
            }
            spot.flower = new Flower(pick(this.blooms), size, randomIn(OPEN_SECS) + randomIn(spot.stay));
            spot.flower.position.copy(place);
            spot.parent.add(spot.flower);
        }
    }

    private pickRingPlace(size: number): Vector3 | undefined {
        const others = this.ringSpots.map(({ flower }) => flower).filter(flower => flower);
        for (let i = 0; i < 20; i++) {
            const angle = MathUtils.random(0, 2 * Math.PI);
            const radius = randomIn(RING_RADII);
            const place = new Vector3(radius * Math.cos(angle), radius * Math.sin(angle), randomIn(RING_DEPTHS));
            if (others.every(({ position, size: width }) =>
                Math.hypot(position.x - place.x, position.y - place.y) > (size + width) / 2 + RING_GAP)) return place;
        }
        return undefined;
    }

    private letGo(mesh: Mesh, image: number): void {
        this.leafFall.dropPetal(mesh, image, IN_MARGIN);
        mesh.removeFromParent();
    }
}
