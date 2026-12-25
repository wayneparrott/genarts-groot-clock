import { CanvasTexture, Color, MathUtils as ThreeMath } from "./three-component";
import {
    Area, Context, GROUND_AREA, GROUND_TILE, GROUND_TOP, LeafyPicture, Point, createCanvas, mix, paintLeaf, paintLimb, smooth, toTexture, trace,
    wipe
} from "./forest-art";
import { grassGreen, leafStage, seasonColor } from "./leaf-seasons";
import { MathUtils } from "./util";

/*
 * Paints what grows and lies on the floor of the forest, in the units of the clock: grass, ferns, stones
 * and a fallen log. What is lower in the view is closer to the viewer, so it is larger.
 */

export const MEADOW_TILE = 150;           // the plants of the meadow repeat after this
export const MEADOW_AREA: Area = { left: 0, right: MEADOW_TILE, bottom: GROUND_AREA.bottom, top: -22 };
export const FERNS_AREA: Area = { left: -70, right: 70, bottom: -30, top: -13 };
export const FERN_ROW_TILE = 90;          // the row of ferns goes on like this to both sides
export const FERN_ROW_AREA: Area = { ...FERNS_AREA, left: FERNS_AREA.right, right: FERNS_AREA.right + FERN_ROW_TILE };
export const STONES_AREA: Area = { left: -125, right: 125, bottom: -72, top: -24 };
/** Tall plants for the left corner of the view. The corner is at 0,0. */
export const CORNER_AREA: Area = { left: -16, right: 27, bottom: -7, top: 19 };

const NEARER = 0.022;                     // how much larger things get with each unit down
const CLEARING = [26, 15];                // under the clock, for the leaf pile and the aardvark: half its width, and its depth

/** The fallen log, from its root end to its thin end. */
const LOG: Point[] = [[-55, -33.6], [-47, -32.8], [-39, -32.7], [-31.5, -31.7]];
const logWidth = (share: number) => 3.5 - 1.1 * share;

/** x and y of the foot of each stone, and half its width. The ones at the back come first. */
const STONES: [number, number, number][] = [
    [51, -28.6, 2.3], [46.8, -29.4, 1.5], [-68, -30, 1.7], [88, -31, 2.4], [-101, -33, 2.8], [27.5, -34.5, 1.5], [30.5, -35.2, 2.4],
    [-26, -37.5, 1.6], [110, -43, 3.2], [-79, -46, 3], [-74, -47.2, 1.8], [62, -50, 3.2], [68, -51.4, 1.9], [-18, -56, 2.6], [-108, -61, 3.6],
    [20, -66, 3.4], [96, -67, 3.8]
];

const FERN_COLORS = ['#4a7534', '#5b8a3c', '#6d9d45', '#7fae4b'];
const SHADED_FERN_COLORS = ['#2f5a2c', '#3b6a30', '#467838', '#578a40'];
const GRASS_COLORS = ['#5f8638', '#6d8f3e', '#88a54a', '#7c9a44', '#9db656'];
const SHADED_GRASS_COLORS = ['#41692e', '#4f7a34', '#628c3c', '#76994a'];
const STRAW_COLORS = ['#a8925a', '#bba66c', '#c9b77f', '#93804e'];
const STONE = '#8d9080';
const MOSS = ['#6f8a3f', '#7f9a48', '#5f7a38'];
const LOG_BARK = '#6b5a42';
const FERNS_LEFT = 0.5;                   // the share of the fronds that stay in winter, brown and bent
const WINTER_DROOP = 0.72;

const { random } = MathUtils;
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
const nearness = (y: number) => 1 + NEARER * Math.max(0, -22 - y);

/** A plant with a fixed shape, that is painted anew when the season changes. */
type Plant = { x: number, y: number, paint(context: Context, month?: number): void };

/** Paint plants that change with the season, the ones at the back first. */
function paintPlants(area: Area, detail: number, plants: Plant[], tile?: number): LeafyPicture {
    const context = createCanvas(area, detail);
    const texture = toTexture(context, !!tile);
    plants.sort((a, b) => b.y - a.y);
    const paint = (month?: number) => {
        wipe(context);
        for (const plant of plants) {
            // one at the edge of a tile reaches into the next
            const shifts = !tile ? [0] : plant.x < tile * 0.15 ? [0, tile] : plant.x > tile * 0.85 ? [0, -tile] : [0];
            for (const shift of shifts) {
                context.save();
                context.translate(shift, 0);
                plant.paint(context, month);
                context.restore();
            }
        }
        texture.needsUpdate = true;
    };
    return { texture, paint };
}

