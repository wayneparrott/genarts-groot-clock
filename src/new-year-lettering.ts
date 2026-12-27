import {
    AdditiveBlending, BufferAttribute, CanvasTexture, CatmullRomCurve3, Color, Group, Line, LineDashedMaterial,
    Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Sprite, TubeGeometry, Vector3
} from "./three-component";
import { DIGITS } from "./digits";
import { SCRIPT, SCRIPT_GAP, VineLettering, layOut } from "./vine-lettering";
import { MathUtils } from "./util";
import { gsap } from "gsap";

const DIGIT_GAP = 0.2;
const GOLD = [new Color('#fff3c4'), new Color('#ffb52e')];
const VINE_COLORS = ['#9ccc5c', '#78b352', '#c9a95e', '#ab8850', '#b5d874'];
export const IN_FRONT = 60;               // render order, over the clock

const { random } = MathUtils;

/** Makes a leaf at a place. */
export type CreateLeaf = (x: number, y: number, color: Color) => Sprite;

/** Free what the parts use on the graphics card. The picture of the leafs is shared, so it stays. */
export function disposeOf(parts: Object3D): void {
    parts.traverse(part => {
        const { geometry, material } = part as Mesh;
        if (!(part instanceof Sprite)) geometry?.dispose();
        if (material && !Array.isArray(material)) material.dispose();
    });
}

/** Golden vines with a soft glow behind them, in front of the clock. */
export class GoldLettering extends VineLettering {

    private growth = gsap.timeline({ paused: true });
    private glow: MeshBasicMaterial;
    private leaving: gsap.core.Tween[] = [];
    private materials = new Array<LineDashedMaterial>();

    constructor(strokes: Vector3[][], vines: number, wobble: number, growSecs: number, blur: number) {
        super();
        const xs = ([] as Vector3[]).concat(...strokes).map(({ x }) => x);
        this.left = Math.min(...xs);
        this.right = Math.max(...xs);
        this.write(strokes, vines, [wobble * 0.3, wobble], this.growth, 0, growSecs);
        this.setColors(GOLD[0], GOLD[1]);
        for (const line of [...this.children] as Line[]) {
            const material = line.material as LineDashedMaterial;
            material.vertexColors = true;
            material.transparent = true;
            material.depthTest = false;
            line.renderOrder = IN_FRONT + 2;
            this.materials.push(material);
        }
        this.addGlow(strokes, blur, growSecs);
        this.visible = false;
    }

    private addGlow(strokes: Vector3[][], blur: number, growSecs: number): void {
        const ys = ([] as Vector3[]).concat(...strokes).map(({ y }) => y);
        const [left, right] = [this.left - blur * 3, this.right + blur * 3];
        const [bottom, top] = [Math.min(...ys) - blur * 3, Math.max(...ys) + blur * 3];
        const scale = Math.min(24, 1024 / (right - left));
        const canvas = document.createElement('canvas');
        canvas.width = (right - left) * scale;
        canvas.height = (top - bottom) * scale;
        const pen = canvas.getContext('2d');
        pen.lineCap = pen.lineJoin = 'round';
        // only the shadow of the strokes is wanted, so they are drawn beside the picture
        const aside = canvas.width * 2;
        pen.shadowOffsetX = aside;
        for (const [width, spread, color] of [[0.9, 1.6, 'rgba(255,140,20,0.8)'], [0.8, 0.4, 'rgba(255,170,50,0.6)']] as const) {
            pen.shadowBlur = blur * spread * scale;
            pen.shadowColor = color;
            pen.lineWidth = blur * width * scale;
            for (const stroke of strokes) {
                pen.beginPath();
                for (const { x, y } of new CatmullRomCurve3(stroke).getPoints(stroke.length * 6)) pen.lineTo((x - left) * scale - aside, (top - y) * scale);
                pen.stroke();
            }
        }
        this.glow = new MeshBasicMaterial({
            map: new CanvasTexture(canvas), transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: AdditiveBlending
        });
        const mesh = new Mesh(new PlaneGeometry(right - left, top - bottom), this.glow);
        mesh.position.set((left + right) / 2, (top + bottom) / 2, 0);
        mesh.renderOrder = IN_FRONT + 1;
        this.add(mesh);
        this.growth.to(this.glow, { opacity: 1, duration: growSecs, ease: 'power1.out' }, 0);
    }

