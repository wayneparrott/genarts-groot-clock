import { CanvasTexture } from "./three-component";
import { Area, Context, MIST, Point, createCanvas, mix, paintLimb, smooth, toTexture, trace } from "./forest-art";
import { MathUtils } from "./util";

/*
 * Paints the parts of the animals in forest-animals.ts. Each part turns around its 0,0. Animals seen
 * from the side look to the right.
 */

/** A part of an animal, and the area it covers. */
export type Part = { texture: CanvasTexture, area: Area };

const DETAIL = 48;

const random = MathUtils.random;

export function paintPart(left: number, right: number, bottom: number, top: number, paint: (context: Context) => void): Part {
    const area = { left, right, bottom, top };
    const context = createCanvas(area, DETAIL);
    paint(context);
    return { texture: toTexture(context), area };
}

/** @returns the part as it looks from farther away in the mist. @param share - from 0 to 1 */
export function fadePart({ texture, area }: Part, share: number): Part {
    const context = createCanvas(area, DETAIL);
    const { width, height } = context.canvas;
    context.resetTransform();
    context.drawImage(texture.image as HTMLCanvasElement, 0, 0);
    context.globalCompositeOperation = 'source-atop';
    context.globalAlpha = share;
    context.fillStyle = MIST;
    context.fillRect(0, 0, width, height);
    return { texture: toTexture(context), area };
}

/** Paint a part woven from vines, as the clock is. The width is given at even steps along it. */
export function weave(context: Context, points: Point[], widths: number[], color: string, strandColors: string[], strands: number): void {
    const widthAt = (share: number) => {
        const at = share * (widths.length - 1);
        const i = Math.min(widths.length - 2, Math.floor(at));
        return widths[i] + (widths[i + 1] - widths[i]) * (at - i);
    };
    paintLimb(context, points, widthAt, color, strands, () => strandColors[Math.floor(Math.random() * strandColors.length)]);
}

export function paintOval(context: Context, x: number, y: number, radiusX: number, radiusY: number, color: string, tilt = 0): void {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, tilt, 0, 2 * Math.PI);
    context.fill();
}

// ---- squirrel

const FUR = '#a3552a';
const FUR_STRANDS = ['#c9743a', '#7f3f1c', '#dd9450', '#8f4a22'];

export function paintSquirrel(): { body: Part, head: Part, tail: Part, hindLeg: Part, frontLeg: Part } {
    return {
        // from the rump, which is at 0,0
        body: paintPart(-0.8, 2.4, -0.8, 1.2, context => {
            weave(context, [[0, 0], [0.7, 0.16], [1.35, 0.26], [1.8, 0.42]], [1.02, 1.12, 0.9, 0.66, 0.5], FUR, FUR_STRANDS, 46);
            weave(context, [[0.45, -0.25], [1, -0.1], [1.65, 0.16]], [0.1, 0.26, 0.12], '#ecd2a8', ['#fff0d2', '#d9b483'], 8);
        }),
        head: paintPart(-0.7, 1.1, -0.7, 1.2, context => {
            for (const x of [0.02, 0.24]) {
                weave(context, [[x, 0.25], [x - 0.06, 0.55], [x - 0.12, 0.86]], [0.26, 0.2, 0.02], '#7f3f1c', FUR_STRANDS, 5);
            }
            weave(context, [[-0.2, 0.02], [0.2, 0.08], [0.56, -0.02], [0.78, -0.1]], [0.66, 0.78, 0.52, 0.2], FUR, FUR_STRANDS, 26);
            paintOval(context, 0.42, -0.17, 0.24, 0.1, '#ecd2a8', -0.2);
            paintOval(context, 0.34, 0.14, 0.1, 0.11, '#1d120a');
            paintOval(context, 0.37, 0.18, 0.03, 0.03, '#ffffff');
            paintOval(context, 0.82, -0.09, 0.06, 0.05, '#2a1710');
        }),
        tail: paintPart(-2.6, 0.8, -0.8, 2.9, context =>
            weave(context, [[0.1, 0], [-0.6, 0.2], [-1.15, 0.95], [-1.05, 1.75], [-1.5, 2.3]], [0.3, 0.8, 1.05, 1.05, 0.8, 0.1],
                '#b4622f', [...FUR_STRANDS, '#efb374'], 64)),
        hindLeg: paintPart(-0.6, 1, -1.1, 0.6, context => {
            weave(context, [[0, 0], [0.18, -0.3], [-0.02, -0.62], [0.12, -0.78]], [0.72, 0.62, 0.26, 0.16], FUR, FUR_STRANDS, 16);
            weave(context, [[0.02, -0.8], [0.3, -0.84], [0.56, -0.83]], [0.2, 0.17, 0.08], '#7f3f1c', FUR_STRANDS, 4);
        }),
        frontLeg: paintPart(-0.5, 0.8, -1.2, 0.5, context => {
            weave(context, [[0, 0], [-0.04, -0.4], [0.06, -0.86]], [0.36, 0.22, 0.13], FUR, FUR_STRANDS, 9);
            weave(context, [[0.05, -0.88], [0.18, -0.92], [0.3, -0.91]], [0.14, 0.13, 0.06], '#7f3f1c', FUR_STRANDS, 3);
        })
    };
}

