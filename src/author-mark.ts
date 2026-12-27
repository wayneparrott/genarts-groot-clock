import { Color, Group, Line, LineDashedMaterial, PerspectiveCamera, Sprite, Vector3 } from "./three-component";
import { MathUtils } from "./util";
import { Theme } from "./themes";
import { SCRIPT, SCRIPT_GAP, VineLettering, layOut } from "./vine-lettering";
import { gsap } from "gsap";


const MARK = 'WP';
const MARK_VINES = 4;                     // in each stroke
const MARK_WOBBLE = [0.005, 0.025];
const MARK_SLANT = 0.18;

// A flourish under the letters, from the foot of the P back to the left. x is a share of the mark's width.
const TAIL = [[0.62, 0.02], [0.56, -0.16], [0.4, -0.2], [0.24, -0.13], [0.08, -0.2], [-0.02, -0.12]];

const SHARE_OF_VIEW = 0.02;               // the height of the capitals. It keeps them under the ground vines
// in pixels
const HEIGHT = [13, 19];                  // the least and the most
const BOTTOM = 15;                        // from the edge of the view to the foot of the letters
const LEFT = 18;                          // from the edge of the view to the letters
const DISTANCE = 10;                      // from the camera. Any will do, as the size makes up for it
const RENDER_ORDER = 200;                 // over everything else, like the signature on a painting

// The trunk is dark and the grass is pale. So in the forest the letters are bright, with a dark shadow.
const FOREST_COLORS = [new Color('#fffbd6'), new Color('#ffdf94')];
const SHADOW_COLOR = new Color('#2b2410');
const SHADOW_SHIFTS = [[0.035, -0.035], [-0.03, 0], [0.06, -0.06]];


/** The author's initials in vines. Add it to the camera, so that it stays in the corner of the view. */
export class AuthorMark extends VineLettering {

    /** Shows only in the forest. */
    readonly shadow = new Group();

    private leafSpots: Vector3[];

    /**
     * @param timeline - the growth of the mark is added to it
     * @param startTime - seconds into the timeline when it starts to grow
     * @param growTime - seconds until it is complete
     */
    constructor(timeline: gsap.core.Timeline, startTime: number, growTime: number) {
        super();
        const { width, strokes } = layOut(MARK, SCRIPT, SCRIPT_GAP);
        strokes.push(TAIL.map(([x, y]) => [x * width, y]));
        const paths = strokes.map(stroke => stroke.map(([x, y]) => new Vector3(x + y * MARK_SLANT, y, 0)));
        this.right = width;
        this.write(paths, MARK_VINES, MARK_WOBBLE, timeline, startTime, growTime);

        const tail = paths[paths.length - 1];
        this.leafSpots = [tail[tail.length - 1], paths[0][0]];
        for (const line of this.children as Line[]) {
            this.bringToFront(line, RENDER_ORDER);
            this.addShadow(line);
        }
        this.add(this.shadow);
        this.setColors();
    }

    private bringToFront(line: Line, renderOrder: number): void {
        const material = line.material as LineDashedMaterial;
        material.transparent = true; // drawn after the vines of the clock, which count as opaque
        material.depthTest = false;
        line.renderOrder = renderOrder;
        line.frustumCulled = false;
    }

    private addShadow(vine: Line): void {
        for (const [x, y] of SHADOW_SHIFTS) {
            const material = new LineDashedMaterial({ color: SHADOW_COLOR, dashSize: 0, gapSize: 1e10 });
            const line = new Line(vine.geometry, material);
            line.position.set(x, y, 0);
            line.onBeforeRender = () => material.dashSize = (vine.material as LineDashedMaterial).dashSize; // grow along
            this.bringToFront(line, RENDER_ORDER - 1);
            this.shadow.add(line);
        }
    }

    /** Put a leaf at one of the ends of the vines. */
    addLeaf(leaf: Sprite, index: number): void {
        leaf.position.copy(this.leafSpots[index % this.leafSpots.length]);
        const scale = MathUtils.random(0.34, 0.44);
        leaf.scale.set(scale, scale, 1);
        leaf.material.rotation = MathUtils.random(0, 2 * Math.PI);
        leaf.material.opacity = 0;
        leaf.material.depthTest = false;
        leaf.renderOrder = RENDER_ORDER + 1;
        this.add(leaf);
    }

    /** Take colors that stand out from what is in the corner. */
    setBackdrop(theme: Theme | undefined, inForest: boolean): void {
        const [from, to] = inForest ? FOREST_COLORS : theme?.mark ?? [];
        this.setColors(from, to);
        this.shadow.visible = inForest;
    }

    /** Keep the mark in the corner. Call before each frame, with the size of the view in pixels. */
    place(camera: PerspectiveCamera, width: number, height: number): void {
        const pixel = 2 * DISTANCE * Math.tan(camera.fov * Math.PI / 360) / height;
        const size = Math.min(HEIGHT[1], Math.max(HEIGHT[0], height * SHARE_OF_VIEW));
        const slide = DISTANCE * camera.filmOffset / camera.getFilmWidth(); // of the picture, to the side
        this.position.set(slide + (LEFT - width / 2) * pixel, (BOTTOM - height / 2) * pixel, -DISTANCE);
        this.scale.setScalar(size * pixel);
    }
}