    grow(): void {
        for (const tween of this.leaving) tween.kill(); // but not the growth
        this.scale.setScalar(1);
        for (const material of this.materials) material.opacity = 1;
        this.visible = true;
        this.growth.restart();
    }

    /** Fade out. @param scale - how large it becomes on the way */
    leave(seconds: number, scale = 1): void {
        if (!this.visible) return;
        this.growth.pause();
        for (const tween of this.leaving) tween.kill();
        this.leaving = [
            gsap.to([this.glow, ...this.materials], { opacity: 0, duration: seconds, ease: 'power1.in', onComplete: () => { this.visible = false; } }),
            gsap.to(this.scale, { x: scale, y: scale, duration: seconds, ease: 'power1.in' })
        ];
    }

    dispose(): void {
        this.growth.kill();
        for (const tween of this.leaving) tween.kill();
        this.glow.map.dispose();
        disposeOf(this);
    }

    static number(text: string, height: number, y: number, vines: number, wobble: number, growSecs: number): GoldLettering {
        return new GoldLettering(digitStrokes(text, height, y), vines, wobble * height, growSecs, height * 0.09);
    }
}

/** Text of thick vines that twist around each other, with leaves. It grows as if written by hand. */
export class VineText extends Group {

    private growth = gsap.timeline({ paused: true });
    private leaving?: gsap.core.Tween;
    private material = new MeshBasicMaterial({ vertexColors: true, transparent: true });
    private leafs = new Array<Sprite>();

    /**
     * @param groups - of strokes. The groups all grow at the same time, and the strokes of each one after the other
     * @param width - of a stroke
     * @param createLeaf - makes a leaf at a place
     */
    constructor(groups: Vector3[][][], width: number, growSecs: number, leafsPerUnit: number, private leafSize: number, createLeaf: CreateLeaf) {
        super();
        for (const strokes of groups) this.addStrokes(strokes, width, growSecs, leafsPerUnit, createLeaf);
        this.visible = false;
    }

    private addStrokes(strokes: Vector3[][], width: number, growSecs: number, leafsPerUnit: number, createLeaf: CreateLeaf): void {
        const { leafSize } = this;
        const curves = strokes.map(stroke => new CatmullRomCurve3(stroke));
        const lengths = curves.map(curve => curve.getLength());
        const total = lengths.reduce((a, b) => a + b);
        let at = 0;
        curves.forEach((curve, i) => {
            const duration = growSecs * lengths[i] / total;
            const points = Math.max(5, Math.round(lengths[i] / (width * 1.3)));
            for (let vine = 0; vine < 4; vine++) {
                const turn = vine * Math.PI / 2 + random(-0.4, 0.4);
                const twist = random(0.35, 0.6);
                const path = curve.getSpacedPoints(points).map((point, k) => {
                    const away = width * 0.36 * random(0.7, 1.35);
                    const angle = turn + k * twist;
                    return new Vector3(point.x + away * Math.cos(angle), point.y + away * Math.cos(angle + 1.2), away * Math.sin(angle));
                });
                this.addVine(path, width * random(0.17, 0.27), at, duration * random(0.92, 1.05));
            }
            const count = Math.max(1, Math.round(lengths[i] * leafsPerUnit));
            for (let k = 0; k < count; k++) {
                const share = (k + random(0.2, 0.8)) / count;
                const { x, y } = curve.getPointAt(share);
                const side = Math.random() < 0.5 ? -1 : 1;
                const leaf = createLeaf(x + side * width * 0.7, y + random(-0.3, 0.8) * width, new Color().setHSL(random(0.2, 0.31), random(0.45, 0.65), random(0.36, 0.52)));
                leaf.material.rotation = (side > 0 ? 0 : Math.PI) + random(-0.8, 0.8);
                leaf.material.transparent = true;
                leaf.position.z = width;
                leaf.renderOrder = IN_FRONT + 3;
                this.leafs.push(leaf);
                this.add(leaf);
                const size = leafSize * random(0.75, 1.25);
                leaf.scale.set(0.001, 0.001, 1);
                this.growth.fromTo(leaf.scale, { x: 0.001, y: 0.001 }, { x: size, y: size, duration: 0.7, ease: 'back.out(1.6)' }, at + duration * share + 0.3);
            }
            at += duration;
        });
    }