// ---- deer

// it stands between the far trees, so the mist takes most of its color
const inMist = (color: string) => mix(color, MIST, 0.36);
const HIDE = inMist('#80583a');
const HIDE_STRANDS = ['#9a6c48', '#6a4630', '#a87c55'].map(inMist);
const HIDE_DARK = inMist('#5a4030');

export function paintDeer(): { body: Part, neck: Part, head: Part, thigh: Part, shin: Part } {
    return {
        // the middle of the body is at 0,0
        body: paintPart(-3, 3, -1.6, 1.6, context => {
            weave(context, [[-2, 0.15], [-1, 0.12], [0.4, 0], [1.6, 0.18], [2.15, 0.5]], [1.2, 1.75, 1.6, 1.75, 1.5, 0.9], HIDE, HIDE_STRANDS, 50);
            weave(context, [[-2.35, 0.55], [-2.62, 0.25], [-2.66, -0.15]], [0.3, 0.36, 0.08], '#f4f0e0', ['#ffffff', HIDE], 7);
        }),
        // from the shoulders up
        neck: paintPart(-1.2, 2.2, -1, 3.2, context =>
            weave(context, [[0, 0], [0.3, 0.8], [0.75, 1.65], [1.15, 2.45]], [1.25, 1.02, 0.72, 0.6], HIDE, HIDE_STRANDS, 28)),
        // from the top of the neck
        head: paintPart(-2.4, 1.9, -1.1, 2.8, context => {
            for (const [x, side] of [[-0.13, -1], [0.07, 1]]) {
                // an antler, which sweeps back and then forward, with three points
                weave(context, [[x, 0.3], [x - 0.35, 0.9], [x - 0.3 + side * 0.12, 1.65], [x + 0.25 + side * 0.15, 2.15]], [0.17, 0.13, 0.05], HIDE_DARK, HIDE_STRANDS, 3);
                weave(context, [[x - 0.3, 0.85], [x + 0.15, 1.15], [x + 0.3, 1.5]], [0.11, 0.04], HIDE_DARK, HIDE_STRANDS, 1);
                weave(context, [[x - 0.3 + side * 0.1, 1.45], [x - 0.65, 1.8], [x - 0.7, 2.15]], [0.1, 0.04], HIDE_DARK, HIDE_STRANDS, 1);
            }
            weave(context, [[-0.1, 0.05], [-0.5, 0.27], [-0.9, 0.27]], [0.16, 0.34, 0.05], HIDE, HIDE_STRANDS, 5);
            weave(context, [[-0.1, 0], [0.35, -0.09], [0.85, -0.33], [1.1, -0.45]], [0.68, 0.66, 0.42, 0.32], HIDE, HIDE_STRANDS, 18);
            paintOval(context, 1.21, -0.47, 0.1, 0.09, HIDE_DARK);
            paintOval(context, 0.35, 0.03, 0.08, 0.08, inMist('#1f1510'));
        }),
        thigh: paintPart(-0.8, 0.8, -2.2, 0.7, context =>
            weave(context, [[0, 0.2], [0.05, -0.7], [0, -1.75]], [0.95, 0.72, 0.32, 0.24], HIDE, HIDE_STRANDS, 14)),
        shin: paintPart(-0.5, 0.6, -2.2, 0.4, context => {
            weave(context, [[0, 0.05], [-0.03, -0.9], [0.02, -1.75]], [0.26, 0.17, 0.17], HIDE, HIDE_STRANDS, 6);
            weave(context, [[0, -1.68], [0.06, -1.92]], [0.2, 0.28], HIDE_DARK, HIDE_STRANDS, 2);
        })
    };
}

