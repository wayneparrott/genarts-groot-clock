import { Vector3 } from "./three-component";
import { Glyph, SCRIPT, SCRIPT_GAP, VineLettering } from "./vine-lettering";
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

const MOTTO_START = 0.55;                 // when the small line starts, as a share of the time to grow

// The tail of the s sweeps back under the whole name. x is a share of the name's width.
const TAIL = [[1.02, -0.14], [0.94, -0.28], [0.8, -0.3], [0.62, -0.25], [0.44, -0.3], [0.28, -0.42], [0.14, -0.42], [0.06, -0.26]];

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


/** The maker's name on the dial, handwritten in vines, with a small line of capitals near the 6. */
export class DialName extends VineLettering {

    /** Where the tail of the name ends, a good place for leafs. */
    readonly tip = new Vector3();

    /**
     * @param timeline - the growth of the lettering is added to it
     * @param startTime - seconds into the timeline when the name starts to grow
     * @param growTime - seconds until both lines are complete
     */
    constructor(timeline: gsap.core.Timeline, startTime: number, growTime: number) {
        super();

        const name = this.layOut('Groot Works', SCRIPT, SCRIPT_GAP);
        this.left = -name.width / 2 * NAME_HEIGHT;
        this.right = -this.left;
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
}
