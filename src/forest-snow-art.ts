import { CanvasTexture } from "./three-component";
import {
    Area, BRANCH, CROWN, Context, GROUND_AREA, GROUND_TILE, GROUND_TOP, Point, TWIGS, WOODS, WOODS_TILE, branchWidth, createCanvas, mix, smooth,
    toTexture, trace, twigWidth
} from "./forest-art";
import { SNOWY_LOG, SNOWY_STONES, STONES_AREA } from "./forest-floor-art";
import { MathUtils } from "./util";

/*
 * Paints the snow that lies in the forest, in the units of the clock.
 */

export const WOODS_SNOW_AREA: Area = { left: 0, right: WOODS_TILE, bottom: -26, top: -10 };
export const BRANCH_SNOW_AREA: Area = { left: -28, right: 52, bottom: 6, top: 54 };

const SNOW = '#f7fafd';
const SHADE = '#c3d2e4';
const RING_REACH = 1.05;                  // how far down the sides of the clock it lies, in radians

const { random } = MathUtils;

/** Paint snow over the ground of one row of far trees. It repeats sideways, like the row. */
export function paintWoodsSnow({ base, mist }: typeof WOODS[number]): CanvasTexture {
    const context = createCanvas(WOODS_SNOW_AREA, 12);
    const color = mix(SNOW, '#dfe8ec', mist);
    const gradient = context.createLinearGradient(0, base + 0.7, 0, base - 5);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, mix(color, SHADE, 0.35));
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(0, WOODS_SNOW_AREA.bottom);
    for (let x = 0; x <= WOODS_TILE; x += 0.5) {
        // the same hills as in paintWoods()
        context.lineTo(x, base + 0.42 + 0.3 * Math.sin(x / WOODS_TILE * 6 * Math.PI + base));
    }
    context.lineTo(WOODS_TILE, WOODS_SNOW_AREA.bottom);
    context.fill();
    return toTexture(context, true);
}

/** Paint snow over the grass. It repeats sideways, and its lowest row goes on downward. */
export function paintGroundSnow(): CanvasTexture {
    const context = createCanvas(GROUND_AREA, 20);
    const { bottom } = GROUND_AREA;
    const gradient = context.createLinearGradient(0, GROUND_TOP, 0, bottom);
    gradient.addColorStop(0, SNOW);
    gradient.addColorStop(0.1, '#eff4f9');
    gradient.addColorStop(0.4, '#e0e8f1');
    gradient.addColorStop(1, '#d6e0ec');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(0, bottom);
    for (let x = 0; x <= GROUND_TILE; x += 0.5) {
        context.lineTo(x, GROUND_TOP + 0.1 + 0.15 * Math.sin(x / GROUND_TILE * 10 * Math.PI));
    }
    context.lineTo(GROUND_TILE, bottom);
    context.fill();
    // shallow drifts, each a bright crest over a soft shadow
    for (let i = 0; i < 110; i++) {
        const width = random(5, 13);
        const x = random(width, GROUND_TILE - width);
        const y = random(bottom + 2, GROUND_TOP - 0.9);
        const height = random(0.25, 0.6);
        for (const [shift, color, alpha] of [[-0.22, SHADE, 0.35], [0, '#ffffff', 0.6]] as const) {
            context.fillStyle = color;
            context.globalAlpha = alpha;
            context.beginPath();
            context.moveTo(x - width, y + shift);
            context.quadraticCurveTo(x - width * 0.2, y + shift + height * 2, x + width, y + shift);
            context.quadraticCurveTo(x, y + shift + height * 0.7, x - width, y + shift);
            context.fill();
        }
    }
    context.globalAlpha = 1;
    return toTexture(context, true);
}

/** Paint the snow on the branch that the clock hangs from, on its twigs, and on the limbs of the crown. */
export function paintBranchSnow(): CanvasTexture {
    const context = createCanvas(BRANCH_SNOW_AREA, 24);
    for (const { points, width } of CROWN) paintSnowOn(context, points, twigWidth(width), 0.45);
    for (const { points, width } of TWIGS) paintSnowOn(context, points, twigWidth(width), 0.22);
    paintSnowOn(context, BRANCH, branchWidth, 0.5);
    return toTexture(context);
}