// ---- owl, seen from the front

const FEATHERS = '#7a5a3c';
const FEATHER_STRANDS = ['#9c7850', '#5a4029', '#b8946a', '#6b4c32'];
const FACE = '#c9ab80';

export function paintOwl(): { body: Part, head: Part, eyes: Part, lids: Part, wing: Part } {
    const eyes: Point[] = [[-0.36, 0.42], [0.36, 0.42]];
    return {
        // from its feet up
        body: paintPart(-1.3, 1.3, -0.5, 2.9, context => {
            weave(context, [[0, 0.05], [0, 0.7], [0, 1.5], [0, 2.3]], [0.7, 1.55, 1.8, 1.65, 1.2], FEATHERS, FEATHER_STRANDS, 46);
            // the pale breast, with rows of dark feathers
            weave(context, [[0, 0.3], [0, 1.1], [0, 2.1]], [0.5, 1.05, 1.05, 0.7], '#d8c096', ['#efdcb6', '#c4a577'], 20);
            context.strokeStyle = '#5a4029';
            context.lineWidth = 0.06;
            for (let row = 0; row < 6; row++) {
                const count = row % 2 ? 3 : 4;
                for (let i = 0; i < count; i++) {
                    context.beginPath();
                    context.arc((i - (count - 1) / 2) * 0.24 + random(-0.03, 0.03), 0.62 + row * 0.25, 0.09, Math.PI, 2 * Math.PI);
                    context.stroke();
                }
            }
            for (const side of [-1, 1]) {
                weave(context, [[side * 0.72, 2.05], [side * 0.9, 1.3], [side * 0.62, 0.25]], [0.3, 0.56, 0.5, 0.12], '#64472e', FEATHER_STRANDS, 16);
                for (const toe of [-0.13, 0, 0.13]) {
                    weave(context, [[side * 0.3 + toe * 0.5, 0.14], [side * 0.3 + toe, -0.02], [side * 0.3 + toe, -0.2]], [0.13, 0.1, 0.03], '#d9a441', ['#b07c24'], 1);
                }
            }
        }),
        // from the neck up
        head: paintPart(-1.3, 1.3, -0.7, 1.7, context => {
            for (const side of [-1, 1]) {
                weave(context, [[side * 0.5, 0.75], [side * 0.72, 1.1], [side * 0.86, 1.45]], [0.5, 0.3, 0.02], '#64472e', FEATHER_STRANDS, 8);
            }
            weave(context, [[-0.85, 0.36], [0, 0.42], [0.85, 0.36]], [0.7, 1.45, 1.6, 1.45, 0.7], FEATHERS, FEATHER_STRANDS, 50);
            for (const [x, y] of eyes) {
                paintOval(context, x, y, 0.46, 0.48, FACE);
                context.lineWidth = 0.035;
                for (let i = 0; i < 40; i++) {
                    const angle = random(0, 2 * Math.PI);
                    context.strokeStyle = ['#a5845a', '#e8d2a8', '#8a6a45'][i % 3];
                    context.beginPath();
                    context.moveTo(x + 0.27 * Math.cos(angle), y + 0.27 * Math.sin(angle));
                    context.lineTo(x + 0.45 * Math.cos(angle), y + 0.47 * Math.sin(angle));
                    context.stroke();
                }
            }
            weave(context, [[0, 0.36], [0, 0.18], [0, -0.02]], [0.1, 0.22, 0.02], '#d9a441', ['#f0c66a', '#a87420'], 4);
        }),
        eyes: paintPart(-1, 1, -0.2, 1, context => {
            for (const [x, y] of eyes) {
                paintOval(context, x, y, 0.27, 0.27, '#3a2514');
                paintOval(context, x, y, 0.24, 0.24, '#ffb91f');
                paintOval(context, x, y, 0.14, 0.14, '#140c06');
                paintOval(context, x + 0.06, y + 0.07, 0.045, 0.045, '#ffffff');
            }
        }),
        lids: paintPart(-1, 1, -0.2, 1, context => {
            for (const [x, y] of eyes) {
                paintOval(context, x, y, 0.28, 0.28, '#b39468');
                context.strokeStyle = '#4a321f';
                context.lineWidth = 0.06;
                context.beginPath();
                context.arc(x, y + 0.1, 0.27, Math.PI * 1.15, Math.PI * 1.85);
                context.stroke();
            }
        }),
        // the right one on the screen, from the shoulder
        wing: paintPart(-0.4, 4, -2, 0.8, context => {
            for (let i = 0; i < 9; i++) {
                const share = i / 8;
                const angle = -1.75 + 1.7 * share;
                const from: Point = [0.25 + 1.9 * share, 0.1 + 0.12 * share];
                const length = 1.25 + 0.45 * share;
                const to: Point = [from[0] + length * Math.cos(angle), from[1] + length * Math.sin(angle)];
                weave(context, [from, [(from[0] + to[0]) / 2 + 0.05, (from[1] + to[1]) / 2], to], [0.3, 0.42, 0.34, 0.06],
                    i % 2 ? '#6b4c32' : '#8a6845', FEATHER_STRANDS, 6);
            }
            weave(context, [[0, 0], [1, 0.3], [2.3, 0.2]], [0.6, 0.62, 0.34], FEATHERS, FEATHER_STRANDS, 22);
        })
    };
}