function growFern(x: number, y: number, size: number, colors = FERN_COLORS, fronds = 9): Plant {
    const shapes = Array.from({ length: fronds }, (_, i) => {
        const angle = Math.PI / 2 + (i - (fronds - 1) / 2) * 2.6 / fronds + random(-0.07, 0.07);
        const length = size * random(0.85, 1.15);
        const sideways = Math.cos(angle);
        const path = smooth([
            [0, 0],
            [length * 0.5 * sideways, length * 0.75 * Math.sin(angle)],
            [length * 1.15 * sideways, length * (0.8 * Math.sin(angle) - 0.42 * Math.abs(sideways))]
        ]);
        return {
            path, green: new Color(pick(colors)), shade: random(0.1, 0.55),
            // fronds with a high seed stay on in winter, see leafStage()
            seed: Math.random() < FERNS_LEFT ? random(0.83, 1) : random(0, 0.8)
        };
    });
    const paint = (context: Context, month?: number) => {
        for (const { path, green, seed, shade } of shapes) {
            const { size: grown, faded } = leafStage(month, seed);
            if (!grown) continue;
            const color = '#' + seasonColor(green, month, seed, shade).getHexString();
            context.save();
            context.translate(x, y);
            context.scale(grown, grown * ThreeMath.lerp(1, WINTER_DROOP, faded));
            context.strokeStyle = color;
            context.lineWidth = 0.07 * Math.max(1, size / 7);
            trace(context, path);
            context.stroke();
            for (let j = 5; j < path.length - 1; j += 2) {
                const [fromX, fromY] = path[j];
                const along = Math.atan2(path[j + 1][1] - fromY, path[j + 1][0] - fromX);
                const leaf = size * 0.24 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * j / path.length)) + 0.12;
                for (const side of [-1, 1]) paintLeaf(context, fromX, fromY, leaf, along + side * 1.05, color, 0.13);
            }
            context.restore();
        }
    };
    return { x, y, paint };
}

/** @param spread - how far the blades lean to the sides, in times the height */
function growTuft(x: number, y: number, height: number, colors = GRASS_COLORS, blades = 11, spread = 0.55): Plant {
    const shapes = Array.from({ length: blades }, () => {
        const aside = random(-1, 1);
        return {
            foot: aside * height * 0.14, lean: (aside * spread + random(-0.12, 0.12)) * height, tall: height * random(0.6, 1.1) * (1 - 0.3 * Math.abs(aside)),
            width: height * random(0.022, 0.04), green: new Color(pick(colors)), straw: new Color(pick(STRAW_COLORS)), seed: Math.random()
        };
    });
    const paint = (context: Context, month?: number) => {
        for (const { foot, lean, tall, width, green, straw, seed } of shapes) {
            const fresh = grassGreen(month, seed);
            if (fresh < 0.5 && seed < 0.3) continue; // thinner in winter
            const up = tall * (0.75 + 0.25 * fresh);
            context.fillStyle = '#' + straw.clone().lerp(green, fresh).getHexString();
            context.beginPath();
            context.moveTo(x + foot - width, y);
            context.quadraticCurveTo(x + foot + lean * 0.15 - width, y + up * 0.65, x + foot + lean, y + up);
            context.quadraticCurveTo(x + foot + lean * 0.15 + width, y + up * 0.6, x + foot + width, y);
            context.fill();
        }
    };
    return { x, y, paint };
}

