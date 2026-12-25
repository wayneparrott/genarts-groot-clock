import { CanvasTexture, Color, Mesh, PlaneGeometry, ShaderMaterial, Texture } from "./three-component";
import { DIGITS } from "./digits";
import { Area, Context, Point, TRUNK, createCanvas, mix, paintLeaf, smooth, toTexture, trace, trunkWidth } from "./forest-art";
import { gsap } from "gsap";


export type TemperatureUnit = 'fahrenheit' | 'celsius';

/** What is carved into the trunk. There is a ring with a number at each step, and a mark halfway between. */
const SCALES: { [unit in TemperatureUnit]: { low: number, high: number, step: number } } = {
    fahrenheit: { low: 0, high: 100, step: 20 },
    celsius: { low: -20, high: 40, step: 10 }
};
const LOW_Y = -8.6;                       // where the scale starts and ends
const HIGH_Y = 7.2;
const TIP_Y = [-15, 8.5];                 // the vine stays in between, however cold or hot it is
const ROOT_Y = -20.5;

const AREA: Area = { left: 26, right: 38, bottom: -24, top: 12 };
const SCALE_DETAIL = 40;                  // pixels for each unit
const VINE_DETAIL = 32;                   // it is painted again in each frame while it grows
const GLOW_RADIUS = 2.4;

const FADE_SECS = 3;
const GROW_SECS = 9;                      // from the ground
const CHANGE_SECS = 5;                    // to a new temperature

const NUMBER_HEIGHT = 1.05;
const NUMBER_ANGLE = 0.72;                // around the trunk, to the right of its middle, in radians
const NUMBER_GAP = 0.22;
const MINUS = { width: 0.36, strokes: [[[0, 0], [0.18, 0], [0.36, 0]]] };
const CARVED = '#ecd6a4';
const CARVED_SHADE = '#1a120a';

const STRANDS = 11;
const LEAF_GAP = 0.36;
const PETALS = 7;

const BUD_COLORS: [number, string][] = [  // from this many degrees Fahrenheit
    [10, '#2f5fc4'], [32, '#2a7fc0'], [55, '#2c8a5c'], [75, '#c98a12'], [95, '#c8361c']
];

type AddPicture = (texture: Texture, area: Area, renderOrder: number) => Mesh<PlaneGeometry, ShaderMaterial>;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const toUnit = (celsius: number, unit: TemperatureUnit) => unit == 'celsius' ? celsius : celsius * 1.8 + 32;

// ---- the trunk is round

const TRUNK_PATH = smooth(TRUNK);

/** The middle of the trunk at a height, and its radius. */
function trunkAt(y: number): { x: number, radius: number } {
    const i = Math.max(1, TRUNK_PATH.findIndex(point => point[1] >= y));
    const [[fromX, fromY], [toX, toY]] = [TRUNK_PATH[i - 1], TRUNK_PATH[i]];
    const share = (y - fromY) / (toY - fromY);
    return { x: fromX + (toX - fromX) * share, radius: trunkWidth((i - 1 + share) / (TRUNK_PATH.length - 1)) / 2 };
}

/** Where a point on the trunk shows. @param angle - how far around it is, to the right, in radians */
function onTrunk(y: number, angle: number): Point {
    const { x, radius } = trunkAt(y);
    // as if seen a little from above, so a ring hangs down in front, the lower ones more
    const bend = (0.32 - y * 0.012) * radius * (1 - Math.cos(angle));
    return [x + radius * 0.97 * Math.sin(angle), y + bend];
}

/** The vine winds to the left of the numbers. */
const stemX = (y: number) => trunkAt(y).x - 1.05 + 0.4 * Math.sin(y * 1.15);

/**
 * A thermometer on the trunk of the old tree. Its scale is carved around the trunk, and a vine climbs
 * as high as it is warm. In the cold the vine has small frosted leaves and a closed bud, in the
 * warmth it is lush and in bloom. At night the bud glows.
 *
 * Call update() before each frame.
 */
export class Thermometer {

    private pictures: Mesh<PlaneGeometry, ShaderMaterial>[];

