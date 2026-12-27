import { BufferAttribute, Color, Group, Line, LineDashedMaterial, Vector3 } from "./three-component";
import { MathUtils, ThreeUtils } from "./util";
import { gsap } from "gsap";


const POINTS_PER_UNIT = 14;               // where a vine can bend, for each unit of its length
const SHADE = 0.25;                       // how much vines differ in brightness

const FROM_COLOR = new Color('#17541f');
const TO_COLOR = new Color('#7a3d10');

export type Glyph = { width: number, strokes: number[][][] };

// The lettering below is made of strokes, [x,y] points a vine grows through. A capital is 1 high
// and stands on y = 0.

// Handwriting. A stroke that starts with JOIN carries on from the first stroke of the letter
// before, unless that is a capital.
const JOIN: number[] = [];
export const SCRIPT: { [letter: string]: Glyph } = {
    W: { width: 1.16, strokes: [[[-0.06, 0.86], [0.03, 0.99], [0.12, 0.9], [0.19, 0.5], [0.3, 0.02], [0.45, 0.4], [0.6, 0.78], [0.67, 0.4], [0.78, 0.02], [0.94, 0.45], [1.04, 0.82], [1.12, 1]]] },
    ' ': { width: 0.3, strokes: [] },
    H: { width: 0.82, strokes: [[[0.1, 0.98], [0.12, 0.66], [0.1, 0.33], [0.04, 0]], [[0.74, 1], [0.7, 0.66], [0.68, 0.33], [0.72, 0]], [[-0.02, 0.46], [0.22, 0.56], [0.48, 0.5], [0.78, 0.56]]] },
    N: { width: 0.84, strokes: [[[0.02, 0], [0.08, 0.34], [0.12, 0.68], [0.14, 0.98], [0.34, 0.66], [0.52, 0.32], [0.68, 0.02], [0.7, 0.36], [0.74, 0.72], [0.84, 1.02]]] },
    Y: { width: 0.72, strokes: [[[0, 1], [0.06, 0.72], [0.22, 0.54], [0.42, 0.62], [0.58, 0.82], [0.66, 1], [0.6, 0.7], [0.5, 0.34], [0.36, 0.06], [0.16, -0.04]]] },
    w: { width: 0.72, strokes: [[JOIN, [0.05, 0.5], [0.05, 0.2], [0.16, 0], [0.28, 0.12], [0.34, 0.44], [0.36, 0.14], [0.48, 0], [0.6, 0.16], [0.63, 0.5], [0.74, 0.44]]] },
    p: { width: 0.52, strokes: [[JOIN, [0.06, 0.5], [0.05, 0.2], [0.03, -0.14], [0, -0.44], [0.05, -0.1], [0.08, 0.26], [0.2, 0.49], [0.36, 0.46], [0.42, 0.26], [0.34, 0.06], [0.2, 0], [0.1, 0.06], [0.28, -0.01], [0.52, 0.12]]] },
    P: { width: 0.7, strokes: [[[0.2, 0.93], [0.17, 0.62], [0.12, 0.3], [0.04, 0.02]], [[-0.06, 0.76], [0.06, 0.93], [0.3, 1.01], [0.56, 0.95], [0.67, 0.77], [0.58, 0.57], [0.37, 0.46], [0.14, 0.47]]] },
    V: { width: 0.74, strokes: [[[-0.04, 0.88], [0.05, 1], [0.14, 0.86], [0.24, 0.42], [0.34, 0.02], [0.47, 0.4], [0.6, 0.8], [0.72, 1.02], [0.82, 0.98]]] },
    T: { width: 0.62, strokes: [[[-0.04, 0.84], [0.08, 0.99], [0.32, 0.95], [0.58, 0.96], [0.82, 1.06]], [[0.42, 0.95], [0.4, 0.62], [0.36, 0.28], [0.26, 0.02], [0.12, 0.04]]] },
    i: { width: 0.27, strokes: [[JOIN, [0.05, 0.5], [0.05, 0.2], [0.15, 0], [0.27, 0.12]]] }, // the dot is up to the writer
    m: { width: 0.8, strokes: [[JOIN, [0.05, 0.5], [0.05, 0.26], [0.05, 0], [0.08, 0.28], [0.19, 0.48], [0.29, 0.45], [0.32, 0.26], [0.32, 0], [0.35, 0.28], [0.46, 0.48], [0.57, 0.45], [0.61, 0.28], [0.61, 0.07], [0.7, 0], [0.8, 0.12]]] },
    a: { width: 0.54, strokes: [[JOIN, [0.38, 0.43], [0.22, 0.52], [0.07, 0.38], [0.04, 0.14], [0.16, 0], [0.31, 0.13], [0.39, 0.46], [0.37, 0.14], [0.45, 0], [0.55, 0.12]]] },
    y: { width: 0.5, strokes: [[JOIN, [0.05, 0.5], [0.05, 0.2], [0.17, 0.05], [0.31, 0.16], [0.39, 0.5], [0.37, 0.1], [0.32, -0.3], [0.19, -0.44], [0.1, -0.32], [0.24, -0.1], [0.5, 0.14]]] },
    n: { width: 0.54, strokes: [[JOIN, [0.05, 0.5], [0.05, 0.26], [0.05, 0], [0.08, 0.28], [0.2, 0.48], [0.32, 0.46], [0.36, 0.28], [0.36, 0.07], [0.45, 0], [0.55, 0.12]]] },
    e: { width: 0.46, strokes: [[JOIN, [0.2, 0.24], [0.34, 0.36], [0.28, 0.51], [0.13, 0.48], [0.03, 0.26], [0.1, 0.05], [0.25, 0], [0.38, 0.06], [0.48, 0.18]]] },
    r: { width: 0.42, strokes: [[[0.03, 0.52], [0.05, 0.26], [0.05, 0], [0.08, 0.26], [0.18, 0.44], [0.32, 0.52], [0.42, 0.46]]] },
    o: { width: 0.58, strokes: [[JOIN, [0.27, 0.52], [0.09, 0.43], [0.02, 0.24], [0.1, 0.05], [0.25, 0], [0.4, 0.09], [0.46, 0.28], [0.4, 0.45], [0.27, 0.52], [0.42, 0.44], [0.56, 0.46]]] },
    k: { width: 0.5, strokes: [[[0.06, 1.02], [0.05, 0.7], [0.05, 0.35], [0.05, 0]], [[0.4, 0.54], [0.24, 0.38], [0.07, 0.25], [0.2, 0.22], [0.32, 0.06], [0.48, 0.02]]] },
    s: { width: 0.4, strokes: [[[0.36, 0.45], [0.2, 0.53], [0.07, 0.42], [0.14, 0.29], [0.29, 0.2], [0.33, 0.08], [0.18, -0.01], [0, 0.05]]] }
};
export const SCRIPT_GAP = 0.05;

