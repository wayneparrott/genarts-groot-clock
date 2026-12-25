import { CanvasTexture } from "./three-component";
import { Area, Context, Point, createCanvas, mix, paintLeaf, paintLimb, smooth, toTexture, trace } from "./forest-art";
import { MathUtils } from "./util";

/*
 * Paints the wildflowers and mushrooms of the forest, in the units of the clock.
 */

export const FLOWERS_AREA: Area = { left: -30, right: 28, bottom: -24, top: -16 };
export const MUSHROOMS_AREA: Area = { left: 22, right: 42, bottom: -24, top: -2 };

type Kind = 'daisy' | 'bell' | 'poppy' | 'buttercup';

/** x and y of its foot, its height, and what kind it is */
type Flower = [number, number, number, Kind];

/** They stand in front of the leaf pile and the aardvark, but to the side of them. */
const FLOWERS: Flower[] = [
    [-27.4, -22.9, 3.6, 'daisy'], [-26.1, -23.2, 2.9, 'poppy'], [-24.9, -22.8, 3.9, 'bell'], [-22.6, -23.1, 3.3, 'daisy'],
    [-21.6, -22.6, 2.4, 'buttercup'], [-20.7, -23.2, 3.1, 'bell'], [-19.4, -22.8, 2.6, 'daisy'], [-18.2, -23.3, 2.1, 'poppy'],
    [-16.9, -22.9, 1.7, 'buttercup'], [16.4, -23.1, 1.8, 'buttercup'], [17.8, -22.8, 2.6, 'daisy'], [19.1, -23.2, 2.4, 'poppy'],
    [20.4, -22.8, 3.3, 'bell'], [21.7, -23.1, 2.9, 'daisy'], [22.9, -22.9, 2.2, 'buttercup']
];

/** How far a stem leans to the side at its top. */
const lean = ([x, , height]: Flower) => 0.18 * height * Math.sin(x * 2.3);

/** Where a butterfly can sit down. Bells hang their heads. */
export const BLOSSOMS: Point[] = FLOWERS.filter(([, , , kind]) => kind != 'bell')
    .map(flower => [flower[0] + lean(flower), flower[1] + flower[2]]);

/** x and y of its foot, its height, and how far its foot leans */
type Mushroom = [number, number, number, number];
const TOADSTOOLS: Mushroom[] = [[26.9, -22.9, 2.3, 0.25], [28.3, -22.7, 1.5, -0.2], [25.7, -23.2, 1.1, 0.15]];
const GLOWING: Mushroom[] = [
    [29.5, -22.9, 1.25, 0.2], [30.1, -23.1, 0.9, -0.1], [29.0, -23.3, 0.7, 0.15], [30.8, -22.9, 1.05, -0.2], [31.4, -23.2, 0.7, 0.1]
];
const BRACKETS: [number, number, number][] = [[30.1, -12.4, 1.5], [30.3, -11.1, 1.15], [30, -14, 1.2]]; // on the trunk

const random = MathUtils.random;

const STEM = '#5d8a3c';
const PETALS = {
    daisy: ['#ffffff', '#f4f1e4'],
    poppy: ['#e8624a', '#d94a3a', '#f07d5c'],
    buttercup: ['#f6cf3c', '#ffdd57', '#eebb2a'],
    bell: ['#7d74cf', '#9087df', '#6a60bd']
};
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function paintOval(context: Context, x: number, y: number, radiusX: number, radiusY: number, color: string, tilt = 0): void {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, tilt, 0, 2 * Math.PI);
    context.fill();
}

// ---- wildflowers

export function paintFlowers(): CanvasTexture {
    const context = createCanvas(FLOWERS_AREA, 44);
    for (const flower of FLOWERS) paintFlower(context, flower);
    return toTexture(context);
}

function paintFlower(context: Context, flower: Flower): void {
    const [x, y, height, kind] = flower;
    const tipX = x + lean(flower);
    const tipY = y + height;
    const stem = smooth([[x, y], [x + 0.2 * lean(flower), y + 0.5 * height], [tipX, tipY]]);
    for (let i = 0; i < 5; i++) {
        paintLeaf(context, x, y, random(0.5, 0.75) * height, Math.PI / 2 + (i - 2) * 0.35 + random(-0.1, 0.1), pick([STEM, '#6d9d45', '#4a7534']), 0.09);
    }
    context.strokeStyle = STEM;
    context.lineWidth = 0.09;
    trace(context, stem);
    context.stroke();

    const petals = PETALS[kind];
    if (kind == 'bell') {
        // small bells down one side of the bent tip
        const side = Math.sign(lean(flower)) || 1;
        for (let i = 0; i < 6; i++) {
            const [atX, atY] = stem[Math.round((stem.length - 1) * (1 - i * 0.085))];
            const size = 0.24 + 0.035 * i;
            const bellX = atX + side * (0.16 + 0.05 * i) * (i % 2 ? -0.6 : 1);
            context.fillStyle = pick(petals);
            context.beginPath();
            context.moveTo(bellX - size * 0.35, atY);
            context.quadraticCurveTo(bellX - size * 0.6, atY - size, bellX - size * 0.85, atY - size * 1.6);
            context.lineTo(bellX - size * 0.3, atY - size * 1.35);
            context.lineTo(bellX, atY - size * 1.65);
            context.lineTo(bellX + size * 0.3, atY - size * 1.35);
            context.lineTo(bellX + size * 0.85, atY - size * 1.6);
            context.quadraticCurveTo(bellX + size * 0.6, atY - size, bellX + size * 0.35, atY);
            context.fill();
        }
        return;
    }
    // seen a little from above, so the blossoms are flat
    const count = kind == 'daisy' ? 14 : 5;
    const size = kind == 'daisy' ? 0.62 : kind == 'poppy' ? 0.62 : 0.42;
    context.save();
    context.translate(tipX, tipY);
    context.scale(1, 0.72);
    const start = random(0, Math.PI);
    for (let i = 0; i < count; i++) {
        const angle = start + i / count * 2 * Math.PI;
        paintLeaf(context, 0, 0, size * random(0.92, 1.08), angle, petals[i % petals.length], kind == 'daisy' ? 0.3 : 0.95);
    }
    paintOval(context, 0, 0, size * 0.32, size * 0.32, kind == 'poppy' ? '#3d2a30' : kind == 'daisy' ? '#f0b92e' : '#d99a1c');
    if (kind == 'daisy') paintOval(context, -0.04, 0.05, 0.1, 0.09, '#ffd75e');
    context.restore();
}