    private scale: Mesh<PlaneGeometry, ShaderMaterial>;
    private vine: Mesh<PlaneGeometry, ShaderMaterial>;
    private glow: Mesh<PlaneGeometry, ShaderMaterial>;
    private scaleContext = createCanvas(AREA, SCALE_DETAIL);
    private vineContext = createCanvas(AREA, VINE_DETAIL);
    private unit?: TemperatureUnit;
    private strength = { value: 0 };
    private now = { tip: ROOT_Y, fahrenheit: 0 };
    private painted = '';

    /**
     * @param nextOrder - gives the render order of each picture, from back to front
     * @param light - falls on the scale and the vine. It has to be bright enough at night to read them
     */
    constructor(addPicture: AddPicture, nextOrder: () => number, light: { value: Color }) {
        this.scale = addPicture(toTexture(this.scaleContext), AREA, nextOrder());
        this.vine = addPicture(toTexture(this.vineContext), AREA, nextOrder());
        this.glow = addPicture(paintBudGlow(),
            { left: -GLOW_RADIUS, right: GLOW_RADIUS, bottom: -GLOW_RADIUS, top: GLOW_RADIUS }, nextOrder());
        this.pictures = [this.scale, this.vine];
        for (const { material } of this.pictures) material.uniforms.light = light;
        for (const mesh of [...this.pictures, this.glow]) mesh.visible = false;
    }

    /** Let the vine grow to a temperature. Without one the thermometer fades away. */
    show(celsius: number | undefined, unit: TemperatureUnit): void {
        const { strength, now } = this;
        if (celsius === undefined) {
            gsap.to(strength, { value: 0, duration: FADE_SECS / 2, overwrite: true });
            return;
        }
        if (unit != this.unit) {
            this.unit = unit;
            paintScale(this.scaleContext, unit);
            this.scale.material.uniforms.picture.value.needsUpdate = true;
        }
        const { low, high } = SCALES[unit];
        const tip = clamp(LOW_Y + (HIGH_Y - LOW_Y) * (toUnit(celsius, unit) - low) / (high - low), TIP_Y[0], TIP_Y[1]);
        const fahrenheit = toUnit(celsius, 'fahrenheit');
        const fresh = strength.value == 0;
        if (fresh) Object.assign(now, { tip: ROOT_Y, fahrenheit });
        gsap.to(strength, { value: 1, duration: FADE_SECS, overwrite: true });
        gsap.to(now, { tip, fahrenheit, duration: fresh ? GROW_SECS : CHANGE_SECS, ease: 'sine.inOut', overwrite: true });
    }

    /** @param night - from 0 to 1 */
    update(night: number): void {
        const { strength, now, glow } = this;
        const visible = strength.value > 0;
        for (const mesh of [...this.pictures, glow]) {
            mesh.visible = visible;
            mesh.material.uniforms.strength.value = strength.value;
        }
        if (!visible) return;

        const state = `${now.tip.toFixed(3)} ${now.fahrenheit.toFixed(2)}`;
        if (state != this.painted) {
            this.painted = state;
            paintVine(this.vineContext, now.tip, now.fahrenheit);
            this.vine.material.uniforms.picture.value.needsUpdate = true;
            glow.position.set(stemX(now.tip), now.tip + 0.2, 0);
            glow.material.uniforms.light.value = new Color(mix(budColor(now.fahrenheit), '#ffffff', 0.35));
        }
        glow.material.uniforms.strength.value = 0.8 * night * strength.value;
    }
}

function budColor(fahrenheit: number): string {
    const next = BUD_COLORS.findIndex(([from]) => from > fahrenheit);
    if (next == 0) return BUD_COLORS[0][1];
    if (next < 0) return BUD_COLORS[BUD_COLORS.length - 1][1];
    const [[from, color], [to, nextColor]] = [BUD_COLORS[next - 1], BUD_COLORS[next]];
    return mix(color, nextColor, (fahrenheit - from) / (to - from));
}

function clear(context: Context): void {
    context.clearRect(AREA.left, AREA.bottom, AREA.right - AREA.left, AREA.top - AREA.bottom);
}

// ---- the scale

