import { Context, Point, mix, paintGlow, paintLeaf, smooth, trace } from "./forest-art";
import { Part, paintOval, paintPart, weave } from "./forest-animals-art";
import { MathUtils } from "./util";

/*
 * Paints the parts of the woodsman in woodsman.ts. He looks at the viewer. The parts of his head
 * have its middle at 0,0, and all fit on top of each other.
 */

const SKIN = '#f3c9a2';
const SKIN_STRANDS = ['#f9d8b8', '#eab98f', '#fbe0c4', '#efc199'];
const SKIN_DARK = '#c98a60';
const HAIR = ['#e3b04a', '#efc662', '#f6d67e', '#d9a03c', '#fbe39a', '#e8bc58'];
const HAIR_DARK = '#a87428';
const WOOL = '#b8452f';
const WOOL_STRANDS = ['#d1614a', '#9c3522', '#e07d5f', '#8a2e1e'];
const TWIG = '#4d3a22';

export const EYES: Point[] = [[-0.6, -0.16], [0.6, -0.16]];
const HEAD_AREA = [-2.7, 2.7, -2.3, 2.9] as const;

const random = MathUtils.random;
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

const paintHeadPart = (paint: (context: Context) => void) => paintPart(...HEAD_AREA, paint);

/** Paint a lock of hair that curls up at its end, over a dark edge that sets it apart from the others. */
function paintCurl(context: Context, x: number, y: number, size: number): void {
    const start = random(0, 2 * Math.PI);
    const turn = Math.random() < 0.5 ? -1 : 1;
    const path = Array.from({ length: 26 }, (_, i): Point => {
        const share = i / 25;
        const angle = start + turn * share * 3.3 * Math.PI;
        const radius = size * (1 - 0.8 * share);
        return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
    });
    paintOval(context, x, y, size, size, HAIR_DARK);
    const color = pick(HAIR);
    for (const [width, stroke] of [[0.17, color], [0.05, mix(color, '#fff4cc', 0.6)]] as const) {
        context.strokeStyle = stroke;
        context.lineWidth = width;
        trace(context, path);
        context.stroke();
    }
}

function paintCurls(context: Context, places: Point[], size: number): void {
    for (const [x, y] of places) paintCurl(context, x + random(-0.07, 0.07), y + random(-0.07, 0.07), size * random(0.85, 1.2));
}

/** @returns places on an arc over the head. Angles go from 0 on the right to PI on the left */
const arc = (count: number, from: number, to: number, radiusX: number, radiusY: number, y = 0) =>
    Array.from({ length: count }, (_, i): Point => {
        const angle = from + (to - from) * i / (count - 1);
        return [radiusX * Math.cos(angle), y + radiusY * Math.sin(angle)];
    });

export type HeadParts = { body: Part, back: Part, face: Part, features: Part, pupils: Part, lids: Part, fringe: Part, hat: Part, scarf: Part };

