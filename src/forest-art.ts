import { CanvasTexture, Color, CatmullRomCurve3, ClampToEdgeWrapping, RepeatWrapping, Vector3 } from "./three-component";
import { leafStage, seasonColor } from "./leaf-seasons";
import { MathUtils } from "./util";

/*
 * Paints the pictures that the forest in forest.ts is put together from. Lengths are in the units of
 * the clock, with y up and the clock center at 0,0, as they look from `PAINTED_FROM` in src/forest.ts.
 */

/** The part of the view that a picture covers. Its 0,0 is what the picture turns around. */
export type Area = { left: number, right: number, bottom: number, top: number };

export type Point = [number, number];
export type Context = CanvasRenderingContext2D;

export const GROUND_TOP = -19;            // a little behind the pile of leaves
export const WOODS_TILE = 90;             // the far woods repeat after this
export const GROUND_TILE = 100;
export const ROPE_X = 4.3;                // the clock hangs from the branch here, on both sides
export const ROPE_Y = 17.7;

/** The branch that the clock hangs from, from the trunk to its tip. */
export const BRANCH: Point[] = [
    [31.9, 8], [26.7, 13.6], [17.5, 16.6], [7.4, 17.8], [-2.8, 17.6], [-12, 18.8], [-19.4, 17.5], [-25.3, 18.6]
];

const BRANCH_JOINT = 29;                  // the branch moves in the wind to the left of here
const BRANCH_REACH = 54;

/** @returns how much of the movement of its tip the branch follows at x */
export const branchShape = (x: number) => Math.min(1.2, Math.max(0, (BRANCH_JOINT - x) / BRANCH_REACH)) ** 2;

/** The same for a shader. */
export const BRANCH_SHAPE = `
    float branchShape(float x) {
        return pow(clamp((${BRANCH_JOINT.toFixed(1)} - x) / ${BRANCH_REACH.toFixed(1)}, 0.0, 1.2), 2.0);
    }`;

/** Thinner ones that grow from it, in view from where the camera starts. */
export const TWIGS: { points: Point[], width: number }[] = [
    { points: [[17.5, 16.4], [12.9, 19.8], [9.7, 24], [8, 28]], width: 1.1 },
    { points: [[-4.6, 17.7], [-8.3, 20.7], [-9.7, 24], [-12, 27]], width: 0.7 },
    { points: [[-13.8, 18.4], [-17, 15.7], [-21.2, 14.3]], width: 0.5 },
    { points: [[24.4, 14.3], [21.7, 11.5], [18, 10.4]], width: 0.65 }
];
export const twigWidth = (width: number) => (share: number) => width * (1 - 0.75 * share) + 0.05;

/** The trunk of the old tree, from the ground up. */
export const TRUNK: Point[] = [[35, -23], [32.3, -14.7], [31.1, -2.8], [32.3, 10.1], [33.5, 24], [32.5, 38]];
export const trunkWidth = (share: number) => 5.9 - 4.4 * share + 7.8 * (1 - share) ** 11;

/** The limbs of the crown, in view when zoomed out. The first one carries the trunk on up to the treetop. */
export const CROWN: { points: Point[], width: number }[] = [
    { points: [[32.8, 34], [32.4, 38], [31.3, 42.5], [32.6, 47], [31.8, 51.5]], width: 1.75 },
    { points: [[32.5, 18], [24, 27], [14, 31]], width: 2 },
    { points: [[33, 20], [42, 27], [50, 30]], width: 2 },
    { points: [[33, 26], [27, 34], [18.5, 39]], width: 1.6 },
    { points: [[33.2, 29], [39.5, 36], [49, 40]], width: 1.5 },
    { points: [[32.6, 36], [28, 41.5], [22, 45.5]], width: 1.1 },
    { points: [[32, 39], [36.5, 44], [43, 47.5]], width: 1 },
    { points: [[31.6, 43.5], [29.3, 48], [26.6, 51]], width: 0.7 }
];
export const CROWN_BASE = 30;             // the crown leans with the wind from here up

export const branchWidth = (share: number) => 3.2 * (1 - share) ** 0.8 + 0.3;

export const MIST = '#eef0d8';
const LEAF_COLORS = ['#3f7434', '#4f8a34', '#5b9440', '#6aa63c', '#8dbb4a', '#a9c552'];
const BARK = '#5c5139';
const VINE_COLORS = ['#6b5a35', '#4f6b35', '#7f8a45'];
const LEAVES_PER_AREA = 3.4;