/** Paint the grass under the clock. It repeats sideways, and its lowest row goes on downward. */
export function paintGround(): LeafyPicture {
    const context = createCanvas(GROUND_AREA, 20);
    const texture = toTexture(context, true);
    const { bottom } = GROUND_AREA;
    const blades = Array.from({ length: 1900 }, () => {
        // keep clear of the lowest row, which is stretched
        const y = random(bottom + 0.5, GROUND_TOP - 3.2);
        const height = random(0.6, 1.8) * nearness(y);
        return {
            x: random(2, GROUND_TILE - 2), y, height, lean: random(-0.4, 0.4) * height, width: random(0.04, 0.09) * nearness(y),
            alpha: random(0.4, 0.8), green: pick(['#6d8f3e', '#88a54a', '#7c8f46', '#a3b45c']), straw: pick(STRAW_COLORS)
        };
    });
    const paint = (month?: number) => {
        const fresh = grassGreen(month, 0.5);
        const gradient = context.createLinearGradient(0, GROUND_TOP, 0, bottom);
        gradient.addColorStop(0, mix('#cbc196', '#c3c48c', fresh));
        gradient.addColorStop(0.035, mix('#b4a672', '#a9ad69', fresh));
        gradient.addColorStop(0.42, mix('#9c8f5c', '#8b9553', fresh));
        gradient.addColorStop(1, mix('#85794b', '#74834a', fresh));
        wipe(context);
        context.fillStyle = gradient;
        context.beginPath();
        context.moveTo(0, bottom);
        for (let x = 0; x <= GROUND_TILE; x++) {
            context.lineTo(x, GROUND_TOP + 0.15 * Math.sin(x / GROUND_TILE * 10 * Math.PI));
        }
        context.lineTo(GROUND_TILE, bottom);
        context.fill();
        for (const { x, y, height, lean, width, alpha, green, straw } of blades) {
            context.strokeStyle = mix(straw, green, fresh);
            context.globalAlpha = alpha;
            context.lineWidth = width;
            context.beginPath();
            context.moveTo(x, y);
            context.quadraticCurveTo(x + lean * 0.2, y + height * 0.6, x + lean, y + height);
            context.stroke();
        }
        context.globalAlpha = 1;
        texture.needsUpdate = true;
    };
    return { texture, paint };
}

/** Paint the ferns beside the clock. They leave the middle free for the pile of leaves. */
export function paintFerns(): LeafyPicture {
    const ferns = [[-36, -23, 6], [-31, -24, 6.6], [-24.5, -24.6, 4.6], [24.6, -24.4, 4.8]];
    for (let x = 42; x < 64; x += random(4, 9)) {
        ferns.push([x, random(-25, -22.5), random(4.5, 7)], [-x, random(-25, -22.5), random(4.5, 7)]);
    }
    return paintPlants(FERNS_AREA, 24, ferns.map(([x, y, size]) => growFern(x, y, size)));
}

/** Paint more of these ferns, for farther to the sides. None reaches over the edges of the picture. */
export function paintFernRow(): LeafyPicture {
    const { left, right } = FERN_ROW_AREA;
    const plants: Plant[] = [];
    for (let x = left + 7; x < right - 7; x += random(3.5, 8.5)) {
        const y = random(-25, -22.5);
        plants.push(Math.random() < 0.75 ? growFern(x, y, random(3.8, 6)) : growTuft(x, y, random(2.5, 4)));
    }
    return paintPlants(FERN_ROW_AREA, 20, plants);
}

/** Whether a plant would not hide the pile, or stand behind a stone or the log but be drawn over it. */
function hasRoom(x: number, y: number, size: number): boolean {
    if ((x / CLEARING[0]) ** 2 + ((y - GROUND_TOP) / CLEARING[1]) ** 2 < 1) return false;
    const [from, to] = [LOG[0], LOG[LOG.length - 1]];
    if (x > from[0] - size && x < to[0] + size && y < -28 && y > -35) return false;
    return STONES.every(([stoneX, stoneY, reach]) =>
        Math.abs(x - stoneX) > reach + size * 0.7 || y < stoneY - 0.2 || y > stoneY + 2 * reach);
}

