import { BufferAttribute, Color, Group, Line, LineDashedMaterial, Vector3 } from "./three-component";
import { MathUtils, ThreeUtils } from "./util";
import { gsap } from "gsap";


const NAME_Y = 4.2;                       // baseline of the maker's name, below the 12
const NAME_HEIGHT = 0.64;                 // of its capitals
const NAME_VINES = 4;                     // in each stroke
const NAME_WOBBLE = [0.005, 0.02];
const NAME_SLANT = 0.18;

const MOTTO_Y = -5.13;                    // baseline of the small line, above the 6
const MOTTO_HEIGHT = 0.29;
const MOTTO_VINES = 3;
const MOTTO_WOBBLE = [0, 0.01];

const POINTS_PER_UNIT = 14;               // where a vine can bend, for each unit of its length
const SHADE = 0.25;                       // how much vines differ in brightness
const MOTTO_START = 0.55;                 // when the small line starts, as a share of the time to grow

const FROM_COLOR = new Color('#17541f');
const TO_COLOR = new Color('#7a3d10');

type Glyph = { width: number, strokes: number[][][] };

// The lettering below is made of strokes, [x,y] points a vine grows through. A capital is 1 high
// and stands on y = 0.

// Handwriting. A stroke that starts with JOIN carries on from the first stroke of the letter
// before, unless that is a capital.
const JOIN: number[] = [];
const SCRIPT: { [letter: string]: Glyph } = {
    G: { width: 0.84, strokes: [[[0.74, 0.8], [0.62, 0.96], [0.42, 1], [0.18, 0.84], [0.03, 0.5], [0.1, 0.14], [0.34, 0], [0.58, 0.08], [0.72, 0.26], [0.74, 0.46], [0.6, 0.47], [0.44, 0.44]]] },
    W: { width: 1.16, strokes: [[[-0.06, 0.86], [0.03, 0.99], [0.12, 0.9], [0.19, 0.5], [0.3, 0.02], [0.45, 0.4], [0.6, 0.78], [0.67, 0.4], [0.78, 0.02], [0.94, 0.45], [1.04, 0.82], [1.12, 1]]] },
    r: { width: 0.42, strokes: [[[0.03, 0.52], [0.05, 0.26], [0.05, 0], [0.08, 0.26], [0.18, 0.44], [0.32, 0.52], [0.42, 0.46]]] },
    o: { width: 0.58, strokes: [[JOIN, [0.27, 0.52], [0.09, 0.43], [0.02, 0.24], [0.1, 0.05], [0.25, 0], [0.4, 0.09], [0.46, 0.28], [0.4, 0.45], [0.27, 0.52], [0.42, 0.44], [0.56, 0.46]]] },
    t: { width: 0.44, strokes: [[JOIN, [0.17, 0.92], [0.13, 0.6], [0.11, 0.28], [0.14, 0.06], [0.26, 0], [0.42, 0.1]], [[-0.06, 0.6], [0.14, 0.62], [0.38, 0.63]]] },
    k: { width: 0.5, strokes: [[[0.06, 1.02], [0.05, 0.7], [0.05, 0.35], [0.05, 0]], [[0.4, 0.54], [0.24, 0.38], [0.07, 0.25], [0.2, 0.22], [0.32, 0.06], [0.48, 0.02]]] },
    // its tail sweeps back under the whole name
    s: { width: 0.4, strokes: [[[0.36, 0.45], [0.2, 0.53], [0.07, 0.42], [0.14, 0.29], [0.29, 0.2], [0.33, 0.08], [0.18, -0.01], [0, 0.05]]] },
    ' ': { width: 0.3, strokes: [] }
};
const SCRIPT_GAP = 0.05;
const TAIL = [[1.02, -0.14], [0.94, -0.28], [0.8, -0.3], [0.62, -0.25], [0.44, -0.3], [0.28, -0.42], [0.14, -0.42], [0.06, -0.26]]; // x is a share of the name's width

