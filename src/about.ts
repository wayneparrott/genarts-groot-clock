import { CatmullRomCurve3, Color, Vector3 } from "./three-component";
import { SCRIPT, SCRIPT_GAP, layOut } from "./vine-lettering";
import { MathUtils } from "./util";

const STORAGE_KEY = 'groot-clock-about-hint'; // set once the hint has been shown
const HINT_DELAY_SECS = 2;
const HINT_SECS = 10;

const TITLE = 'VineTime';
const TITLE_HEIGHT = 60;                  // of its capitals, in units of its picture
const TITLE_SLANT = 0.16;
const TITLE_SECS = 3;
const TITLE_COLORS = [new Color('#cfe88f'), new Color('#f0c070')];

const FRAME_SECS = 3.5;
const FRAME_COLORS = ['#7fae4a', '#9ccc5c', '#b08d55', '#8a6a3c'];
const FRAME_LEAF_GAP = 58;                // pixels between leaves, on average
const LEAF_COLORS = ['#3f7a2c', '#5b9a3a', '#79b24a', '#9cc75e'];

const { random } = MathUtils;
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** The window that tells what VineTime is. Its title and its frame are vines that grow whenever it opens. */
export class AboutWindow {

    private dialog = document.getElementById('about') as HTMLDialogElement;
    private pane = document.getElementById('about-pane');
    private frame = document.getElementById('about-frame');
    private button = document.getElementById('sound-button');
    private label = document.getElementById('about-hint');
    private isNew = false;                // whether the frame has yet to grow

    constructor() {
        document.getElementById('about-open').addEventListener('click', () => this.open());
        document.getElementById('about-close').addEventListener('click', () => this.dialog.close());
        this.dialog.addEventListener('click', event => {
            if (event.target == this.dialog) this.dialog.close();
        });
        this.label.addEventListener('click', () => {
            this.endHint();
            this.button.focus({ preventScroll: true }); // where the focus returns when the window closes
            this.open();
        });
        this.button.addEventListener('click', () => this.endHint());
        new ResizeObserver(() => {
            if (!this.dialog.open) return;
            this.drawFrame();
            this.isNew = false;
        }).observe(this.pane);
    }

    open(): void {
        this.isNew = true;
        document.getElementById('about-title').innerHTML = drawTitle();
        this.dialog.showModal();
        document.getElementById('about-text').scrollTop = 0;
    }

    /** On the first visit, sway the leaf button for a while, with a label that leads to this window. */
    hint(): void {
        try {
            if (localStorage.getItem(STORAGE_KEY)) return;
        } catch {
            // without access to it, each visit is like the first
        }
        setTimeout(() => {
            // whoever has the panel or the window open has found the way
            const isFound = this.dialog.open || !document.getElementById('sound-panel').hidden;
            try {
                localStorage.setItem(STORAGE_KEY, 'shown');
            } catch {
                // see above
            }
            if (isFound) return;
            this.label.hidden = false;
            this.button.classList.add('hinting');
            this.endHintLater();
        }, HINT_DELAY_SECS * 1000);
    }

    /** Leave the label alone while someone is about to press it. */
    private endHintLater(): void {
        setTimeout(() => {
            if (this.label.matches(':hover, :focus')) this.endHintLater();
            else this.endHint();
        }, HINT_SECS * 1000);
    }

    private endHint(): void {
        this.label.hidden = true;
        this.button.classList.remove('hinting');
    }

    /** Wind vines around the pane. They start at the bottom and meet at the top. */
    private drawFrame(): void {
        const { offsetWidth: width, offsetHeight: height } = this.pane;
        const style = getComputedStyle(this.pane);
        const [small, large] = [parseFloat(style.borderTopLeftRadius), parseFloat(style.borderTopRightRadius)];
        const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const start = width * 0.42;
        outline.setAttribute('d', `M${start} ${height}H${large}A${large} ${large} 0 0 1 0 ${height - large}V${small}` +
            `A${small} ${small} 0 0 1 ${small} 0H${width - large}A${large} ${large} 0 0 1 ${width} ${large}V${height - small}` +
            `A${small} ${small} 0 0 1 ${width - small} ${height}H${start}`);
        const length = outline.getTotalLength();
        const at = (distance: number) => {
            const { x, y } = outline.getPointAtLength((distance + length) % length);
            return new Vector3(x, y, 0);
        };

        const parts: string[] = [];
        for (const side of [1, -1]) {
            const half = length / 2 + 14; // they cross a little where they meet
            const count = Math.round(half / 16);
            const points = Array.from({ length: count + 1 }, (_, i) => at(side * i / count * half));
            for (const [i, color] of FRAME_COLORS.entries()) {
                parts.push(vine(twist(points, random(3, 6), i * Math.PI / 2, random(0.35, 0.6)), color, random(1.6, 3.2), 0, FRAME_SECS * random(0.9, 1)));
            }
            const leafs = Math.round(half / FRAME_LEAF_GAP);
            for (let i = 0; i < leafs; i++) {
                const share = (i + random(0.1, 0.9)) / leafs;
                const [here, next] = [at(side * share * half), at(side * (share * half + 2))];
                const along = Math.atan2(next.y - here.y, next.x - here.x) * 180 / Math.PI;
                // mostly outward, to keep clear of the text
                const outward = side * (Math.random() < 0.75 ? 1 : -1);
                parts.push(leaf(here.x, here.y, along + outward * random(25, 75), outward > 0 == side > 0 ? random(17, 27) : random(12, 16), share * FRAME_SECS));
            }
        }
        this.frame.innerHTML = parts.join('');
        this.frame.classList.toggle('grown', !this.isNew);
    }
}