export function paintWoodsmanHead(): HeadParts {
    return {
        // his neck and shoulders, in a tunic. The tree hides the rest
        body: paintPart(-2.7, 2.7, -7, 0, context => {
            weave(context, [[0, -0.8], [0, -1.6], [0, -2.2]], [1, 1], SKIN_DARK, [SKIN_DARK, '#c07c50'], 8);
            weave(context, [[0, -1.75], [0, -2.4], [0, -4], [0, -6.8]], [1.3, 2.7, 3.2, 3.3, 3.3], '#5d6b34', ['#7f8a45', '#4a5628', '#95a058', '#6b5a35'], 40);
        }),
        // the hair behind his head, and his ears
        back: paintHeadPart(context => {
            paintOval(context, 0, 0.35, 1.7, 1.65, HAIR_DARK);
            paintCurls(context, arc(17, -0.5, Math.PI + 0.5, 1.72, 1.6, 0.3), 0.4);
            for (const side of [-1, 1]) {
                weave(context, [[side * 1.2, -0.3], [side * 1.6, -0.18], [side * 2.05, 0.18]], [0.55, 0.72, 0.5, 0.08], SKIN, SKIN_STRANDS, 9);
                weave(context, [[side * 1.45, -0.22], [side * 1.62, -0.14], [side * 1.88, 0.06]], [0.18, 0.28, 0.03], '#e0a078', ['#d08c64'], 3);
            }
        }),
        face: paintHeadPart(context => {
            weave(context, [[0, -1.32], [0, -0.7], [0, 0.2], [0, 1.1]], [1.3, 2.65, 2.98, 2.9, 2.6, 1.8], SKIN, SKIN_STRANDS, 44);
            for (const side of [-1, 1]) {
                context.globalAlpha = 0.4;
                paintOval(context, side * 0.95, -0.72, 0.36, 0.26, '#f08a72');
                context.globalAlpha = 1;
            }
        }),
        // what moves across his face as he turns his head
        features: paintHeadPart(context => {
            for (const [x, y] of EYES) {
                paintOval(context, x, y, 0.45, 0.51, SKIN_DARK);
                paintOval(context, x, y - 0.01, 0.41, 0.47, '#fffdf8');
                const side = Math.sign(x);
                weave(context, [[x - side * 0.26, y + 0.68], [x, y + 0.77], [x + side * 0.3, y + 0.66]], [0.06, 0.11, 0.04], '#c08a38', HAIR, 2);
            }
            // a small smile, under a button nose
            context.strokeStyle = '#b0563f';
            context.lineWidth = 0.08;
            trace(context, smooth([[-0.32, -0.9], [-0.14, -1], [0.14, -1], [0.32, -0.9]]));
            context.stroke();
            paintOval(context, 0, -0.62, 0.19, 0.15, '#dc9c74');
            paintOval(context, 0, -0.6, 0.17, 0.135, '#f4bd98');
            paintOval(context, -0.05, -0.56, 0.06, 0.04, '#fff0de');
        }),
        pupils: paintHeadPart(context => {
            for (const [x, y] of EYES) {
                paintOval(context, x, y, 0.3, 0.34, '#1f4f8f');
                paintOval(context, x, y, 0.26, 0.3, '#4a9be0');
                paintOval(context, x, y - 0.1, 0.17, 0.15, '#86c6f4');
                paintOval(context, x, y, 0.145, 0.18, '#10161f');
                paintOval(context, x + 0.09, y + 0.13, 0.085, 0.085, '#ffffff');
            }
        }),
        lids: paintHeadPart(context => {
            for (const [x, y] of EYES) {
                paintOval(context, x, y, 0.45, 0.51, '#eebd94');
                context.strokeStyle = '#a06a3c';
                context.lineWidth = 0.08;
                context.beginPath();
                context.arc(x, y + 0.12, 0.4, Math.PI * 1.17, Math.PI * 1.83);
                context.stroke();
            }
        }),
        // the curls over his forehead, with a few leaves caught in them
        fringe: paintHeadPart(context => {
            paintCurls(context, arc(9, 0.25, Math.PI - 0.25, 1.38, 1, 0.72), 0.36);
            paintCurls(context, arc(8, 0.4, Math.PI - 0.4, 1.05, 0.9, 1.05), 0.38);
            paintCurls(context, [[-0.5, 1.55], [0, 1.75], [0.5, 1.6], [0.15, 1.2]], 0.4);
            for (const [x, y, angle, color] of [[0.75, 1.6, 0.7, '#6aa63c'], [0.85, 1.55, -0.1, '#8dbb4a'], [-1.1, 1.3, 2.6, '#5b9440']] as const) {
                paintLeaf(context, x, y, 0.8, angle, color);
            }
        }),
        // a knitted hat, with an acorn for a bobble. His curls stick out below it
        hat: paintHeadPart(context => {
            weave(context, [[0.1, 2.2], [0.05, 1.85], [0, 1.4], [0, 0.8]], [0.7, 2.2, 2.9, 3.1], WOOL, WOOL_STRANDS, 40);
            weave(context, [[-1.68, 0.72], [-0.8, 0.93], [0, 0.99], [0.8, 0.93], [1.68, 0.72]], [0.55, 0.62, 0.62, 0.62, 0.55], '#e8d3a4', ['#fff0cc', '#c9ae78'], 9);
            context.strokeStyle = '#b89a62';
            context.lineWidth = 0.05;
            for (let x = -1.6; x <= 1.6; x += 0.2) {
                const y = 0.99 - 0.095 * x * x;
                trace(context, [[x, y - 0.25], [x, y + 0.25]]);
                context.stroke();
            }
            paintOval(context, 0.12, 2.35, 0.27, 0.3, '#b98238');
            paintOval(context, 0.12, 2.5, 0.33, 0.2, '#5f4322');
            weave(context, [[0.12, 2.62], [0.17, 2.82]], [0.09, 0.07], '#5f4322', ['#8a6a3c'], 1);
        }),
        // it reaches up to his nose
        scarf: paintHeadPart(context => {
            weave(context, [[-1.5, -0.98], [-0.7, -1.2], [0, -1.26], [0.7, -1.2], [1.5, -0.98]], [0.75, 0.9, 0.95, 0.9, 0.75], WOOL, WOOL_STRANDS, 20);
            context.strokeStyle = '#e8d3a4';
            context.lineWidth = 0.13;
            for (const x of [-1.2, -0.75, -0.25, 0.25, 0.75, 1.2]) {
                const y = -1.26 + 0.12 * x * x;
                trace(context, [[x - 0.05, y - 0.42], [x + 0.05, y + 0.42]]);
                context.stroke();
            }
        })
    };
}