/** The rows of far trees, from back to front. */
export const WOODS: { base: number, trees: number, width: number, color: string, mist: number, detail: number }[] = [
    { base: -13.8, trees: 26, width: 0.5, color: mix(MIST, '#4f7058', 0.16), mist: 0.6, detail: 8 },
    { base: -15.4, trees: 17, width: 0.9, color: mix(MIST, '#4f7058', 0.26), mist: 0.52, detail: 12 },
    { base: -17.1, trees: 10, width: 1.4, color: mix(MIST, '#4f7058', 0.39), mist: 0.44, detail: 16 },
    { base: -18.7, trees: 5, width: 2.1, color: mix(MIST, '#4f7058', 0.56), mist: 0.36, detail: 20 }
];
export const WOODS_AREA: Area = { left: 0, right: WOODS_TILE, bottom: -26, top: 40 };
export const WOODS_FLOOR_AREA: Area = { ...WOODS_AREA, top: -4 };
export const TREE_AREA: Area = { left: -44, right: 60, bottom: -25, top: 62 };
export const GROUND_AREA: Area = { left: 0, right: GROUND_TILE, bottom: -44, top: GROUND_TOP + 1 };
export const FERNS_AREA: Area = { left: -70, right: 70, bottom: -30, top: -13 };

const random = MathUtils.random;
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

export function mix(from: string, to: string, share: number): string {
    return '#' + new Color(from).lerp(new Color(to), share).getHexString();
}

function withAlpha(color: string, alpha: number): string {
    const { r, g, b } = new Color(color);
    return `rgba(${[r, g, b].map(part => Math.round(part * 255))}, ${alpha})`;
}

/** @param detail - pixels for each unit */
export function createCanvas(area: Area, detail: number): Context {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((area.right - area.left) * detail);
    canvas.height = Math.round((area.top - area.bottom) * detail);
    const context = canvas.getContext('2d');
    context.scale(detail, -detail);
    context.translate(-area.left, -area.top);
    context.lineCap = context.lineJoin = 'round';
    return context;
}

export function toTexture(context: Context, repeat = false): CanvasTexture {
    const texture = new CanvasTexture(context.canvas);
    texture.premultiplyAlpha = true;      // or the edges of a picture would get dark fringes
    texture.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
    return texture;
}

export function trace(context: Context, points: Point[]): void {
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
}

export function smooth(points: Point[]): Point[] {
    return new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)))
        .getPoints(points.length * 12)
        .map(({ x, y }) => [x, y] as Point);
}

/**
 * Paint a trunk or branch, and vines that wander along it as on the clock.
 *
 * @param widthAt - the width at a share from 0 to 1 of its length
 * @param strands - number of vines
 */
export function paintLimb(context: Context, points: Point[], widthAt: (share: number) => number, color: string,
    strands = 0, strandColor?: () => string): void {
    const path = smooth(points);
    const across = path.map((_, i): Point => {
        const [fromX, fromY] = path[Math.max(0, i - 1)];
        const [toX, toY] = path[Math.min(path.length - 1, i + 1)];
        const length = Math.hypot(toX - fromX, toY - fromY) || 1;
        return [(fromY - toY) / length, (toX - fromX) / length];
    });
    const halfWidths = path.map((_, i) => widthAt(i / (path.length - 1)) / 2);
    /** The path, moved aside by a share of its half width. */
    const beside = (shareAt: (i: number) => number) => path.map(([x, y], i): Point => {
        const shift = shareAt(i) * halfWidths[i];
        return [x + across[i][0] * shift, y + across[i][1] * shift];
    });

    context.fillStyle = color;
    trace(context, beside(() => 1).concat(beside(() => -1).reverse()));
    context.fill();
    context.beginPath();
    context.arc(path[0][0], path[0][1], halfWidths[0], 0, 2 * Math.PI);
    context.fill();

    for (let i = 0; i < strands; i++) {
        const middle = random(-0.95, 0.95);
        const wander = random(0.08, 0.35);
        const start = random(0, 2 * Math.PI);
        const turns = random(0.07, 0.3);
        context.strokeStyle = strandColor();
        context.globalAlpha = random(0.4, 0.8);
        context.lineWidth = random(0.045, 0.11);
        trace(context, beside(at => middle + wander * Math.sin(start + at * turns)));
        context.stroke();
    }
    context.globalAlpha = 1;
}

