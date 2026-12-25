import {
    AddEquation, BufferAttribute, BufferGeometry, Camera, Color, CustomBlending, DynamicDrawUsage, Group, LineBasicMaterial,
    LineSegments, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Sprite,
    SpriteMaterial, Texture, Vector2, Vector3
} from "./three-component";
import {
    Area, FERNS_AREA, GROUND_AREA, GROUND_TILE, ROPE_X, ROPE_Y, TREE_AREA, WOODS, WOODS_AREA, WOODS_TILE,
    paintBeam, paintFerns, paintFoliage, paintGlow, paintGround, paintTree, paintWoods
} from "./forest-art";
import { MathUtils } from "./util";
import { gsap } from "gsap";

const FADE_SECS = 2.5;
const REACH = 320;                        // to each side, enough for a wide view zoomed all the way out
const DEEP = 600;                         // the ground goes down this far, enough when seen from above too
const START_DISTANCE = 30;                // of the camera. The pictures are painted as seen from there

const WOODS_DEPTHS = [26, 17, 9, 4];      // behind the clock, for each of WOODS
const PAN = 1.6;                          // how far the woods move when the clock is turned
const MIN_TILT = 0.2;                     // the least height left of the scene when seen from above

const BEAMS = [                           // where they cross the top of the view, width and strength
    [-34, 4, 0.7], [-27, 7, 0.85], [-17, 3.5, 0.65], [-9.5, 8, 0.75], [2, 4.5, 0.6]
];
const BEAM_LEAN = 0.43;                   // in radians
const BEAM_LENGTH = 50;
const BEAM_SECS = [9, 17];                // to grow brighter and fainter again

const SWAY = 0.05;                        // how far leaves move, in still air and in a gust
const GUST_SWAY = 0.3;

const ROPE_GROW_SECS = 5;
const ROPE_STRANDS = 13;
const ROPE_SEGMENTS = 36;
const ROPE_LEAFS = 7;
const ROPE_ANGLE = 0.61;                  // from 12 to where a rope meets the ring, in radians
const ROPE_COLORS = ['#6b5a35', '#4f6b35', '#7f8a45', '#8a6a48', '#5d4a2c'];

const BEHIND = -100;                      // render orders. The clock itself has 0
const IN_FRONT = 100;

/** A vine of a rope that winds around the others. */
type Strand = { radius: number, turns: number, start: number };

type Rope = {
    side: number,                         // -1 left, 1 right
    strands: Strand[],
    leafs: { sprite: Sprite, share: number, aside: number, size: number }[]
};

/**
 * A misty forest clearing around the clock, which hangs from the branch of an old tree.
 *
 * It is a stack of flat pictures that always face the camera, so it holds up from every side. When
 * the clock is turned, the woods pan past behind it and the ropes twist.
 *
 * Call update() before each frame.
 */
export class Forest extends Object3D {

    private scenery?: Group;              // painted when the forest is first shown
    private woods = new Array<{ material: ShaderMaterial, turns: number }>();
    private swaying = new Array<ShaderMaterial>();
    private fade = { value: 0 };
    private swayTime = { value: 0 };
    private wind = 0;

    private ropes = new Array<Rope>();
    private ropeLines: LineSegments;
    private ropeGrowth = 0;

    /**
     * @param leafTexture - for the leafs on the ropes
     * @param ringRadius - of the clock
     * @param camera - the forest always faces it
     * @param addWavingLeaf - lets a leaf wave in the wind
     */
    constructor(private leafTexture: Texture, private ringRadius: number, private camera: Camera,
        private addWavingLeaf: (leaf: Sprite) => void) {
        super();
        this.visible = false;
    }

    /** Fade in, and let the ropes grow down to the clock. */
    show(): void {
        if (this.visible) return;
        if (!this.scenery) this.create();
        this.visible = true;
        gsap.fromTo(this.fade, { value: 0 }, { value: 1, duration: FADE_SECS, ease: 'power1.inOut' });
        gsap.fromTo(this, { ropeGrowth: 0 }, { ropeGrowth: 1, duration: ROPE_GROW_SECS, delay: FADE_SECS * 0.6, ease: 'power1.in' });
    }

    hide(): void {
        gsap.killTweensOf([this.fade, this]);
        this.visible = false;
    }

