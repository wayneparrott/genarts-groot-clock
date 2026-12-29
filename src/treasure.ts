import { CanvasTexture, Group, Sprite, SpriteMaterial, Vector3 } from "./three-component";
import { gsap } from "gsap";

const SIZE = 1.7;
const PIXELS = 128;
const FADE_SECS = 3;

type Paint = (context: CanvasRenderingContext2D) => void;

// each is painted around the middle of a square from -1 to 1
const PAINTINGS: Paint[] = [paintAcorn, paintButton, paintShell];


/** A small thing that the aardvark digs up and gives away: an acorn, a shiny button or a snail shell. */
export class Treasure extends Group {

    private sprites: Sprite[];
    private shown?: Sprite;
    private last = -1;

    constructor() {
        super();
        this.sprites = PAINTINGS.map(paint => {
            const sprite = new Sprite(new SpriteMaterial({ map: paintTexture(paint), transparent: true, depthWrite: false }));
            sprite.visible = false;
            sprite.renderOrder = 5;       // over the leafs around it
            this.add(sprite);
            return sprite;
        });
    }

    /** Have the next one pop out of the leafs, and land beside them. */
    popOut(from: Vector3, to: Vector3): void {
        this.hide();
        this.last = this.last < 0 ? Math.floor(Math.random() * this.sprites.length) : (this.last + 1) % this.sprites.length;
        const sprite = this.shown = this.sprites[this.last];
        sprite.visible = true;
        sprite.material.opacity = 1;
        sprite.material.rotation = -4;
        sprite.scale.setScalar(SIZE);
        sprite.position.copy(from);
        gsap.to(sprite.position, { x: to.x, z: to.z, duration: 0.9, ease: 'none' });
        gsap.to(sprite.position, { y: Math.max(from.y, to.y) + 3, duration: 0.4, ease: 'power2.out' });
        gsap.to(sprite.position, { y: to.y, duration: 0.5, delay: 0.4, ease: 'bounce.out' });
        gsap.to(sprite.material, { rotation: 0, duration: 0.9, ease: 'power1.out' });
    }

    /** Roll it to a place. */
    roll(to: Vector3): void {
        if (!this.shown) return;
        const { position, material } = this.shown;
        const turns = to.x < position.x ? 1 : -1;
        gsap.to(position, { x: to.x, y: to.y, z: to.z, duration: 0.8, ease: 'power2.out' });
        gsap.to(material, { rotation: turns * 2 * Math.PI, duration: 0.8, ease: 'power2.out' });
    }

    /** Let it fade where it lies. */
    fadeOut(): void {
        const sprite = this.shown;
        this.shown = undefined;
        if (sprite) gsap.to(sprite.material, { opacity: 0, duration: FADE_SECS, onComplete: () => { sprite.visible = false; } });
    }

    private hide(): void {
        for (const sprite of this.sprites) {
            gsap.killTweensOf([sprite.position, sprite.material]);
            sprite.visible = false;
        }
        this.shown = undefined;
    }
}

function paintTexture(paint: Paint): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PIXELS;
    const context = canvas.getContext('2d');
    context.translate(PIXELS / 2, PIXELS / 2);
    context.scale(PIXELS / 2, PIXELS / 2);
    context.lineCap = context.lineJoin = 'round';
    paint(context);
    return new CanvasTexture(canvas);
}

/** Fill and outline what was drawn, lit from the upper left. */
function shade(context: CanvasRenderingContext2D, bright: string, color: string, dark: string): void {
    const light = context.createRadialGradient(-0.3, -0.35, 0.05, 0, 0, 1);
    light.addColorStop(0, bright);
    light.addColorStop(0.45, color);
    light.addColorStop(1, dark);
    context.fillStyle = light;
    context.fill();
    context.strokeStyle = dark;
    context.lineWidth = 0.05;
    context.stroke();
}

function shine(context: CanvasRenderingContext2D, x: number, y: number, size: number): void {
    context.beginPath();
    context.ellipse(x, y, size, size * 0.55, -0.7, 0, 2 * Math.PI);
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fill();
}

function paintAcorn(context: CanvasRenderingContext2D): void {
    context.beginPath();
    context.moveTo(-0.5, -0.15);
    context.bezierCurveTo(-0.55, 0.4, -0.2, 0.7, 0, 0.88);
    context.bezierCurveTo(0.2, 0.7, 0.55, 0.4, 0.5, -0.15);
    context.closePath();
    shade(context, '#ffd98a', '#d08a2e', '#7a4312');
    context.beginPath();
    context.moveTo(0.02, -0.6);
    context.quadraticCurveTo(0.02, -0.8, 0.14, -0.9);
    context.strokeStyle = '#5b3a1c';
    context.lineWidth = 0.13;
    context.stroke();
    context.beginPath();
    context.moveTo(-0.62, -0.1);
    context.bezierCurveTo(-0.65, -0.8, 0.65, -0.8, 0.62, -0.1);
    context.quadraticCurveTo(0, 0.08, -0.62, -0.1);
    shade(context, '#b98a55', '#8a5f34', '#4d3018');
    context.strokeStyle = 'rgba(60, 35, 15, 0.6)';
    context.lineWidth = 0.035;
    for (let row = 0; row < 3; row++) {
        for (let i = -3 + row; i <= 3 - row; i++) {
            context.beginPath();
            context.arc(i * 0.17, -0.18 - row * 0.15, 0.085, 0.1, Math.PI - 0.1);
            context.stroke();
        }
    }
    shine(context, -0.23, 0.18, 0.12);
}

function paintButton(context: CanvasRenderingContext2D): void {
    context.beginPath();
    context.arc(0, 0, 0.78, 0, 2 * Math.PI);
    shade(context, '#fff3b8', '#eab52e', '#96620c');
    context.beginPath();
    context.arc(0, 0, 0.55, 0, 2 * Math.PI);
    shade(context, '#ffe58c', '#d89e1f', '#a06c10');
    context.fillStyle = '#4b2f08';
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        context.beginPath();
        context.arc(x * 0.17, y * 0.17, 0.085, 0, 2 * Math.PI);
        context.fill();
    }
    shine(context, -0.42, -0.45, 0.17);
}

function paintShell(context: CanvasRenderingContext2D): void {
    context.beginPath();
    context.moveTo(0.1, 0.72);
    context.quadraticCurveTo(0.95, 0.78, 0.9, 0.35);
    context.quadraticCurveTo(0.8, 0, 0.5, 0.1);
    shade(context, '#fff4e2', '#f0cfa4', '#a8713f');
    context.beginPath();
    context.arc(-0.08, 0, 0.75, 0, 2 * Math.PI);
    shade(context, '#ffe9cf', '#e39f6b', '#8f4d2b');
    context.beginPath();
    for (let i = 0; i <= 90; i++) {
        const share = i / 90;
        const angle = 0.6 + share * 5 * Math.PI;
        const radius = 0.68 * (1 - share) ** 0.9;
        context.lineTo(-0.08 + radius * Math.cos(angle), radius * Math.sin(angle));
    }
    context.strokeStyle = '#7d3f22';
    context.lineWidth = 0.075;
    context.stroke();
    shine(context, -0.4, -0.38, 0.13);
}