export function paintLeaf(context: Context, x: number, y: number, size: number, angle: number, color: string, plump = 0.42): void {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, 0);
    context.quadraticCurveTo(size / 2, -size * plump, size, 0);
    context.quadraticCurveTo(size / 2, size * plump, 0, 0);
    context.fill();
    context.restore();
}

/** A picture with leaves that change with the season. It is empty until it is painted. */
export type LeafyPicture = {
    texture: CanvasTexture,
    /** @param month - see leafMonth() */
    paint(month?: number): void
};

/** A painted leaf. Its place stays the same when it is painted anew. */
type Leaf = {
    x: number, y: number, size: number, angle: number, alpha: number, green: Color,
    seed: number, shade: number           // see leaf-seasons.ts
};

/**
 * Pick places for leaves inside an ellipse. The first ones, at the back, get the first colors.
 *
 * @param seed - leaves on the same part of a tree turn and fall at about the same time
 */
function growLeaves(x: number, y: number, radiusX: number, radiusY: number, colors: string[], seed: number,
    density = LEAVES_PER_AREA): Leaf[] {
    const count = Math.PI * radiusX * radiusY * density;
    const shade = Math.random();
    const leaves: Leaf[] = [];
    for (let i = 0; i < count; i++) {
        const offset = MathUtils.randomPointInCircle(1);
        const color = Math.floor(i / count * colors.length + random(-1.5, 1.5));
        leaves.push({
            x: x + offset.x * radiusX, y: y + offset.y * radiusY, size: random(0.5, 1.2),
            angle: random(0, 2 * Math.PI), alpha: random(0.55, 0.95),
            green: new Color(colors[Math.min(colors.length - 1, Math.max(0, color))]),
            seed: (seed + Math.random()) / 2, shade: (shade + Math.random()) / 2
        });
    }
    return leaves;
}

/** @param clear - how much of the colors of the season come through the mist, from 0 to 1 */
function paintLeaves(context: Context, leaves: Leaf[], month?: number, clear = 1): void {
    for (const { x, y, size, angle, alpha, green, seed, shade } of leaves) {
        const share = leafStage(month, seed).size;
        if (!share) continue;
        const color = green.clone().lerp(seasonColor(green, month, seed, shade), clear);
        context.globalAlpha = alpha;
        paintLeaf(context, x, y, size * share, angle, '#' + color.getHexString());
    }
    context.globalAlpha = 1;
}

function wipe(context: Context): void {
    context.save();
    context.resetTransform();
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    context.restore();
}

/** Paint a bare branch with twigs. */
function paintTwigs(context: Context, x: number, y: number, angle: number, length: number, width: number,
    color: string, forks = 3): void {
    const endX = x + length * Math.cos(angle);
    const endY = y + length * Math.sin(angle);
    const sag = length * 0.07;
    paintLimb(context, [[x, y], [(x + endX) / 2 + random(-0.08, 0.08) * length, (y + endY) / 2 - sag], [endX, endY]],
        share => width * (1 - 0.75 * share) + 0.02, color);
    if (!forks) return;
    for (let i = 0; i < 3; i++) {
        const share = random(0.35, 1);
        paintTwigs(context, x + (endX - x) * share, y + (endY - y) * share - sag * (1 - share),
            angle + random(-0.75, 0.75), length * random(0.35, 0.6), width * 0.45, color, forks - 1);
    }
}