    /**
     * @param seconds - since the last frame
     * @param windy - whether a gust blows
     */
    update(seconds: number, windy: boolean): void {
        if (!this.visible) return;
        seconds = Math.min(seconds, 0.1);
        this.wind += ((windy ? 1 : 0) - this.wind) * Math.min(1, seconds * 1.5);
        this.swayTime.value += seconds * (1 + 2 * this.wind);
        for (const material of this.swaying) {
            material.uniforms.sway.value = SWAY + (GUST_SWAY - SWAY) * this.wind;
        }

        // face the camera. The clock looks flatter from above, and so does the forest
        this.scenery.quaternion.copy(this.camera.quaternion);
        const view = this.camera.getWorldDirection(new Vector3());
        const level = Math.hypot(view.x, view.z);
        this.scenery.scale.y = Math.max(MIN_TILT, level);
        const turn = level > 1e-4 ? Math.atan2(-view.x, -view.z) / (2 * Math.PI) : 0;
        for (const { material, turns } of this.woods) material.uniforms.shift.value = -turn * turns;
        this.scenery.updateMatrixWorld();
        this.updateRopes();
    }

    private create(): void {
        this.scenery = new Group();
        this.add(this.scenery);

        let order = BEHIND;
        WOODS.forEach((row, i) => {
            const scale = (START_DISTANCE + WOODS_DEPTHS[i]) / START_DISTANCE;
            const mesh = this.addPicture(paintWoods(row), WOODS_AREA, order++, WOODS_TILE);
            mesh.scale.set(scale, scale, 1);
            mesh.position.z = -WOODS_DEPTHS[i];
            // a full turn moves the woods by whole tiles, so that they end up where they started
            const turns = Math.max(1, Math.round(PAN * WOODS_DEPTHS[i] * 2 * Math.PI / (WOODS_TILE * scale)));
            this.woods.push({ material: mesh.material as ShaderMaterial, turns });
        });

        const beam = paintBeam();
        for (const [x, width, strength] of BEAMS) {
            const mesh = this.addPicture(beam, { left: -width / 2, right: width / 2, bottom: -BEAM_LENGTH, top: 0 }, order++);
            mesh.position.set(x, 27, 0);
            mesh.rotation.z = BEAM_LEAN;
            const { strength: brightness } = (mesh.material as ShaderMaterial).uniforms;
            gsap.fromTo(brightness, { value: strength }, {
                value: strength * 0.35, duration: MathUtils.random(BEAM_SECS[0], BEAM_SECS[1]) / 2,
                ease: 'sine.inOut', repeat: -1, yoyo: true
            }).seek(MathUtils.random(0, 30));
        }

        // a bright face keeps the numbers easy to read, whatever is behind them
        const glow = this.ringRadius * 1.45;
        this.addPicture(paintGlow(), { left: -glow, right: glow, bottom: -glow, top: glow }, order++)
            .material.uniforms.strength.value = 0.85;
        this.addPicture(paintGround(), GROUND_AREA, order++, GROUND_TILE);
        this.addPicture(paintTree(), TREE_AREA, order++);
        this.swaying.push(this.addPicture(paintFoliage(), TREE_AREA, order++).material);
        this.swaying.push(this.addPicture(paintFerns(), FERNS_AREA, IN_FRONT).material);
        this.createRopes();
    }