type Vine = { line: Line, shades: number[] };


/** Put letters next to each other, starting at x = 0. */
export function layOut(text: string, font: { [letter: string]: Glyph }, gap: number): Glyph {
    const strokes: number[][][] = [];
    let joinable: number[][];   // the stroke that the next letter can carry on
    let x = 0;
    for (const letter of text) {
        if (letter == ' ') joinable = undefined;
        const glyph = font[letter];
        glyph.strokes.forEach((stroke, i) => {
            const points = stroke.filter(point => point != JOIN).map(([px, py]) => [x + px, py]);
            if (stroke[0] == JOIN && joinable) {
                joinable.push(...points);
            } else {
                strokes.push(points);
                if (i == 0) joinable = letter == letter.toUpperCase() ? undefined : points;
            }
        });
        x += glyph.width + gap;
    }
    return { width: x - gap, strokes };
}

/** Letters written in thin vines, which grow as if written by hand. */
export abstract class VineLettering extends Group {

    private vines = new Array<Vine>();

    /** The lettering reaches from left to right, which is where its colors run. Set both before setColors(). */
    protected left = 0;
    protected right = 0;

    /** Color the lettering, from its left to its right end, or in its own colors. Call at any time. */
    setColors(from = FROM_COLOR, to = TO_COLOR): void {
        const color = new Color();
        for (const { line, shades } of this.vines) {
            const positions = line.geometry.getAttribute('position');
            const colors = line.geometry.getAttribute('color');
            for (let i = 0; i < positions.count; i++) {
                const across = (positions.getX(i) - this.left) / (this.right - this.left);
                const along = i / (positions.count - 1);
                color.lerpColors(from, to, Math.min(1, Math.max(0, across)))
                    .multiplyScalar(shades[0] + (shades[1] - shades[0]) * along);
                colors.setXYZ(i, color.r, color.g, color.b);
            }
            colors.needsUpdate = true;
        }
    }

    /** Grow vines along the strokes, one stroke after the other, as if written by hand. */
    protected write(strokes: Vector3[][], vines: number, wobble: number[],
        timeline: gsap.core.Timeline, startTime: number, growTime: number): void {

        const lengths = strokes.map(stroke =>
            stroke.slice(1).reduce((sum, point, i) => sum + point.distanceTo(stroke[i]), 0));
        const secsPerLength = growTime / lengths.reduce((a, b) => a + b);
        let time = startTime;
        strokes.forEach((path, i) => {
            const duration = lengths[i] * secsPerLength;
            for (let vine = 0; vine < vines; vine++) {
                const line = ThreeUtils.createPathLine(path, {
                    color: [FROM_COLOR, TO_COLOR],
                    perturbance: MathUtils.random(wobble[0], wobble[1]),
                    segmentCount: Math.max(4, Math.round(lengths[i] * POINTS_PER_UNIT)),
                    material: new LineDashedMaterial({ dashSize: 0, gapSize: 1e10 })
                });
                this.add(line);
                const shade = () => MathUtils.random(1 - SHADE, 1 + SHADE);
                this.vines.push({ line, shades: [shade(), shade()] });
                const distances = line.geometry.getAttribute('lineDistance') as BufferAttribute;
                timeline.to(
                    line.material,
                    { duration: duration * MathUtils.random(0.8, 1), ease: 'none', dashSize: distances.getX(distances.count - 1) },
                    time);
            }
            time += duration;
        });
    }
}