// ---- owl in flight, seen from the side

type WingParts = { arm: Part, hand: Part };

export function paintFlyingOwl(): { body: Part, tail: Part, head: Part, eye: Part, legs: Part, nearWing: WingParts, farWing: WingParts } {
    return {
        // level, with the middle of the body at 0,0
        body: paintPart(-2, 1.8, -1.2, 1.2, context => {
            weave(context, [[-1.5, 0.02], [-0.6, 0.02], [0.3, 0], [1.05, 0.12]], [0.4, 1.05, 1.4, 1.4, 1.05], FEATHERS, FEATHER_STRANDS, 46);
            weave(context, [[-1.15, -0.2], [-0.2, -0.36], [0.9, -0.2]], [0.2, 0.55, 0.62, 0.4], '#d8c096', ['#efdcb6', '#c4a577'], 14);
            context.strokeStyle = '#5a4029';
            context.lineWidth = 0.055;
            for (let i = 0; i < 14; i++) {
                const x = -0.85 + i * 0.13;
                context.beginPath();
                context.arc(x, -0.3 + (i % 2 ? 0.13 : -0.12) + 0.06 * x, 0.08, Math.PI / 2, 3 * Math.PI / 2);
                context.stroke();
            }
        }),
        // from the rump back
        tail: paintPart(-1.9, 0.4, -0.7, 0.7, context => {
            for (let i = 0; i < 5; i++) {
                const y = (i - 2) * 0.13;
                paintFeather(context, [0.1, y * 0.6], [-1.45 + 0.05 * Math.abs(i - 2), y * 1.6], 0.3, i % 2 ? '#6b4c32' : '#8a6845');
            }
        }),
        // from the neck. The face looks forward, so little of it shows
        head: paintPart(-1.1, 1.1, -0.9, 1.1, context => {
            weave(context, [[0.05, 0.45], [-0.25, 0.68], [-0.6, 0.78]], [0.4, 0.24, 0.02], '#64472e', FEATHER_STRANDS, 6);
            weave(context, [[-0.6, -0.02], [0, 0.05], [0.6, 0.02]], [0.8, 1.36, 1.46, 1.3, 0.75], FEATHERS, FEATHER_STRANDS, 40);
            paintOval(context, 0.5, 0, 0.32, 0.54, '#64472e');
            paintOval(context, 0.55, 0, 0.29, 0.49, FACE);
            context.lineWidth = 0.035;
            for (let i = 0; i < 26; i++) {
                const angle = random(0, 2 * Math.PI);
                context.strokeStyle = ['#a5845a', '#e8d2a8', '#8a6a45'][i % 3];
                context.beginPath();
                context.moveTo(0.57 + 0.16 * Math.cos(angle), 0.08 + 0.22 * Math.sin(angle));
                context.lineTo(0.55 + 0.28 * Math.cos(angle), 0.47 * Math.sin(angle));
                context.stroke();
            }
            weave(context, [[0.78, 0.02], [0.92, -0.1], [0.86, -0.27]], [0.16, 0.17, 0.02], '#d9a441', ['#f0c66a', '#a87420'], 3);
        }),
        eye: paintPart(0.2, 1, -0.3, 0.5, context => {
            paintOval(context, 0.6, 0.12, 0.16, 0.23, '#3a2514');
            paintOval(context, 0.61, 0.12, 0.135, 0.2, '#ffb91f');
            paintOval(context, 0.65, 0.12, 0.075, 0.12, '#140c06');
            paintOval(context, 0.67, 0.18, 0.03, 0.04, '#ffffff');
        }),
        legs: paintPart(-0.6, 0.8, -1.5, 0.4, context => {
            for (const x of [0.16, -0.06]) {
                weave(context, [[x * 0.5, 0], [x, -0.45], [x, -0.85]], [0.5, 0.36, 0.22], '#b89a6c', ['#d8c096', '#8a6845'], 7);
                for (const toe of [-0.12, 0.08, 0.26]) {
                    weave(context, [[x, -0.82], [x + toe * 0.8, -0.98], [x + toe, -1.16]], [0.13, 0.1, 0.03], '#d9a441', ['#b07c24'], 1);
                }
            }
        }),
        nearWing: paintWing(0),
        farWing: paintWing(0.35)
    };
}

