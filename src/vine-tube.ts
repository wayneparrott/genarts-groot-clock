import {
    BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, LineBasicMaterial,
    LineSegments, Mesh, MeshBasicMaterial, Vector3
} from "./three-component";
import { MathUtils } from "./util";


/** How a VineTube looks. */
export type VineTubeStyle = {
    /** number of vines around the tube */
    vines: number,

    /** points along the tube */
    stations: number,

    /** picks the color of one end of a vine */
    vineColor: () => Color,

    /** color inside the vines. Without it you can see through the tube */
    fill?: Color,

    /** how far vines stray from the surface, as a share of the radius. Default = 0.12 */
    wobble?: number,

    /** thickness towards the viewer, as a share of the radius. Default = 1 */
    flatness?: number
};

const SIDES = 12;   // of the fill
const fillMaterial = new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide,
    // keep the fill behind the vines that lie on it
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
});
const vineMaterial = new LineBasicMaterial({ vertexColors: true });


/**
 * A bendable tube of wobbly vines, for the body parts of a vine creature.
 *
 * Call bend() with new points along its middle to move it. The vines keep their own wobble, so
 * they stay the same vines as the tube moves.
 */
export class VineTube extends Group {

    private vinePositions: BufferAttribute;
    private fillPositions?: BufferAttribute;
    private angles: Float32Array;       // where each vine is around the tube, at each station
    private offsets: Float32Array;      // and how far out, as a share of the radius

    // the tube's middle, up and side directions and radius at each station
    private centers: Vector3[];
    private ups: Vector3[];
    private sides: Vector3[];
    private radii: number[];

    constructor(private style: VineTubeStyle) {
        super();
        const { vines, stations, wobble = 0.12 } = style;
        const vectors = () => Array.from({ length: stations }, () => new Vector3());
        this.centers = vectors();
        this.ups = vectors();
        this.sides = vectors();
        this.radii = new Array(stations).fill(0);

        this.angles = new Float32Array(vines * stations);
        this.offsets = new Float32Array(vines * stations);
        const colors = new Float32Array(vines * stations * 3);
        const index = new Array<number>();
        for (let vine = 0; vine < vines; vine++) {
            const angle = 2 * Math.PI * (vine + Math.random()) / vines;
            const twist = MathUtils.random(-1.2, 1.2);
            const waves = [1, 2, 3].map(rate => ({
                rate: rate * MathUtils.random(3, 8), phase: MathUtils.random(0, 2 * Math.PI)
            }));
            const start = style.vineColor();
            const end = style.vineColor();
            for (let station = 0; station < stations; station++) {
                const at = vine * stations + station;
                const share = station / (stations - 1);
                const wave = waves.reduce((sum, { rate, phase }) =>
                    sum + Math.sin(rate * share + phase) / 3, 0);
                this.angles[at] = angle + twist * share + 0.5 * wave;
                this.offsets[at] = 1.04 + wobble * (0.5 + wave);
                start.clone().lerp(end, share).toArray(colors, at * 3);
                if (station > 0) index.push(at - 1, at);
            }
        }
        this.vinePositions = this.positions(vines * stations);
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', this.vinePositions);
        geometry.setAttribute('color', new BufferAttribute(colors, 3));
        geometry.setIndex(index);
        const lines = new LineSegments(geometry, vineMaterial);
        lines.frustumCulled = false;
        this.add(lines);

        if (style.fill) this.add(this.createFill(style.fill));
    }

    private positions(count: number): BufferAttribute {
        return new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    }

    private createFill(color: Color): Mesh {
        const { stations } = this.style;
        const colors = new Float32Array(stations * SIDES * 3);
        const index = new Array<number>();
        for (let station = 0; station < stations; station++) {
            for (let side = 0; side < SIDES; side++) {
                const at = station * SIDES + side;
                // darker towards the belly
                const light = 0.86 + 0.14 * Math.cos(2 * Math.PI * side / SIDES);
                color.clone().multiplyScalar(light).toArray(colors, at * 3);
                if (station > 0) {
                    const next = station * SIDES + (side + 1) % SIDES;
                    index.push(at - SIDES, next - SIDES, at, next - SIDES, next, at);
                }
            }
        }
        this.fillPositions = this.positions(stations * SIDES);
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', this.fillPositions);
        geometry.setAttribute('color', new BufferAttribute(colors, 3));
        geometry.setIndex(index);
        const mesh = new Mesh(geometry, fillMaterial);
        mesh.frustumCulled = false;
        return mesh;
    }

    /** Run the tube through these points, with these radii. It must not point at the viewer. */
    bend(points: Vector3[], radii: number[]): void {
        const { vines, stations, flatness = 1 } = this.style;
        const last = points.length - 1;
        for (let station = 0; station < stations; station++) {
            const along = station / (stations - 1) * last;
            const i = Math.min(last - 1, Math.floor(along));
            const t = along - i;
            const [a, b, c, d] = [Math.max(0, i - 1), i, i + 1, Math.min(last, i + 2)];
            // Catmull-Rom weights
            const wa = (-t + 2 * t * t - t * t * t) / 2, wb = (2 - 5 * t * t + 3 * t * t * t) / 2;
            const wc = (t + 4 * t * t - 3 * t * t * t) / 2, wd = (t * t * t - t * t) / 2;
            this.centers[station].set(0, 0, 0)
                .addScaledVector(points[a], wa).addScaledVector(points[b], wb)
                .addScaledVector(points[c], wc).addScaledVector(points[d], wd);
            this.radii[station] = Math.max(0,
                radii[a] * wa + radii[b] * wb + radii[c] * wc + radii[d] * wd);
        }
        const direction = new Vector3();
        for (let station = 0; station < stations; station++) {
            direction.subVectors(
                this.centers[Math.min(stations - 1, station + 1)],
                this.centers[Math.max(0, station - 1)]).normalize();
            this.ups[station].set(-direction.y, direction.x, 0).normalize();
            this.sides[station].crossVectors(direction, this.ups[station]).multiplyScalar(flatness);
        }

        const point = new Vector3();
        for (let at = 0; at < vines * stations; at++) {
            this.surfacePoint(at % stations, this.angles[at], this.offsets[at], point);
            this.vinePositions.setXYZ(at, point.x, point.y, point.z);
        }
        this.vinePositions.needsUpdate = true;
        if (this.fillPositions) {
            for (let at = 0; at < stations * SIDES; at++) {
                this.surfacePoint(Math.floor(at / SIDES), 2 * Math.PI * (at % SIDES) / SIDES, 1, point);
                this.fillPositions.setXYZ(at, point.x, point.y, point.z);
            }
            this.fillPositions.needsUpdate = true;
        }
    }

    /**
     * A point on the tube as last bent.
     *
     * @param share - 0 at the start of the tube, 1 at its end
     * @param angle - 0 is up, PI / 2 is towards the viewer
     * @param offset - 1 is on the surface, 0 in the middle
     */
    pointAt(share: number, angle: number, offset = 1): Vector3 {
        return this.surfacePoint(
            Math.round(share * (this.style.stations - 1)), angle, offset, new Vector3());
    }

    private surfacePoint(station: number, angle: number, offset: number, point: Vector3): Vector3 {
        const radius = this.radii[station] * offset;
        return point.copy(this.centers[station])
            .addScaledVector(this.ups[station], radius * Math.cos(angle))
            .addScaledVector(this.sides[station], radius * Math.sin(angle));
    }
}