/** The title as handwriting in vines, with leaves for the dots of the i. */
export function drawTitle(): string {
    const { width, strokes } = layOut(TITLE, SCRIPT, SCRIPT_GAP);
    const place = ([x, y]: number[]) => new Vector3((x + (y - 0.5) * TITLE_SLANT) * TITLE_HEIGHT, (1 - y) * TITLE_HEIGHT, 0);
    const curves = strokes.map(stroke => new CatmullRomCurve3(stroke.map(place)));
    const total = curves.reduce((sum, curve) => sum + curve.getLength(), 0);
    const parts: string[] = [];
    let time = 0.3;
    for (const curve of curves) {
        const length = curve.getLength();
        const secs = TITLE_SECS * length / total;
        const points = curve.getSpacedPoints(Math.max(4, Math.round(length / 4)));
        for (let i = 0; i < 4; i++) {
            const path = twist(points, random(0.8, 1.7), i * Math.PI / 2, random(0.4, 0.7));
            parts.push(vine(path, 'url(#about-title-color)', random(1.1, 1.8), time, secs * random(0.9, 1), random(0.75, 1)));
        }
        time += secs;
    }
    let x = 0;
    for (const letter of TITLE) {
        if (letter == 'i') {
            const dot = place([x + 0.03, 0.68]);
            parts.push(leaf(dot.x, dot.y, -50, 15, 0.3 + TITLE_SECS * x / width + 0.4));
        }
        x += SCRIPT[letter].width + SCRIPT_GAP;
    }
    const [from, to] = TITLE_COLORS.map(color => `#${color.getHexString()}`);
    const right = width * TITLE_HEIGHT;
    return `<svg viewBox="-6 -8 ${right + 12} ${TITLE_HEIGHT + 14}" aria-hidden="true">
        <linearGradient id="about-title-color" gradientUnits="userSpaceOnUse" x1="0" x2="${right}" y1="0" y2="0">
        <stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>${parts.join('')}</svg>`;
}

/** Wind a strand around a path. @param turn - where around the path it starts */
function twist(points: Vector3[], away: number, turn: number, speed: number): Vector3[] {
    return points.map((point, i) => {
        const along = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
        const shift = away * Math.sin(turn + i * speed) * random(0.7, 1.3);
        return new Vector3(point.x - along.y * shift, point.y + along.x * shift, 0);
    });
}

function vine(points: Vector3[], color: string, width: number, at: number, secs: number, opacity = 1): string {
    const smooth = new CatmullRomCurve3(points).getPoints(points.length * 3);
    const d = smooth.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
    return `<path class="vine" pathLength="1" d="M${d}" stroke="${color}" stroke-width="${width.toFixed(2)}" ` +
        `opacity="${opacity.toFixed(2)}" style="--at:${at.toFixed(2)}s;--secs:${secs.toFixed(2)}s"/>`;
}

/** A leaf with its stem at x, y. @param angle - in degrees, clockwise from pointing right */
function leaf(x: number, y: number, angle: number, size: number, at: number): string {
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(0)}) scale(${(size / 20).toFixed(2)})">` +
        `<g class="leaf" style="--at:${at.toFixed(2)}s"><path d="M0 0C4-8 13-8 20 0 13 7 5 7 0 0" fill="${pick(LEAF_COLORS)}"/>` +
        `<path d="M0 0Q9-1.500 17 0" fill="none" stroke="#dcefa8" stroke-opacity=".55" stroke-width=".9"/></g></g>`;
}