/** Paint a feather with dark bars across it. */
function paintFeather(context: Context, from: Point, to: Point, width: number, color: string, shade = 0): void {
    const dark = (color: string) => mix(color, '#2a1d12', shade);
    const [x, y] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(x, y);
    const [acrossX, acrossY] = [-y / length, x / length];
    weave(context, [from, [from[0] + x / 2 + acrossX * 0.04, from[1] + y / 2 + acrossY * 0.04], to],
        [width * 0.8, width, width, width * 0.85, width * 0.15], dark(color), FEATHER_STRANDS.map(dark), 5);
    context.strokeStyle = dark('#432e1d');
    context.globalAlpha = 0.6;
    context.lineWidth = 0.09;
    for (const share of [0.45, 0.65, 0.84]) {
        const half = width * 0.4;
        const [middleX, middleY] = [from[0] + x * share, from[1] + y * share];
        context.beginPath();
        context.moveTo(middleX - acrossX * half, middleY - acrossY * half);
        context.lineTo(middleX + acrossX * half, middleY + acrossY * half);
        context.stroke();
    }
    context.globalAlpha = 1;
}

/**
 * Paint a wing that is held straight up: the arm from the shoulder, and the hand from the wrist.
 *
 * @param shade - darkens the wing on the far side
 */
