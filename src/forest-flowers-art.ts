import { CanvasTexture } from "./three-component";
import { Area, Context, Point, createCanvas, paintLeaf, smooth, toTexture, trace } from "./forest-art";
import { MathUtils } from "./util";

/*
 * Paints the wildflowers of the forest, in the units of the clock.
 */

export const FLOWERS_AREA: Area = { left: -30, right: 28, bottom: -24, top: -16 };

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