    private addVine(path: Vector3[], radius: number, at: number, duration: number): void {
        const segments = path.length * 3;
        const geometry = new TubeGeometry(new CatmullRomCurve3(path), segments, radius, 5);
        const normals = geometry.getAttribute('normal');
        const colors = new Float32Array(normals.count * 3);
        const [from, to] = [0, 1].map(() => new Color(VINE_COLORS[Math.floor(Math.random() * VINE_COLORS.length)]).multiplyScalar(random(0.85, 1.15)));
        for (let i = 0; i < normals.count; i++) {
            const share = Math.floor(i / 6) / segments;
            from.clone().lerp(to, share).multiplyScalar(0.82 + 0.42 * normals.getY(i)).toArray(colors, i * 3);
        }
        geometry.setAttribute('color', new BufferAttribute(colors, 3));
        const mesh = new Mesh(geometry, this.material);
        mesh.renderOrder = IN_FRONT + 2;
        this.add(mesh);
        const grown = { share: 0 };
        const show = () => geometry.setDrawRange(0, Math.round(grown.share * segments) * 30);
        show();
        this.growth.fromTo(grown, { share: 0 }, { share: 1, duration, ease: 'none', onUpdate: show }, at);
    }

    /** @param brightness - 1 for its own colors */
    setBrightness(brightness: number): void {
        this.material.color.setScalar(brightness);
    }

    grow(): void {
        this.leaving?.kill();
        this.fade(1);
        this.visible = true;
        this.growth.restart();
    }

    leave(seconds: number): void {
        if (!this.visible) return;
        this.leaving?.kill();
        const shown = { share: 1 };
        this.leaving = gsap.to(shown, { share: 0, duration: seconds, onUpdate: () => this.fade(shown.share), onComplete: () => { this.visible = false; } });
    }

    private fade(share: number): void {
        this.material.opacity = share;
        for (const leaf of this.leafs) leaf.material.opacity = share;
    }

    dispose(): void {
        this.growth.kill();
        this.leaving?.kill();
        disposeOf(this);
    }

    static year(text: string, y: number, height: number, createLeaf: CreateLeaf): VineText {
        return new VineText([digitStrokes(text, height, y)], height * 0.115, 2.5, 0.35, height * 0.24, createLeaf);
    }

    /**
     * "Happy New Year", which grows inward out of both sides of the ring. The two halves meet at the N.
     *
     * @param edge - the distance of the ring from the middle, at this height
     */
    static greeting(y: number, height: number, edge: number, createLeaf: CreateLeaf): VineText {
        const { width, strokes } = layOut('Happy New Year', SCRIPT, SCRIPT_GAP);
        const slant = (py: number) => (py - 0.5) * 0.16;
        const paths = strokes.map(stroke => stroke.map(([px, py]) =>
            new Vector3((px - width / 2 + slant(py)) * height, y + py * height, 0)));
        const meet = (layOut('Happy N', SCRIPT, SCRIPT_GAP).width - width / 2) * height;
        const middleOf = (path: Vector3[]) => path.reduce((sum, { x }) => sum + x, 0) / path.length;
        const fromLeft = paths.filter(path => middleOf(path) < meet);
        const fromRight = paths.filter(path => middleOf(path) >= meet)
            .sort((a, b) => middleOf(b) - middleOf(a))
            .map(path => path[0].x < path[path.length - 1].x ? [...path].reverse() : path);

        const tendril = (side: number, to: Vector3) => [
            new Vector3(side * edge, y + 0.75 * height, 0),
            new Vector3((side * edge * 2 + to.x) / 3, y + 0.3 * height, 0),
            new Vector3((side * edge + to.x * 2) / 3, to.y + 0.02 * height, 0),
            to.clone()
        ];
        const lowestOfFirst = fromLeft[0].reduce((a, b) => a.y > b.y ? b : a);
        fromLeft.unshift(tendril(-1, lowestOfFirst));
        fromRight.unshift(tendril(1, fromRight[0][0]));
        return new VineText([fromLeft, fromRight], height * 0.105, 5.5, 0.42, height * 0.27, createLeaf);
    }
}

function digitStrokes(text: string, height: number, y: number): Vector3[][] {
    let x = 0;
    const strokes: number[][][] = [];
    for (const digit of text) {
        const glyph = DIGITS[Number(digit)];
        strokes.push(...glyph.strokes.map(stroke => stroke.map(([px, py]) => [x + px, py])));
        x += glyph.width + DIGIT_GAP;
    }
    const middle = (x - DIGIT_GAP) / 2;
    return strokes.map(stroke => stroke.map(([px, py]) => new Vector3((px - middle) * height, y + py * height, 0)));
}