function paintScale(context: Context, unit: TemperatureUnit): void {
    clear(context);
    shadeTrunk(context);
    const { low, high, step } = SCALES[unit];
    const arc = (y: number, from: number, to: number) =>
        Array.from({ length: 41 }, (_, i): Point => [from + (to - from) * i / 40, y]);
    for (let degrees = low; degrees <= high; degrees += step / 2) {
        const y = LOW_Y + (HIGH_Y - LOW_Y) * (degrees - low) / (high - low);
        if ((degrees - low) % step) {
            carve(context, arc(y, -0.1, 0.3), 0.09);
            continue;
        }
        carve(context, arc(y, -1.5, 1.5), 0.09);
        // the number stands on its ring, and turns away with the trunk
        const { radius } = trunkAt(y);
        for (const stroke of layOut(String(degrees))) {
            carve(context, smooth(stroke).map(([x, height]): Point =>
                [NUMBER_ANGLE + x * NUMBER_HEIGHT / radius, y + 0.78 + height * NUMBER_HEIGHT]), 0.13);
        }
    }
}

/** The strokes of a number, 1 high and with 0,0 in its middle. */
function layOut(text: string): Point[][] {
    const digits = text.split('').map(digit => digit == '-' ? MINUS : DIGITS[Number(digit)]);
    let left = -(digits.reduce((sum, { width }) => sum + width, NUMBER_GAP * (digits.length - 1))) / 2;
    const strokes: Point[][] = [];
    for (const digit of digits) {
        strokes.push(...digit.strokes.map(stroke => stroke.map(([x, y]): Point => [left + x, y])));
        left += digit.width + NUMBER_GAP;
    }
    return strokes;
}

/** Carve a line into the bark. It gets thinner and dimmer around the side. @param points - angle and height */
function carve(context: Context, points: Point[], width: number): void {
    for (const [shiftX, shiftY, color, alpha, wider] of [[0.03, 0.05, CARVED_SHADE, 0.8, 1.5], [0, 0, CARVED, 1, 1]] as const) {
        context.strokeStyle = color;
        for (let i = 1; i < points.length; i++) {
            const ends = [points[i - 1], points[i]];
            const facing = Math.max(0, Math.cos((ends[0][0] + ends[1][0]) / 2));
            context.globalAlpha = alpha * Math.min(1, 0.25 + facing);
            context.lineWidth = width * wider * (0.55 + 0.45 * facing);
            trace(context, ends.map(([angle, y]): Point => {
                const [x, height] = onTrunk(y, angle);
                return [x + shiftX, height + shiftY];
            }));
            context.stroke();
        }
    }
    context.globalAlpha = 1;
}

/** Darken the sides of the trunk, so that it looks round. */
function shadeTrunk(context: Context): void {
    const [bottom, top] = [-17, 11];
    const rows = 300;
    for (let i = 0; i < rows; i++) {
        const share = i / rows;
        const y = bottom + (top - bottom) * share;
        const strength = Math.min(1, share * 3, (1 - share) * 5);
        const { x, radius } = trunkAt(y);
        const gradient = context.createLinearGradient(x - radius, 0, x + radius, 0);
        for (const [at, alpha] of [[0, 0.5], [0.12, 0.28], [0.35, 0.02], [0.55, 0], [0.8, 0.24], [1, 0.6]]) {
            gradient.addColorStop(at, `rgba(24, 16, 8, ${alpha * strength})`);
        }
        context.fillStyle = gradient;
        context.fillRect(x - radius * 0.97, y, radius * 1.94, (top - bottom) / rows);
    }
}

// ---- the vine

/** Numbers from 0 to 1 that look random, but are the same each time. So the vine keeps its shape as it grows. */
function chance(index: number, salt: number): number {
    const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
    return value - Math.floor(value);
}
const between = (min: number, max: number, index: number, salt: number) => min + (max - min) * chance(index, salt);