/** Paint the snow on the stones and the fallen log. */
export function paintStonesSnow(): CanvasTexture {
    const context = createCanvas(STONES_AREA, 16);
    for (const outline of SNOWY_STONES) {
        const middle = (outline.length - 1) / 2;
        const depth = 0.09 * (outline[outline.length - 1][0] - outline[0][0]);
        // thickest in the middle, and it hangs down a little on both sides
        const cap = (i: number) => depth * (1 - (i / middle - 1) ** 2);
        const upper = outline.map(([x, y], i): Point => [x, y + cap(i)]);
        for (const [color, share] of [[SHADE, 3.6], [SNOW, 2.7]] as const) {
            context.fillStyle = color;
            trace(context, upper.concat(outline.map(([x, y], i): Point =>
                [x, y - share * cap(i) * (0.85 + 0.2 * Math.sin(i * 0.8 + x))]).reverse()));
            context.fill();
        }
    }
    paintSnowOn(context, SNOWY_LOG.points, SNOWY_LOG.widthAt, 0.9);
    return toTexture(context);
}

/** Paint a lumpy cap of snow along the upper side of a branch. Little of it stays where the branch is steep. */
function paintSnowOn(context: Context, points: Point[], widthAt: (share: number) => number, depth: number): void {
    const path = smooth(points);
    const [start, second] = [random(0, 6), random(0, 6)];
    const upper: Point[] = [];
    const lower: Point[] = [];
    let along = 0;
    path.forEach(([x, y], i) => {
        const [fromX, fromY] = path[Math.max(0, i - 1)];
        const [toX, toY] = path[Math.min(path.length - 1, i + 1)];
        const length = Math.hypot(toX - fromX, toY - fromY) || 1;
        const side = toX < fromX ? -1 : 1;                       // up is to the left of the way
        const across = [side * (fromY - toY) / length, side * (toX - fromX) / length];
        along += Math.hypot(x - path[Math.max(0, i - 1)][0], y - path[Math.max(0, i - 1)][1]);
        const share = i / (path.length - 1);
        const flat = Math.max(0, (across[1] - 0.55) / 0.45);
        const lumps = 0.75 + 0.25 * Math.sin(start + along * 1.3) + 0.2 * Math.sin(second + along * 2.9);
        const thick = depth * flat * lumps * Math.min(1, share * 9 - 0.5, (1 - share) * 12);
        if (thick < 0.05) return;
        const edge = widthAt(share) / 2;
        upper.push([x + across[0] * edge, y + across[1] * edge + thick]);
        lower.push([x + across[0] * edge, y + across[1] * edge - thick * (0.45 + 0.35 * Math.sin(second + along * 4.1))]);
    });
    context.fillStyle = SHADE;
    trace(context, upper.concat([...lower].reverse()));
    context.fill();
    context.fillStyle = SNOW;
    trace(context, upper.concat(lower.map(([x, y], i): Point => [x, y + (upper[i][1] - y) * 0.35]).reverse()));
    context.fill();
}

/** The picture of the snow on the clock covers this. @param radius - of the ring */
export const ringSnowArea = (radius: number): Area =>
    ({ left: -radius - 1, right: radius + 1, bottom: radius * 0.35, top: radius + 2 });

/** Paint clumps of snow on top of the ring of the clock. */
export function paintRingSnow(radius: number): CanvasTexture {
    const context = createCanvas(ringSnowArea(radius), 32);
    const clumps = Array.from({ length: 260 }, () => {
        const angle = random(-RING_REACH, RING_REACH);
        return { angle, size: random(0.1, 0.36) * Math.cos(angle), out: random(0.15, 0.7) };
    });
    // all shadows first, so that the clumps grow together
    for (const [shift, color] of [[-0.12, SHADE], [0, SNOW]] as const) {
        context.fillStyle = color;
        for (const { angle, size, out } of clumps) {
            context.beginPath();
            context.ellipse((radius + out) * Math.sin(angle), (radius + out) * Math.cos(angle) + shift,
                size * 1.5, size, -angle, 0, 2 * Math.PI);
            context.fill();
        }
    }
    return toTexture(context);
}
