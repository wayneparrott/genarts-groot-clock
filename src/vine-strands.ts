import {
    BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Mesh, MeshBasicMaterial, TubeGeometry, Vector3
} from "./three-component";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";


/** One vine that is thick enough to see as a stem. */
export type Strand = {
    path: Vector3[],
    radius: number,
    /** at the start and end */
    colors: [Color, Color],
    /** whether the end joins the start. Default = false */
    closed?: boolean
};

const SIDES = 5;
const SEGMENTS_PER_POINT = 3;
const material = new MeshBasicMaterial({ vertexColors: true });

/** Draw stiff vines as one mesh. They are lit from above, so that crossing vines stand apart. */
export function createStrands(strands: Strand[]): Mesh {
    return new Mesh(mergeGeometries(strands.map(createStrand)), material);
}

function createStrand({ path, radius, colors, closed = false }: Strand): BufferGeometry {
    const segments = path.length * SEGMENTS_PER_POINT;
    const geometry = new TubeGeometry(new CatmullRomCurve3(path, closed), segments, radius, SIDES, closed);
    const normals = geometry.getAttribute('normal');
    const shades = new Float32Array(normals.count * 3);
    for (let i = 0; i < normals.count; i++) {
        const share = Math.floor(i / (SIDES + 1)) / segments;
        colors[0].clone().lerp(colors[1], share)
            .multiplyScalar(0.82 + 0.3 * normals.getY(i))
            .toArray(shades, i * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(shades, 3));
    return geometry;
}