function paintVine(context: Context, tip: number, fahrenheit: number): void {
    clear(context);
    const warmth = clamp((fahrenheit - 25) / 50);
    const frost = clamp((40 - fahrenheit) / 8);
    const greens = [
        mix('#6f8a68', '#2f6b2a', warmth), mix('#a08a5e', '#4f9434', warmth), mix('#86a08c', '#7fb53f', warmth)
    ];
    const pick = (index: number, salt: number) => greens[Math.floor(chance(index, salt) * greens.length)];

    const heights: number[] = [];
    for (let y = ROOT_Y; y < tip; y += 0.18) heights.push(y);
    heights.push(tip);
    // its shadow lifts it off the bark
    context.strokeStyle = CARVED_SHADE;
    context.globalAlpha = 0.45;
    context.lineWidth = 0.55;
    trace(context, heights.map((y): Point => [stemX(y) + 0.08, y - 0.05]));
    context.stroke();
    context.globalAlpha = 0.95;
    for (let i = 0; i < STRANDS; i++) {
        const start = between(0, 2 * Math.PI, i, 1);
        const turns = between(0.8, 1.9, i, 2);
        const reach = between(0.08, 0.24, i, 3);
        context.strokeStyle = pick(i, 4);
        context.lineWidth = between(0.08, 0.13, i, 5);
        trace(context, heights.map((y): Point =>
            [stemX(y) + reach * Math.min(1, (tip - y) / 1.5 + 0.15) * Math.sin(start + y * turns), y]));
        context.stroke();
    }
    context.globalAlpha = 1;

    const vein = mix('#e1f0aa', '#f0faff', frost);
    for (let i = 0; ; i++) {
        const y = ROOT_Y + 1 + (i + between(-0.15, 0.15, i, 6)) * LEAF_GAP;
        if (y > tip - 0.4) break;
        const side = i % 2 ? 1 : -1;
        const size = (0.74 + 0.38 * warmth) * between(0.8, 1.2, i, 7) * clamp((tip - y) / 1.6); // young ones are small
        const upward = 0.45 + between(-0.45, 0.45, i, 8) - 0.7 * (1 - warmth);       // they droop in the cold
        const angle = side > 0 ? upward : Math.PI - upward;
        const x = stemX(y) + side * 0.1;
        paintLeaf(context, x + 0.05, y - 0.07, size * 1.05, angle, 'rgba(25, 20, 10, 0.4)', 0.5);
        paintLeaf(context, x, y, size, angle, pick(i, 9), 0.5);
        context.strokeStyle = vein;
        context.globalAlpha = 0.5 + 0.45 * frost;
        context.lineWidth = 0.035 + 0.025 * frost;
        trace(context, [[x, y], [x + size * 0.85 * Math.cos(angle), y + size * 0.85 * Math.sin(angle)]]);
        context.stroke();
        context.globalAlpha = 1;
    }
    paintBud(context, stemX(tip), tip, clamp((fahrenheit - 35) / 45), budColor(fahrenheit));
}

/** @param open - from 0 for a closed bud to 1 for a flower */
function paintBud(context: Context, x: number, tip: number, open: number, color: string): void {
    const y = tip - 0.5 * (1 - open);     // the middle of the bud marks the temperature
    const size = 1.15 + 0.1 * open;
    // the petals of a flower go all the way around
    const spread = Math.min(2 * Math.PI * (1 - 1 / PETALS), 0.7 + 5.6 * open);
    for (const [petal, share, shift] of [
        ['rgba(20, 14, 8, 0.5)', 1, 0.08], [mix(color, '#ffffff', 0.12), 1, 0], [mix(color, '#ffffff', 0.38), 0.72, 0]
    ] as const) {
        for (let i = 0; i < PETALS; i++) {
            const angle = Math.PI / 2 + (i / (PETALS - 1) - 0.5) * spread;
            paintLeaf(context, x + shift, y - shift, size * share, angle, petal, 0.5);
        }
    }
    context.fillStyle = mix('#5c7a5c', '#ffe28a', clamp(open * 3 - 0.7));
    context.beginPath();
    context.arc(x, y, 0.2 + 0.04 * open, 0, 2 * Math.PI);
    context.fill();
}

/** White, and tinted like the bud. */
function paintBudGlow(): CanvasTexture {
    const context = createCanvas({ left: -1, right: 1, bottom: -1, top: 1 }, 64);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, alpha] of [[0, 1], [0.35, 0.44], [1, 0]]) gradient.addColorStop(at, `rgba(255, 255, 255, ${alpha})`);
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
    return toTexture(context);
}