/** Paint one row of far trees, without the ground. It repeats sideways. */
export function paintWoods({ base, trees, width, color, mist, detail }: typeof WOODS[number]): LeafyPicture {
    const margin = 16;                    // trees reach over the sides of the tile
    const leaves: Leaf[] = [];
    const wood = createCanvas({ ...WOODS_AREA, left: -margin, right: WOODS_TILE + margin }, detail);
    const colors = [color, mix(color, '#8fae5a', 0.35), mix(color, MIST, 0.25)];
    for (let i = 0; i < trees; i++) {
        const x = WOODS_TILE * (i + random(0.1, 0.9)) / trees;
        const height = random(35, 48);
        const lean = random(-0.05, 0.05) * height;
        const thickness = width * random(0.7, 1.25);
        paintLimb(wood,
            [[x, base], [x + lean * 0.2 + random(-0.3, 0.3), base + height * 0.3],
            [x + lean * 0.6 + random(-0.4, 0.4), base + height * 0.65], [x + lean, base + height]],
            share => thickness * (1 - 0.6 * share + 1.1 * (1 - share) ** 14), color);
        for (let j = 0; j < 6; j++) {
            const share = random(0.38, 0.9);
            const upward = random(0.25, 0.95);
            paintTwigs(wood, x + lean * share * share, base + height * share,
                Math.random() < 0.5 ? upward : Math.PI - upward, height * random(0.1, 0.24), thickness * 0.3, color);
        }
        const seed = Math.random();
        for (let j = 0; j < 4; j++) {
            leaves.push(...growLeaves(
                x + lean + random(-5, 5), base + height * random(0.76, 1), random(3, 6), random(2, 3.5), colors, seed, 2.4));
        }
    }

    const context = createCanvas(WOODS_AREA, detail);
    const texture = toTexture(context, true);
    const paint = (month?: number) => {
        wipe(context);
        for (const shift of [-WOODS_TILE, 0, WOODS_TILE]) {
            context.save();
            context.translate(shift - margin, WOODS_AREA.top);
            context.scale(1 / detail, -1 / detail);
            context.drawImage(wood.canvas, 0, 0);
            context.restore();
            context.save();
            context.translate(shift, 0);
            paintLeaves(context, leaves, month, 1 - 0.8 * mist);
            context.restore();
        }
        texture.needsUpdate = true;
    };
    return { texture, paint };
}

/** Paint the ground that a row of far trees stands on, and the mist over it. They are apart, as trees fade behind the clock. */
export function paintWoodsFloor({ base, mist, detail }: typeof WOODS[number]): CanvasTexture {
    const context = createCanvas(WOODS_FLOOR_AREA, detail);
    context.fillStyle = mix(MIST, '#8ea35c', 0.1 + 0.5 * (1 - mist));
    context.beginPath();
    context.moveTo(0, WOODS_AREA.bottom);
    for (let x = 0; x <= WOODS_TILE; x++) {
        context.lineTo(x, base + 0.35 + 0.3 * Math.sin(x / WOODS_TILE * 6 * Math.PI + base));
    }
    context.lineTo(WOODS_TILE, WOODS_AREA.bottom);
    context.fill();
    paintMist(context, base + 1.8, 7, mist, WOODS_TILE);
    return toTexture(context, true);
}

function paintMist(context: Context, y: number, reach: number, strength: number, width: number): void {
    const gradient = context.createLinearGradient(0, y - reach, 0, y + reach);
    gradient.addColorStop(0, withAlpha(MIST, 0));
    gradient.addColorStop(0.5, withAlpha(MIST, strength));
    gradient.addColorStop(1, withAlpha(MIST, 0));
    context.fillStyle = gradient;
    context.fillRect(0, y - reach, width, 2 * reach);
}

/** Paint the grass under the clock. It repeats sideways, and its lowest row goes on downward. */
export function paintGround(): CanvasTexture {
    const context = createCanvas(GROUND_AREA, 20);
    const { bottom } = GROUND_AREA;
    const gradient = context.createLinearGradient(0, GROUND_TOP, 0, bottom);
    gradient.addColorStop(0, '#c3c48c');
    gradient.addColorStop(0.08, '#a9ad69');
    gradient.addColorStop(1, '#8b9553');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(0, bottom);
    for (let x = 0; x <= GROUND_TILE; x++) {
        context.lineTo(x, GROUND_TOP + 0.15 * Math.sin(x / GROUND_TILE * 10 * Math.PI));
    }
    context.lineTo(GROUND_TILE, bottom);
    context.fill();
    for (let i = 0; i < 900; i++) {
        // keep clear of the lowest row, which is stretched
        paintGrass(context, random(1, GROUND_TILE - 1), random(bottom + 0.5, GROUND_TOP - 3.2));
    }
    return toTexture(context, true);
}

function paintGrass(context: Context, x: number, y: number): void {
    const height = random(0.6, 1.8);
    const lean = random(-0.4, 0.4) * height;
    context.strokeStyle = pick(['#6d8f3e', '#88a54a', '#7c8f46', '#a3b45c']);
    context.globalAlpha = random(0.4, 0.8);
    context.lineWidth = random(0.04, 0.09);
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + lean * 0.2, y + height * 0.6, x + lean, y + height);
    context.stroke();
    context.globalAlpha = 1;
}