function paintWing(shade: number): WingParts {
    const dark = (color: string) => mix(color, '#2a1d12', shade);
    const colorOf = (i: number) => i % 2 ? '#7a583a' : '#a07c54';
    const strands = FEATHER_STRANDS.map(dark);
    return {
        arm: paintPart(-2.2, 0.9, -0.5, 2.3, context => {
            for (let i = 0; i < 7; i++) {
                const y = 0.05 + i * 0.27;
                paintFeather(context, [0.1, y], [-1.35 - 0.05 * i, y + 0.02 * i], 0.44, colorOf(i), shade);
            }
            weave(context, [[-0.3, 0], [-0.3, 0.8], [-0.35, 1.75]], [0.8, 0.9, 0.75], dark('#7a5a3c'), strands, 20);
            weave(context, [[0.1, -0.1], [0.32, 0.8], [0.2, 1.7]], [0.6, 0.5, 0.42], dark('#64472e'), strands, 12);
        }),
        hand: paintPart(-2.2, 1, -0.5, 2.7, context => {
            for (let i = 0; i < 9; i++) {
                const share = i / 8;
                const angle = Math.PI * (0.98 - 0.45 * share);
                const from: Point = [-0.05 + 0.2 * share, 0.05 + 0.55 * share];
                const length = 1.55 + 0.25 * Math.sin(share * Math.PI * 0.8);
                paintFeather(context, from, [from[0] + length * Math.cos(angle), from[1] + length * Math.sin(angle)], 0.4, colorOf(i), shade);
            }
            weave(context, [[-0.35, 0], [-0.25, 0.5], [-0.05, 1.05]], [0.75, 0.6, 0.2], dark('#7a5a3c'), strands, 14);
            weave(context, [[0.18, -0.05], [0.24, 0.6], [0.12, 1.4]], [0.42, 0.34, 0.05], dark('#64472e'), strands, 8);
        })
    };
}

// ---- butterfly, seen from above with its head up

const BUTTERFLIES = [
    { wing: '#ee8a2c', vein: '#3a2216', dots: '#fff1d6' },
    { wing: '#5a92dc', vein: '#1f2f57', dots: '#e8f4ff' },
    { wing: '#f5d94e', vein: '#7a5a1c', dots: '#fffbe0' }
];

/** @param kind - 0 orange, 1 blue, 2 yellow */
export function paintButterfly(kind: number): { wing: Part, body: Part } {
    const { wing, vein, dots } = BUTTERFLIES[kind];
    return {
        // the right one, from the body
        wing: paintPart(-0.1, 1.3, -1.1, 1.2, context => {
            const wings: Point[][] = [
                [[0, -0.05], [0.45, -0.1], [0.8, -0.35], [0.72, -0.8], [0.4, -0.95], [0.12, -0.5]],
                [[0, 0.05], [0.35, 0.6], [0.85, 1.02], [1.15, 0.85], [1.0, 0.3], [0.55, -0.05]]
            ];
            for (const outline of wings) {
                const path = smooth([...outline, outline[0]]);
                trace(context, path);
                context.fillStyle = wing;
                context.fill();
                context.strokeStyle = vein;
                context.lineWidth = 0.09;
                context.stroke();
                context.lineWidth = 0.025;
                for (const [x, y] of outline.slice(1, -1)) {
                    context.beginPath();
                    context.moveTo(0, 0);
                    context.lineTo(x * 0.95, y * 0.95);
                    context.stroke();
                }
                for (const [x, y] of outline.slice(2, 4)) paintOval(context, x * 0.88, y * 0.88, 0.06, 0.06, dots);
            }
        }),
        body: paintPart(-0.4, 0.4, -0.7, 0.9, context => {
            weave(context, [[0, -0.55], [0, 0], [0, 0.42]], [0.07, 0.15, 0.13], '#2c2018', ['#4a382a'], 4);
            context.strokeStyle = '#2c2018';
            context.lineWidth = 0.03;
            for (const side of [-1, 1]) {
                context.beginPath();
                context.moveTo(0, 0.4);
                context.quadraticCurveTo(side * 0.06, 0.65, side * 0.24, 0.78);
                context.stroke();
            }
        })
    };
}