/** Paint four fingers that hold on to the edge of the wood, from behind. They reach down from 0,0. */
export function paintFingers(): Part {
    return paintPart(-1, 1, -1.1, 0.5, context => {
        [0.48, 0.6, 0.58, 0.46].forEach((length, i) => {
            const x = (i - 1.5) * 0.35;
            const finger: Point[] = [[x, 0.12], [x * 1.04, -length * 0.5], [x * 1.08, -length]];
            weave(context, finger, [0.4, 0.42, 0.38], SKIN_DARK, [SKIN_DARK], 0);
            paintOval(context, x * 1.08, -length, 0.19, 0.19, SKIN_DARK);
            weave(context, finger, [0.3, 0.33, 0.29], SKIN, SKIN_STRANDS, 3);
            paintOval(context, x * 1.08, -length, 0.145, 0.145, SKIN);
            paintOval(context, x * 1.08, -length - 0.02, 0.085, 0.09, '#f3d3ae');
        });
    });
}

/** Paint a lantern made of twigs, which hangs down from 0,0. The flame is apart, as it flickers. */
export function paintLantern(): { lantern: Part, flame: Part, glow: Part } {
    return {
        lantern: paintPart(-0.9, 0.9, -2.2, 0.4, context => {
            context.globalAlpha = 0.55;
            paintOval(context, 0, -1.25, 0.5, 0.62, '#ffd98a');
            context.globalAlpha = 1;
            for (const bow of [-0.6, 0, 0.6]) {
                weave(context, [[bow * 0.5, -0.65], [bow, -1.25], [bow * 0.6, -1.85]], [0.09, 0.09], TWIG, ['#8a6a3c'], 1);
            }
            weave(context, [[-0.5, -1.88], [0.5, -1.88]], [0.24, 0.24], TWIG, ['#8a6a3c', '#6f5a35'], 4);
            weave(context, [[-0.42, -0.65], [0, -0.56], [0.42, -0.65]], [0.16, 0.28, 0.16], TWIG, ['#8a6a3c', '#6f5a35'], 4);
            context.strokeStyle = TWIG;
            context.lineWidth = 0.08;
            context.beginPath();
            context.ellipse(0, -0.35, 0.26, 0.4, 0, 0, 2 * Math.PI);
            context.stroke();
        }),
        flame: paintPart(-0.4, 0.4, -0.3, 0.8, context => {
            for (const [width, height, color] of [[0.24, 0.62, '#ff9a2e'], [0.17, 0.46, '#ffd35a'], [0.09, 0.28, '#fffbe0']] as const) {
                context.fillStyle = color;
                context.beginPath();
                context.moveTo(0, height);
                context.bezierCurveTo(width * 0.5, height * 0.6, width * 1.4, -0.12, 0, -0.14);
                context.bezierCurveTo(-width * 1.4, -0.12, -width * 0.5, height * 0.6, 0, height);
                context.fill();
            }
        }),
        glow: { texture: paintGlow(), area: { left: -6, right: 6, bottom: -6, top: 6 } }
    };
}