/** Paint the old tree and the branch that the clock hangs from, without leaves. */
export function paintTree(): CanvasTexture {
    const context = createCanvas(TREE_AREA, 24);
    const strandColor = () => Math.random() < 0.25 ?
        mix('#6f6a45', '#5d7a3c', 0.6) : mix('#4a3a2a', '#8d7a4e', random(0.1, 0.9));
    const branches: { points: Point[], width: number }[] = [
        ...TWIGS,
        ...CROWN,
        // roots
        { points: [[32.3, -18.4], [29.5, -21], [24.9, -22.3]], width: 1.6 },
        { points: [[36, -18.4], [40, -21.2], [44, -22]], width: 1.6 }
    ];
    // blades of grass hide the foot of the tree
    context.beginPath();
    context.moveTo(TREE_AREA.left, TREE_AREA.top);
    for (let x = TREE_AREA.left; x < TREE_AREA.right; x += 0.3) {
        context.lineTo(x, -22.3 + random(-0.1, 0.1));
        context.lineTo(x + random(0, 0.3), -22.3 + random(0.3, 1.3));
    }
    context.lineTo(TREE_AREA.right, TREE_AREA.top);
    context.clip();
    // thin twigs among the leaves, which show when these are gone
    for (let x = -23; x < 26; x += random(2, 3.6)) {
        paintTwigs(context, x, branchTop(x).y - 0.2, Math.PI / 2 + random(-0.8, 0.8), random(4, 7.5), 0.42, BARK, 2);
    }
    // and long ones past the tip of the branch, or the leaves there would float in the air
    const [tipX, tipY] = BRANCH[BRANCH.length - 1];
    for (const angle of [2.35, 2.75, 3]) paintTwigs(context, tipX + 0.8, tipY - 0.2, angle, random(10, 13), 0.6, BARK, 3);
    for (const { points } of CROWN) {
        for (const [x, y] of smooth(points).filter((_, i) => i > 6 && i % 5 == 0)) {
            paintTwigs(context, x, y, Math.PI / 2 + random(-1.1, 1.1), random(4.5, 8), 0.5, BARK, 2);
        }
        // each limb ends in a few twigs, or it would look sawn off
        const [endX, endY] = points[points.length - 1];
        const [fromX, fromY] = points[points.length - 2];
        const along = Math.atan2(endY - fromY, endX - fromX);
        for (const turn of [-0.45, 0.05, 0.5]) {
            paintTwigs(context, endX, endY, along + turn + random(-0.1, 0.1), random(4, 6), 0.42, BARK, 2);
        }
    }
    for (const { points, width } of branches) paintLimb(context, points, twigWidth(width), BARK, width * 16, strandColor);
    paintLimb(context, BRANCH, branchWidth, BARK, 80, strandColor);
    paintLimb(context, TRUNK, trunkWidth, BARK, 190, strandColor);

    // the vines of the clock are wound around the branch
    for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
            context.strokeStyle = pick(VINE_COLORS);
            context.lineWidth = random(0.06, 0.11);
            context.beginPath();
            context.ellipse(side * ROPE_X + random(-0.45, 0.45), ROPE_Y, random(0.25, 0.4), 1.25, random(-0.25, 0.25), 0, 2 * Math.PI);
            context.stroke();
        }
    }
    return toTexture(context);
}