/** Paint the tufts of grass and small ferns that are scattered over the meadow. It repeats sideways. */
export function paintMeadow(): LeafyPicture {
    const plants: Plant[] = [];
    // the picture is drawn at these places too
    const fits = (x: number, y: number, size: number) => [-MEADOW_TILE, 0].every(shift => hasRoom(x + shift, y, size));
    for (let i = 0; i < 520; i++) {
        // fewer at the front, where they are larger
        const y = ThreeMath.lerp(-26.5, MEADOW_AREA.bottom + 1, Math.random() ** 1.25);
        const x = random(0, MEADOW_TILE);
        const size = random(1.6, 3.4) * nearness(y);
        if (!fits(x, y, size * 0.6)) continue;
        plants.push(growTuft(x, y, size));
    }
    // small ferns stand in groups
    for (let i = 0; i < 26; i++) {
        const groupX = random(0, MEADOW_TILE);
        const groupY = random(-30, MEADOW_AREA.bottom + 3);
        for (let j = 0; j < 3; j++) {
            const x = ThreeMath.euclideanModulo(groupX + random(-5, 5) * nearness(groupY), MEADOW_TILE);
            const y = Math.max(MEADOW_AREA.bottom + 1, groupY + random(-1.5, 1.5));
            const size = random(2.2, 4.2) * nearness(y);
            if (fits(x, y, size)) plants.push(growFern(x, y, size));
        }
    }
    // and grass grows up against the log and the stones
    for (let x = LOG[0][0]; x < LOG[LOG.length - 1][0]; x += random(1.2, 4)) {
        plants.push(growTuft(x + MEADOW_TILE, -35.3 + (x - LOG[0][0]) * 0.07, random(1.6, 2.8)));
    }
    for (const [x, y, reach] of STONES) {
        if (Math.abs(x) > MEADOW_TILE / 2) continue; // the tile has only one place for both sides
        for (const side of [-1, 1]) {
            plants.push(growTuft(ThreeMath.euclideanModulo(x + side * reach * random(0.6, 1), MEADOW_TILE), y - 0.4, reach * random(0.7, 1.1)));
        }
    }
    return paintPlants(MEADOW_AREA, 16, plants, MEADOW_TILE);
}

/** Paint the tall ferns and grass close to the viewer, that frame the view in its lower left corner. Each picture is different. */
export function paintCorner(): LeafyPicture {
    const plants: Plant[] = [];
    // lower to both sides, as the ones for a near view stand in the middle of the meadow in a far one
    const shape = (x: number) => 1 - 0.028 * Math.max(0, x) - 0.055 * Math.max(0, -3 - x);
    for (let i = 0; i < 26; i++) {
        const x = random(-9.5, 19);
        plants.push(growTuft(x, random(-3.5, 1), random(6, 13) * shape(x), SHADED_GRASS_COLORS, 13, 0.5));
    }
    for (const [x, y, size] of [[-3, 1, 11.5], [4, 0, 11.5], [12, -1.4, 8.5], [18.5, -2.4, 5.5], [-1, -3.4, 9], [8, -4, 7], [-8, -2.6, 5]]) {
        plants.push(growFern(x + random(-1.2, 1.2), y, size * random(0.85, 1.1), SHADED_FERN_COLORS, 11));
    }
    return paintPlants(CORNER_AREA, 24, plants);
}

/** The outline of a stone, from its left foot over the top to its right foot. */
function stoneOutline([x, y, reach]: typeof STONES[number]): Point[] {
    return Array.from({ length: 25 }, (_, i): Point => {
        const angle = Math.PI * (1 - i / 24);
        const bump = 1 + 0.07 * Math.sin(angle * 3 + x) + 0.05 * Math.sin(angle * 5 + y);
        return [x + reach * bump * Math.cos(angle), y + reach * bump * (0.72 + 0.12 * Math.sin(x)) * Math.sin(angle) ** 0.8];
    });
}

/** Paint the mossy stones and the fallen log. */
export function paintStones(): CanvasTexture {
    const context = createCanvas(STONES_AREA, 16);
    for (const stone of STONES) paintStone(context, stone);
    paintLog(context);
    return toTexture(context);
}

function paintShadow(context: Context, x: number, y: number, radiusX: number, radiusY: number, tilt = 0): void {
    context.fillStyle = 'rgba(52, 58, 30, 0.16)';
    for (const share of [1, 0.88, 0.76]) {
        context.beginPath();
        context.ellipse(x, y, radiusX * share, radiusY * share, tilt, 0, 2 * Math.PI);
        context.fill();
    }
}