// ---- mushrooms

export function paintMushrooms(): CanvasTexture {
    const context = createCanvas(MUSHROOMS_AREA, 44);
    for (const [x, y, size] of BRACKETS) paintBracket(context, x, y, size);
    for (const mushroom of TOADSTOOLS) paintMushroom(context, mushroom, '#c8402e', true);
    for (const mushroom of GLOWING) paintMushroom(context, mushroom, '#9fb8a6', false);
    // grass around their feet
    for (let x = 24.6; x < 32.2; x += 0.16) {
        paintLeaf(context, x, -23.5, random(0.5, 1.1), Math.PI / 2 + random(-0.4, 0.4), pick(['#6f7f3f', '#7f8f4a', '#5f7438']), 0.09);
    }
    return toTexture(context);
}

function paintMushroom(context: Context, [x, y, height, bend]: Mushroom, color: string, dotted: boolean): void {
    const capX = x + bend;
    const capY = y + height * 0.72;
    const width = height * (dotted ? 0.62 : 0.5);
    paintLimb(context, [[x, y], [x + bend * 0.3, y + height * 0.4], [capX, capY]],
        share => height * (0.24 - 0.09 * share), '#e9dfc6', 7, () => pick(['#cfc2a2', '#fffaf0']));
    // the gills, then the cap over them
    paintOval(context, capX, capY, width, height * 0.1, mix(color, '#f2e8d2', 0.65));
    const rise = height * (dotted ? 0.42 : 0.5);
    const cap = () => {
        context.beginPath();
        context.moveTo(capX - width, capY);
        context.bezierCurveTo(capX - width * 0.9, capY + rise * 1.25, capX + width * 0.9, capY + rise * 1.25, capX + width, capY);
        context.quadraticCurveTo(capX, capY - height * 0.09, capX - width, capY);
    };
    context.save();
    cap();
    context.fillStyle = color;
    context.fill();
    context.clip();
    paintOval(context, capX - width * 0.35, capY + rise * 0.65, width * 0.6, rise * 0.35, mix(color, '#ffffff', 0.25), 0.4);
    if (dotted) {
        for (const [dotX, dotY, size] of [[-0.55, 0.3, 0.1], [-0.15, 0.72, 0.12], [0.3, 0.45, 0.13], [0.68, 0.2, 0.09], [-0.15, 0.2, 0.09], [0.1, 0.92, 0.07]]) {
            paintOval(context, capX + dotX * width, capY + dotY * rise, size * width, size * width * 0.75, '#fff6e4');
        }
    }
    context.restore();
}

/** A shelf that grows out of the trunk. */
function paintBracket(context: Context, x: number, y: number, size: number): void {
    ['#8d6a42', '#b58d58', '#d8b983', '#f0e2c0'].forEach((color, i) => {
        const share = 1 - i * 0.08;
        paintOval(context, x, y - i * 0.09 * size, size * share, size * 0.3 * share, i == 3 ? '#efe3c6' : color);
        if (i < 3) return;
        paintOval(context, x, y - 0.12 * size, size * 0.68, size * 0.17, '#c49d66');
    });
}

/** The light of the small mushrooms at night. */
export function paintMushroomGlow(): CanvasTexture {
    const context = createCanvas(MUSHROOMS_AREA, 20);
    for (const [x, y, height, bend] of GLOWING) {
        const capY = y + height * 0.85;
        for (const [radius, color] of [[height * 2, '110, 235, 200'], [height * 0.6, '200, 255, 232']] as [number, string][]) {
            const gradient = context.createRadialGradient(x + bend, capY, 0, x + bend, capY, radius);
            gradient.addColorStop(0, `rgba(${color}, 0.55)`);
            gradient.addColorStop(0.4, `rgba(${color}, 0.2)`);
            gradient.addColorStop(1, `rgba(${color}, 0)`);
            context.fillStyle = gradient;
            context.fillRect(x + bend - radius, capY - radius, 2 * radius, 2 * radius);
        }
    }
    return toTexture(context);
}