/** Paint the leaves of the old tree. They are apart from the wood, so that they can sway. */
export function paintFoliage(): LeafyPicture {
    const context = createCanvas(TREE_AREA, 24);
    const leaves: Leaf[] = [];
    const trails: Point[][] = [];
    for (const [x, y, radiusX, radiusY] of [
        [14, 30, 10, 6], [25, 35, 11, 8], [37, 38, 12, 8], [47, 30, 11, 7],
        [19.5, 43, 9, 5.5], [33, 45, 10, 7], [48, 42, 9.5, 6.5], [25.5, 49.5, 9, 5.5], [40.5, 49, 9, 5.5], [32.5, 54, 9, 4.8],
        [2, 27, 9, 4], [-13, 26.5, 8, 4],
        [-34, 22, 7.8, 5], [-24.9, 20, 8.8, 3.2], [-14.7, 21.2, 6.9, 2.3], [-7.4, 22.1, 5.5, 1.9],
        [9.7, 22.6, 6.9, 2.2], [20.3, 20.3, 7.8, 3], [31.3, 20.7, 8.8, 4.1], [-21.2, 14.5, 3.2, 1.3], [18, 10.4, 3, 1.2]
    ]) {
        leaves.push(...growLeaves(x, y, radiusX, radiusY, LEAF_COLORS, Math.random()));
    }
    for (const [x, y] of [[-23, 17.7], [-20, 14.4], [-17, 17.7], [-11, 18], [13.4, 16.6], [18, 10.7], [22.6, 14.3], [28.6, 11.4]]) {
        const trail = growTrail(x, y, random(3.7, 8.5));
        trails.push(trail.path);
        leaves.push(...trail.leaves);
    }
    const texture = toTexture(context);
    const paint = (month?: number) => {
        wipe(context);
        context.strokeStyle = '#5b6d35';
        context.lineWidth = 0.06;
        for (const path of trails) {
            trace(context, path);
            context.stroke();
        }
        paintLeaves(context, leaves, month);
        texture.needsUpdate = true;
    };
    return { texture, paint };
}

/** Shape a leafy vine that hangs down. */
function growTrail(x: number, y: number, length: number): { path: Point[], leaves: Leaf[] } {
    const drift = random(-1.1, 1.1);
    const path = smooth([[x, y], [x + random(-0.4, 0.4), y - length * 0.35], [x + drift * 0.6, y - length * 0.7], [x + drift, y - length]]);
    const leaves = path.filter(() => Math.random() < 0.7).map(([leafX, leafY], i): Leaf => ({
        x: leafX, y: leafY, size: random(0.4, 0.75) * (1 - 0.4 * i / path.length),
        angle: -Math.PI / 2 + random(-1.2, 1.2), alpha: 1, green: new Color(pick(LEAF_COLORS)),
        seed: Math.random(), shade: Math.random()
    }));
    return { path, leaves };
}

/** Paint the ferns at the front. They leave the middle free for the pile of leaves. */
export function paintFerns(): CanvasTexture {
    const context = createCanvas(FERNS_AREA, 24);
    const ferns = [[-36, -23, 6], [-31, -24, 6.6], [-24.5, -24.6, 4.6], [24.6, -24.4, 4.8]];
    for (let x = 42; x < 64; x += random(4, 9)) {
        ferns.push([x, random(-25, -22.5), random(4.5, 7)], [-x, random(-25, -22.5), random(4.5, 7)]);
    }
    for (const [x, y, size] of ferns) paintFern(context, x, y, size);
    return toTexture(context);
}

function paintFern(context: Context, x: number, y: number, size: number): void {
    const colors = ['#4a7534', '#5b8a3c', '#6d9d45', '#7fae4b'];
    const fronds = 9;
    for (let i = 0; i < fronds; i++) {
        const angle = Math.PI / 2 + (i - (fronds - 1) / 2) * 0.29 + random(-0.07, 0.07);
        const length = size * random(0.85, 1.15);
        const sideways = Math.cos(angle);
        const color = pick(colors);
        const path = smooth([
            [x, y],
            [x + length * 0.5 * sideways, y + length * 0.75 * Math.sin(angle)],
            [x + length * 1.15 * sideways, y + length * (0.8 * Math.sin(angle) - 0.42 * Math.abs(sideways))]
        ]);
        context.strokeStyle = color;
        context.lineWidth = 0.07;
        trace(context, path);
        context.stroke();
        for (let j = 5; j < path.length - 1; j += 2) {
            const [fromX, fromY] = path[j];
            const along = Math.atan2(path[j + 1][1] - fromY, path[j + 1][0] - fromX);
            const leaf = size * 0.24 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * j / path.length)) + 0.12;
            for (const side of [-1, 1]) paintLeaf(context, fromX, fromY, leaf, along + side * 1.05, color, 0.13);
        }
    }
}

/** Paint a light beam that fades out at its sides and its lower end. */
export function paintBeam(): CanvasTexture {
    const context = createCanvas({ left: 0, right: 1, bottom: 0, top: 1 }, 128);
    const sides = context.createLinearGradient(0, 0, 1, 0);
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
        sides.addColorStop(i / steps, `rgba(255, 247, 204, ${Math.sin(Math.PI * i / steps) ** 2})`);
    }
    context.fillStyle = sides;
    context.fillRect(0, 0, 1, 1);
    const down = context.createLinearGradient(0, 1, 0, 0);
    down.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
    down.addColorStop(0.3, 'black');
    down.addColorStop(1, 'transparent');
    context.globalCompositeOperation = 'destination-in';
    context.fillStyle = down;
    context.fillRect(0, 0, 1, 1);
    return toTexture(context);
}