function paintStone(context: Context, stone: typeof STONES[number]): void {
    const [x, y, reach] = stone;
    paintShadow(context, x + reach * 0.15, y, reach * 1.3, reach * 0.3);
    const shape = stoneOutline(stone).concat([[x + reach * 0.6, y - reach * 0.18], [x - reach * 0.6, y - reach * 0.18]]);
    const gradient = context.createLinearGradient(x - reach * 0.5, y + reach, x + reach * 0.5, y - reach * 0.2);
    gradient.addColorStop(0, mix(STONE, '#d5d6c6', 0.45));
    gradient.addColorStop(1, mix(STONE, '#4a4d40', 0.55));
    context.save();
    trace(context, shape);
    context.fillStyle = gradient;
    context.fill();
    context.clip();
    for (let i = 0; i < 40; i++) {
        context.fillStyle = pick(['#6d705f', '#a9ab9b', '#5d6052']);
        context.globalAlpha = random(0.15, 0.4);
        context.beginPath();
        context.arc(x + random(-1, 1) * reach, y + random(0, 0.9) * reach, random(0.03, 0.12) * reach, 0, 2 * Math.PI);
        context.fill();
    }
    paintMoss(context, stoneOutline(stone).slice(6, 18), reach * 0.22);
    context.restore();
}

/** Paint cushions of moss along a line, thicker in some places. */
function paintMoss(context: Context, line: Point[], thick: number): void {
    const start = random(0, 6);
    line.forEach(([x, y], i) => {
        const here = thick * (0.65 + 0.35 * Math.sin(start + i * 0.7));
        for (let j = 0; j < 7; j++) {
            context.fillStyle = pick(MOSS);
            context.globalAlpha = random(0.5, 0.9);
            context.beginPath();
            context.arc(x + random(-0.8, 0.8) * thick, y - random(0, 1.3) * here, random(0.3, 0.6) * here, 0, 2 * Math.PI);
            context.fill();
        }
    });
    context.globalAlpha = 1;
}

function paintLog(context: Context): void {
    const [startX, startY] = LOG[0];
    const [endX, endY] = LOG[LOG.length - 1];
    paintShadow(context, (startX + endX) / 2, (startY + endY) / 2 - 1.5, (endX - startX) / 2 + 1.5, 0.9, Math.atan2(endY - startY, endX - startX));
    // the stub of a branch
    paintLimb(context, [[-41, -32], [-40, -30], [-38.3, -28.6]], share => 0.9 - 0.4 * share, LOG_BARK, 8, () => mix('#4a3a2a', '#9a8658', random(0, 1)));
    paintLimb(context, LOG, logWidth, LOG_BARK, 60, () => mix('#43362a', '#9c885c', random(0, 1)));
    const upper = smooth(LOG).map(([x, y], i, { length }): Point => [x, y + logWidth(i / (length - 1)) / 2]);
    paintMoss(context, upper.slice(6, 21), 0.6);
    paintMoss(context, upper.slice(30, 43), 0.45);
    // where it broke off, its rings show
    const radius = logWidth(0) / 2;
    for (const [share, color] of [[1, '#5a4a36'], [0.86, '#c4a877'], [0.66, '#a98c5e'], [0.58, '#c9ae7e'], [0.38, '#a98c5e'], [0.3, '#c4a877'], [0.12, '#8d7048']] as const) {
        context.fillStyle = color;
        context.beginPath();
        context.ellipse(startX, startY, radius * 0.5 * share, radius * share, 0.08, 0, 2 * Math.PI);
        context.fill();
    }
    // shelves of fungus
    for (const [x, y, size] of [[-50.2, -32.9, 0.75], [-49, -33.6, 0.6], [-48.1, -32.6, 0.5], [-35.5, -32.4, 0.5]]) {
        context.fillStyle = '#a8754a';
        context.beginPath();
        context.ellipse(x, y, size, size * 0.5, 0, 0, Math.PI);
        context.fill();
        context.fillStyle = '#ecd9b4';
        context.beginPath();
        context.ellipse(x, y, size, size * 0.16, 0, 0, 2 * Math.PI);
        context.fill();
    }
}

/** What snow settles on: the upper sides of the stones, and the log. */
export const SNOWY_STONES: Point[][] = STONES.map(stone => stoneOutline(stone).slice(3, 22));
export const SNOWY_LOG = { points: LOG, widthAt: logWidth };