    /**
     * Add a picture to the scenery.
     *
     * @param tile - for a picture that repeats: its width. It then fills the view from side to side
     */
    private addPicture(texture: Texture, area: Area, renderOrder: number, tile?: number): Mesh<PlaneGeometry, ShaderMaterial> {
        const { left, right } = tile ? { left: -REACH, right: REACH } : area;
        const bottom = tile == GROUND_TILE ? -DEEP : area.bottom;
        const width = right - left;
        const height = area.top - bottom;
        const geometry = new PlaneGeometry(width, height).translate(left + width / 2, bottom + height / 2, 0);
        const position = geometry.getAttribute('position');
        const uv = geometry.getAttribute('uv');
        for (let i = 0; i < position.count; i++) {
            uv.setXY(i,
                (position.getX(i) - area.left) / (area.right - area.left),
                (position.getY(i) - area.bottom) / (area.top - area.bottom));
        }

        const inFront = renderOrder > 0;
        const material = new ShaderMaterial({
            uniforms: {
                picture: { value: texture },
                fade: this.fade,
                time: this.swayTime,
                strength: { value: 1 },
                shift: { value: 0 },
                sway: { value: 0 },
                size: { value: new Vector2(area.right - area.left, area.top - area.bottom) }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform sampler2D picture;
                uniform float fade, time, strength, shift, sway;
                uniform vec2 size;
                varying vec2 vUv;
                void main() {
                    vec2 uv = vUv + vec2(shift, 0.0);
                    if (sway > 0.0) {
                        vec2 at = vUv * size;
                        uv += sway / size * vec2(
                            sin(time * 1.1 + at.x * 0.35 + at.y * 0.5) + 0.5 * sin(time * 2.3 + at.x * 1.1 - at.y * 0.8),
                            0.6 * sin(time * 1.4 + at.x * 0.6));
                    }
                    gl_FragColor = texture2D(picture, uv) * strength * fade;
                }`,
            depthTest: false,
            depthWrite: false,
            // What is behind the clock has to be drawn before its vines, which three.js draws as
            // opaque. So this counts as opaque too, and blends with what is there all the same.
            transparent: inFront,
            blending: CustomBlending,
            blendEquation: AddEquation,
            blendSrc: OneFactor,
            blendDst: OneMinusSrcAlphaFactor
        });
        const mesh = new Mesh(geometry, material);
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = false;
        this.scenery.add(mesh);
        return mesh;
    }

    private createRopes(): void {
        for (const side of [-1, 1]) {
            const strands = Array.from({ length: ROPE_STRANDS }, () => ({
                radius: MathUtils.random(0.08, 0.32),
                turns: MathUtils.random(1.5, 3.5) * 2 * Math.PI,
                start: MathUtils.random(0, 2 * Math.PI)
            }));
            const leafs = Array.from({ length: ROPE_LEAFS }, () => {
                const sprite = new Sprite(new SpriteMaterial({
                    map: this.leafTexture, transparent: true, color: new Color(1.0, MathUtils.random(0.6, 1), 0),
                    opacity: MathUtils.random(0.6, 0.95), rotation: MathUtils.random(0, 2 * Math.PI)
                }));
                this.add(sprite);
                this.addWavingLeaf(sprite);
                return { sprite, share: MathUtils.random(0.12, 0.95), aside: MathUtils.random(-0.3, 0.3), size: MathUtils.random(0.45, 0.8) };
            });
            this.ropes.push({ side, strands, leafs });
        }

        const points = this.ropes.length * ROPE_STRANDS * ROPE_SEGMENTS * 2;
        const geometry = new BufferGeometry();
        const colors = new Float32Array(points * 3);
        for (let i = 0; i < points; i++) {
            const strand = Math.floor(i / 2) % (this.ropes.length * ROPE_STRANDS);
            new Color(ROPE_COLORS[strand % ROPE_COLORS.length]).toArray(colors, i * 3);
        }
        geometry.setAttribute('color', new BufferAttribute(colors, 3));
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(points * 3), 3).setUsage(DynamicDrawUsage));
        this.ropeLines = new LineSegments(geometry, new LineBasicMaterial({ vertexColors: true }));
        this.ropeLines.frustumCulled = false;
        this.add(this.ropeLines);
    }

    /** Stretch the ropes from the branch, which faces the camera, to the ring, which turns. */
    private updateRopes(): void {
        const position = this.ropeLines.geometry.getAttribute('position') as BufferAttribute;
        const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
        const toCamera = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 2);
        const point = new Vector3();
        this.ropes.forEach(({ side, strands, leafs }, ropeIndex) => {
            const from = this.scenery.localToWorld(new Vector3(side * ROPE_X, ROPE_Y - 0.8, 0));
            const to = new Vector3(
                side * Math.sin(ROPE_ANGLE) * this.ringRadius, Math.cos(ROPE_ANGLE) * this.ringRadius, 0);
            strands.forEach(({ radius, turns, start }, strandIndex) => {
                // all strands of one segment are next to each other, so a part of them is a short rope
                const place = (segment: number, end: number) => {
                    const share = (segment + end) / ROPE_SEGMENTS;
                    const angle = start + turns * share;
                    point.lerpVectors(from, to, share)
                        .addScaledVector(right, radius * Math.sin(angle))
                        .addScaledVector(toCamera, radius * Math.cos(angle));
                    const index = ((segment * this.ropes.length + ropeIndex) * ROPE_STRANDS + strandIndex) * 2 + end;
                    position.setXYZ(index, point.x, point.y, point.z);
                };
                for (let segment = 0; segment < ROPE_SEGMENTS; segment++) {
                    place(segment, 0);
                    place(segment, 1);
                }
            });
            for (const { sprite, share, aside, size } of leafs) {
                sprite.position.lerpVectors(from, to, share)
                    .addScaledVector(right, aside).addScaledVector(toCamera, 0.4);
                const grown = Math.min(1, Math.max(0, (this.ropeGrowth - share) * 6 + share));
                sprite.visible = this.ropeGrowth > share;
                sprite.scale.set(size * grown, size * grown, 1);
            }
        });
        position.needsUpdate = true;
        const perSegment = this.ropes.length * ROPE_STRANDS * 2;
        this.ropeLines.geometry.setDrawRange(0, Math.floor(this.ropeGrowth * ROPE_SEGMENTS) * perSegment);
    }
}