/** Paint a round glow. */
export function paintGlow(): CanvasTexture {
    const context = createCanvas({ left: -1, right: 1, bottom: -1, top: 1 }, 64);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, 'rgba(255, 253, 236, 1)');
    gradient.addColorStop(0.5, 'rgba(255, 253, 236, 0.6)');
    gradient.addColorStop(1, 'rgba(255, 253, 236, 0)');
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
    return toTexture(context);
}

/** Paint the face of a full moon, 1 in radius. The forest adds its phase and the shine around it. */
export function paintMoon(): CanvasTexture {
    const context = createCanvas({ left: -1, right: 1, bottom: -1, top: 1 }, 128);
    const face = context.createRadialGradient(-0.2, 0.26, 0.1, 0, 0, 1);
    face.addColorStop(0, '#fffbe9');
    face.addColorStop(0.7, '#f1efdc');
    face.addColorStop(1, '#cbd8dc');
    context.fillStyle = face;
    context.fillRect(-1, -1, 2, 2);
    // the dark plains of the moon
    for (const [x, y, radius] of [[-0.1, 0.1, 0.3], [-0.55, 0.5, 0.34], [-0.2, 0.78, 0.2], [0.55, 0.55, 0.3], [0.8, 0.1, 0.22],
        [-0.84, -0.05, 0.22], [-0.5, -0.65, 0.26], [0.25, -0.82, 0.24], [0.7, -0.5, 0.18]]) {
        for (let i = 0; i < 6; i++) {
            const offset = MathUtils.randomPointInCircle(radius * 0.4);
            const size = radius * random(0.5, 1);
            const plain = context.createRadialGradient(x + offset.x, y + offset.y, 0, x + offset.x, y + offset.y, size);
            plain.addColorStop(0, 'rgba(134, 158, 176, 0.13)');
            plain.addColorStop(0.6, 'rgba(134, 158, 176, 0.1)');
            plain.addColorStop(1, 'rgba(134, 158, 176, 0)');
            context.fillStyle = plain;
            context.fillRect(-1, -1, 2, 2);
        }
    }
    return toTexture(context);
}

/** @returns the height of the upper side of the branch at x, and its slope */
export function branchTop(x: number): { y: number, slope: number } {
    const { y, slope, thickness } = branchAt(x);
    return { y: y + thickness / 2, slope };
}

/** @returns the height of the lower side of the branch at x */
export function branchUnderside(x: number): number {
    const { y, thickness } = branchAt(x);
    return y - thickness / 2;
}

function branchAt(x: number): { y: number, slope: number, thickness: number } {
    const path = smooth(BRANCH);
    const next = Math.min(path.length - 1, Math.max(1, path.findIndex(point => point[0] <= x)));
    const [fromX, fromY] = path[next];
    const [toX, toY] = path[next - 1];
    const slope = (toY - fromY) / (toX - fromX);
    const thickness = branchWidth(next / (path.length - 1)) * Math.hypot(1, slope);
    return { y: fromY + (x - fromX) * slope, slope, thickness };
}

/** A bank of mist that repeats sideways and fades out at the top and the bottom. */
export function paintMistBank(): CanvasTexture {
    const context = createCanvas({ left: 0, right: 1, bottom: 0, top: 1 }, 256);
    for (let i = 0; i < 46; i++) {
        const radius = MathUtils.random(0.08, 0.2);
        const x = Math.random();
        const y = 0.5 + MathUtils.random(-0.5, 0.5) * (0.9 - 2 * radius);
        for (const left of [x - 1, x, x + 1]) {
            context.save();
            context.translate(left, y);
            context.scale(1, 0.7);
            const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
            gradient.addColorStop(0, 'rgba(240, 244, 236, 0.3)');
            gradient.addColorStop(0.5, 'rgba(240, 244, 236, 0.13)');
            gradient.addColorStop(1, 'rgba(240, 244, 236, 0)');
            context.fillStyle = gradient;
            context.fillRect(-radius, -radius, 2 * radius, 2 * radius);
            context.restore();
        }
    }
    return toTexture(context, true);
}