// Plain capitals, whose strokes run straight from point to point.
const CAPITALS: { [letter: string]: Glyph } = {
    V: { width: 0.72, strokes: [[[0, 1], [0.36, 0], [0.72, 1]]] },
    I: { width: 0, strokes: [[[0, 1], [0, 0]]] },
    N: { width: 0.66, strokes: [[[0, 0], [0, 1], [0.66, 0], [0.66, 1]]] },
    E: { width: 0.5, strokes: [[[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0, 0.52], [0.42, 0.52]]] },
    M: { width: 0.84, strokes: [[[0, 0], [0, 1], [0.42, 0.25], [0.84, 1], [0.84, 0]]] },
    O: { width: 0.82, strokes: [[[0.41, 1], [0.12, 0.85], [0, 0.5], [0.12, 0.15], [0.41, 0], [0.7, 0.15], [0.82, 0.5], [0.7, 0.85], [0.41, 1]]] },
    T: { width: 0.64, strokes: [[[0, 1], [0.64, 1]], [[0.32, 1], [0.32, 0]]] },
    ' ': { width: 0.35, strokes: [] }
};
const CAPITALS_GAP = 0.3;

type Vine = { line: Line, shades: number[] };


/** The maker's name on the dial, handwritten in vines, with a small line of capitals near the 6. */
export class DialName extends Group {

    /** Where the tail of the name ends, a good place for leafs. */
    readonly tip = new Vector3();

    private vines = new Array<Vine>();
    private left = 0;       // the lettering reaches from here to -left

    /**
     * @param timeline - the growth of the lettering is added to it
     * @param startTime - seconds into the timeline when the name starts to grow
     * @param growTime - seconds until both lines are complete
     */
    constructor(timeline: gsap.core.Timeline, startTime: number, growTime: number) {
        super();

        const name = this.layOut('Groot Works', SCRIPT, SCRIPT_GAP);
        this.left = -name.width / 2 * NAME_HEIGHT;
        name.strokes.push(TAIL.map(([x, y]) => [x * name.width, y]));
        const nameStrokes = name.strokes.map(stroke => stroke.map(([x, y]) => new Vector3(
            this.left + (x + (y - 0.5) * NAME_SLANT) * NAME_HEIGHT, NAME_Y + y * NAME_HEIGHT, 0)));
        const tail = nameStrokes[nameStrokes.length - 1];
        this.tip.copy(tail[tail.length - 1]);
        this.write(nameStrokes, NAME_VINES, NAME_WOBBLE, timeline, startTime, growTime * 0.85);

        const motto = this.layOut('VINE MOVEMENT', CAPITALS, CAPITALS_GAP);
        const mottoStrokes = motto.strokes.map(stroke => this.straighten(stroke).map(([x, y]) => new Vector3(
            (x - motto.width / 2) * MOTTO_HEIGHT, MOTTO_Y + y * MOTTO_HEIGHT, 0)));
        this.write(mottoStrokes, MOTTO_VINES, MOTTO_WOBBLE, timeline,
            startTime + growTime * MOTTO_START, growTime * (1 - MOTTO_START));

        this.setColors();
    }

    /** Color the lettering, from its left to its right end, or in its own colors. Call at any time. */
    setColors(from = FROM_COLOR, to = TO_COLOR): void {
        const color = new Color();
        for (const { line, shades } of this.vines) {
            const positions = line.geometry.getAttribute('position');
            const colors = line.geometry.getAttribute('color');
            for (let i = 0; i < positions.count; i++) {
                const across = (positions.getX(i) - this.left) / (-2 * this.left);
                const along = i / (positions.count - 1);
                color.lerpColors(from, to, Math.min(1, Math.max(0, across)))
                    .multiplyScalar(shades[0] + (shades[1] - shades[0]) * along);
                colors.setXYZ(i, color.r, color.g, color.b);
            }
            colors.needsUpdate = true;
        }
    }

    /** Put letters next to each other, starting at x = 0. */
    private layOut(text: string, font: { [letter: string]: Glyph }, gap: number): Glyph {
        const strokes: number[][][] = [];
        let joinable: number[][];   // the stroke that the next letter can carry on
        let x = 0;
        for (const letter of text) {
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

    /** Add points near the corners of a stroke, so that a curve through them stays straight between. */
    private straighten(stroke: number[][]): number[][] {
        const points = [stroke[0]];
        for (let i = 1; i < stroke.length; i++) {
            const [from, to] = [stroke[i - 1], stroke[i]];
            for (const share of [0.12, 0.5, 0.88]) {
                points.push([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]);
            }
            points.push(to);
        }
        return points;
    }

    /** Grow vines along the strokes, one stroke after the other, as if written by hand. */
    private write(strokes: Vector3[][], vines: number, wobble: number[],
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
