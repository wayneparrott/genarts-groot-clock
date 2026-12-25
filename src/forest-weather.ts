import {
    BufferAttribute, BufferGeometry, Color, CustomBlending, AddEquation, Group, Mesh, OneFactor,
    OneMinusSrcAlphaFactor, ShaderMaterial, Texture
} from "./three-component";
import { Area, GROUND_TOP, branchUnderside, paintMistBank } from "./forest-art";
import { MathUtils } from "./util";
import { Visits } from "./visits";
import { gsap } from "gsap";


const SHOWER_WAIT_SECS = [25 * 60, 60 * 60]; // from one shower to the next
const SHOWER_SECS = [2.5 * 60, 5 * 60];
const MIST_WAIT_SECS = [12 * 60, 30 * 60];
const MIST_SECS = [2 * 60, 4 * 60];
const THIN_MIST = 0.16;                   // on a clear day
const CLEARING_SECS = 8;                  // when the weather is switched off
const CHANGE_SECS = 30;                   // when the weather of a town changes
const DRYING_SECS = 100;                  // it drips for this long after a shower
const TOP = 27;                           // rain falls from above the view

const FAR_DROPS = 420;
const NEAR_DROPS = 130;
const SPLASHES = 90;
const BRANCH_DRIPS = 16;
const CLOCK_DRIPS = 12;

const MIST_TILE = 64;
const DAY_DROPS = new Color('#ffffff');
const NIGHT_DROPS = new Color('#c3d8ee');

// Add ?weather to the page address to see showers and mist soon and again and again.
const WEATHER_PREVIEW = new URLSearchParams(location.search).has('weather');

/**
 * Showers and mist that come now and then, or none, or steady ones. Rain and mist are from 0 to 1.
 */
export type WeatherPlan = 'now and then' | 'off' | { rain: number, mist: number };

/** Adds a picture to the forest that repeats sideways, see Forest.addPicture(). */
type AddPicture = (texture: Texture, area: Area, renderOrder: number, tile: number) => Mesh<any, ShaderMaterial>;

const { random } = MathUtils;

/**
 * Mist that drifts between the trees and thickens now and then, and light showers. Drops fall from
 * the branch and the clock for a while after a shower.
 *
 * Call update() before each frame.
 */
export class ForestWeather {

    /** From 0 to 1. The scene is darker under clouds. */
    readonly now = { clouds: 0, rain: 0, mist: THIN_MIST };

    private plan: WeatherPlan = 'now and then';
    private wetness = 0;
    private timeline?: gsap.core.Timeline;
    private showers: Visits;
    private mists: Visits;
    private banks: { material: ShaderMaterial, drift: number, strength: number }[] = [];
    private rain = new Group();
    private drips: Mesh;
    private uniforms = {
        time: { value: 0 }, rain: { value: 0 }, wetness: { value: 0 }, lean: { value: 0 }, fade: { value: 0 },
        zoom: { value: 1 }, turned: { value: 1 }, night: { value: 0 }, color: { value: new Color() }
    };

    /**
     * @param scenery - the group that always faces the camera
     * @param ringRadius - of the clock
     * @param fade - of the whole forest
     */
    constructor(private scenery: Group, private ringRadius: number, fade: { value: number }) {
        this.uniforms.fade = fade;
        this.showers = new Visits(() => WEATHER_PREVIEW ? 8 : random(SHOWER_WAIT_SECS[0], SHOWER_WAIT_SECS[1]),
            () => !this.timeline, 60, onLeft => this.shower(onLeft));
        this.mists = new Visits(() => WEATHER_PREVIEW ? 45 : random(MIST_WAIT_SECS[0], MIST_WAIT_SECS[1]),
            () => !this.timeline, 60, onLeft => this.thicken(onLeft));
    }

    /** A bank of mist. @param strength - how much of it shows when the mist is thick */
    addMist(addPicture: AddPicture, light: { value: Color }, renderOrder: number, bottom: number, top: number,
        drift: number, strength: number): void {
        const { material } = addPicture(paintMistBank(), { left: 0, right: MIST_TILE, bottom, top }, renderOrder, MIST_TILE);
        material.uniforms.light = light;
        material.uniforms.shift.value = Math.random();
        this.banks.push({ material, drift, strength });
    }

    /** @param behind - render order of the rain behind the clock. @param inFront - and before it */
    addRain(behind: number, inFront: number): void {
        const drop = (nearness: number[], count: number, renderOrder: number) => this.rain.add(
            this.createDrops(RAIN, renderOrder, Array.from({ length: count }, () =>
                [Math.random(), Math.random(), random(nearness[0], nearness[1]), Math.random()])));
        drop([0, 0.6], FAR_DROPS, behind);
        drop([0.75, 1], NEAR_DROPS, inFront);
        this.rain.add(this.createDrops(SPLASH, inFront, Array.from({ length: SPLASHES }, () =>
            [Math.random(), Math.random(), Math.random(), Math.random()])));

        const sources: number[][] = [];
        for (let i = 0; i < BRANCH_DRIPS; i++) {
            const x = random(-22, 22);
            sources.push([x, branchUnderside(x), 0, Math.random()]);
        }
        for (let i = 0; i < CLOCK_DRIPS; i++) {
            const angle = random(-1, 1);
            sources.push([this.ringRadius * Math.sin(angle), -this.ringRadius * Math.cos(angle) - 0.5, 1, Math.random()]);
        }
        this.drips = this.createDrops(DRIP, inFront, sources);
        this.scenery.add(this.rain, this.drips);
    }

    /** Change the weather. It takes some seconds to clear up, and longer to follow the weather of a town. */
    setPlan(plan: WeatherPlan): void {
        if (WEATHER_PREVIEW) return;
        const same = typeof plan == 'object' && typeof this.plan == 'object' ?
            plan.rain == this.plan.rain && plan.mist == this.plan.mist : plan == this.plan;
        if (same) return;
        this.plan = plan;
        this.follow();
    }

    /** Move on from the weather there is now to the start of the plan. */
    private follow(): void {
        const { now, plan } = this;
        this.timeline?.kill();
        for (const visits of [this.showers, this.mists]) visits.postpone();
        const timeline = this.begin(() => undefined);
        if (typeof plan != 'object') {
            timeline.to(now, { clouds: 0, rain: 0, mist: THIN_MIST, duration: CLEARING_SECS, ease: 'sine.inOut' });
            return;
        }
        const { rain } = plan;
        const mist = Math.max(THIN_MIST, plan.mist);
        // clouds come before the rain, and leave after it
        timeline.to(now, { rain, duration: CHANGE_SECS, ease: 'sine.inOut' }, now.rain < rain ? CHANGE_SECS / 3 : 0)
            .to(now, { clouds: rain > 0 ? 1 : 0, mist, duration: CHANGE_SECS, ease: 'sine.inOut' }, now.rain < rain ? 0 : CHANGE_SECS / 3);
    }

    /** Start over, as when the forest shows again. */
    resume(): void {
        if (typeof this.plan == 'object') this.follow();
    }

    /** Back to thin mist, at once. */
    clear(): void {
        this.timeline?.kill();
        this.timeline = undefined;
        Object.assign(this.now, { clouds: 0, rain: 0, mist: THIN_MIST });
        this.wetness = 0;
        for (const visits of [this.showers, this.mists]) visits.postpone();
    }

    /**
     * @param seconds - since the last frame
     * @param wind - from 0 to 1
     * @param night - from 0 to 1
     * @param distance - of the camera, in times of where it starts
     * @param turned - how wide the clock looks from the side the camera is on, from 0 to 1
     */
    update(seconds: number, wind: number, night: number, distance: number, turned: number): void {
        if (this.plan == 'now and then') {
            this.showers.update(seconds);
            this.mists.update(seconds);
        }
        const { rain, mist } = this.now;
        const drying = Math.max(0, this.wetness - seconds / DRYING_SECS);
        this.wetness = rain > this.wetness ? Math.min(rain, this.wetness + seconds / 15) : Math.max(rain, drying);

        const { uniforms } = this;
        this.rain.visible = rain > 0;
        this.drips.visible = this.wetness > 0;
        // starting over keeps the time small enough for a phone to tell the frames apart
        uniforms.time.value = this.wetness > 0 ? uniforms.time.value + seconds : 0;
        uniforms.rain.value = rain;
        uniforms.wetness.value = this.wetness;
        uniforms.lean.value = 0.05 + 0.22 * wind;
        uniforms.zoom.value = Math.max(1, distance);
        uniforms.turned.value = turned;
        uniforms.night.value = night;
        uniforms.color.value.copy(DAY_DROPS).lerp(NIGHT_DROPS, night);

        for (const { material, drift, strength } of this.banks) {
            material.uniforms.shift.value = (material.uniforms.shift.value + seconds * drift * (1 + 3 * wind) / MIST_TILE) % 1;
            material.uniforms.strength.value = strength * mist;
        }
    }

    private shower(onLeft: () => void): void {
        const { now } = this;
        const pace = WEATHER_PREVIEW ? 0.25 : 1;
        const stay = WEATHER_PREVIEW ? 25 : random(SHOWER_SECS[0], SHOWER_SECS[1]);
        const heavy = random(0.65, 1);
        const timeline = this.begin(onLeft);
        timeline.to(now, { clouds: 1, mist: 0.75, duration: 40 * pace, ease: 'sine.inOut' }, 0)
            .to(now, { rain: heavy, duration: 40 * pace, ease: 'sine.in' }, 20 * pace)
            .to(now, { rain: heavy * 0.65, duration: stay / 4, repeat: 3, yoyo: true, ease: 'sine.inOut' })
            .to(now, { rain: 0, duration: 45 * pace, ease: 'sine.out' }, '>')
            .to(now, { clouds: 0, duration: 60 * pace, ease: 'sine.inOut' }, '<30%')
            // mist rises from the wet ground
            .to(now, { mist: 1, duration: 40 * pace, ease: 'sine.inOut' }, '<')
            .to(now, { mist: THIN_MIST, duration: 90 * pace, ease: 'sine.inOut' }, `>${20 * pace}`);
    }

    private thicken(onLeft: () => void): void {
        const pace = WEATHER_PREVIEW ? 0.25 : 1;
        this.begin(onLeft)
            .to(this.now, { mist: 1, duration: 45 * pace, ease: 'sine.inOut' })
            .to(this.now, { mist: THIN_MIST, duration: 60 * pace, ease: 'sine.inOut' }, `>${random(MIST_SECS[0], MIST_SECS[1]) * pace / 2}`);
    }

    private begin(onLeft: () => void): gsap.core.Timeline {
        this.timeline = gsap.timeline({
            onComplete: () => {
                this.timeline = undefined;
                onLeft();
            }
        });
        return this.timeline;
    }

    /** @param drops - four numbers for each, which the shader places it with */
    private createDrops(place: string, renderOrder: number, drops: number[][]): Mesh {
        const corners = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
        const positions = new Array<number>();
        const places = new Array<number>();
        for (const drop of drops) {
            for (const [x, y] of corners) {
                positions.push(x, y, 0);
                places.push(...drop);
            }
        }
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
        geometry.setAttribute('drop', new BufferAttribute(new Float32Array(places), 4));
        const inFront = renderOrder > 0;
        const material = new ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: `
                attribute vec4 drop;
                uniform float time, rain, wetness, lean, zoom, turned, night;
                varying vec2 at;
                varying float ring, opacity;
                const float GROUND = ${(GROUND_TOP - 0.3).toFixed(2)};
                ${place}
                void main() {
                    at = position.xy;
                    ring = 0.0;
                    opacity = 1.0;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(placeDrop(), 1.0);
                }`,
            fragmentShader: `
                uniform float fade;
                uniform vec3 color;
                varying vec2 at;
                varying float ring, opacity;
                void main() {
                    // a streak that is thin at the top, or the ring of a splash
                    float streak = (1.0 - abs(at.x)) * smoothstep(1.0, 0.1, at.y) * smoothstep(0.0, 0.08, at.y);
                    float reach = length(vec2(at.x, at.y * 2.0 - 1.0));
                    float ripple = smoothstep(0.55, 0.8, reach) * smoothstep(1.0, 0.85, reach);
                    float alpha = mix(streak, ripple, ring) * opacity * fade;
                    gl_FragColor = vec4(color * alpha, alpha);
                }`,
            depthTest: false, depthWrite: false, transparent: inFront,
            blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor
        });
        const mesh = new Mesh(geometry, material);
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = false;
        return mesh;
    }
}

// Each places one corner of a drop. `position` is its corner: x from -1 to 1, y from 0 to 1.

/** drop: place sideways, place in the fall, nearness, and the least rain it falls in */
const RAIN = `
    vec3 placeDrop() {
        float nearness = drop.z;
        float bottom = mix(-15.5, -21.5, nearness);
        float height = ${TOP.toFixed(1)} * zoom - bottom;
        float fallen = drop.y + time * mix(24.0, 42.0, nearness) / height;
        // it comes down in another place each time
        float x = (fract(drop.x + floor(fallen) * 0.618) * 2.0 - 1.0) * 62.0 * zoom;
        float y = bottom + height * (1.0 - fract(fallen));
        opacity = mix(0.55, 0.8, nearness) * mix(1.0, 0.65, night) * smoothstep(drop.w - 0.08, drop.w, rain);
        y += position.y * mix(1.1, 2.4, nearness);
        x += position.x * mix(0.05, 0.07, nearness) * mix(1.0, 0.75, night) * zoom + lean * y;
        return vec3(x, y, mix(-8.0, 3.0, nearness));
    }`;

/** drop: place sideways, time of its splash, place on the ground, and the least rain it falls in */
const SPLASH = `
    vec3 placeDrop() {
        float turns = drop.y + time * 1.6;
        float age = fract(turns);
        float x = (fract(drop.x + floor(turns) * 0.618) * 2.0 - 1.0) * 40.0;
        float y = GROUND - 3.2 * fract(drop.z + floor(turns) * 0.414);
        ring = 1.0;
        opacity = 0.75 * (1.0 - age) * smoothstep(drop.w - 0.08, drop.w, rain);
        return vec3(x + position.x * 0.6 * age, y + (position.y - 0.5) * 0.4 * age, 0.0);
    }`;

/** drop: where it hangs, whether that is on the clock, and the least wetness it falls in */
const DRIP = `
    vec3 placeDrop() {
        float period = mix(2.4, 6.5, drop.w);
        float falling = mod(time + drop.w * 40.0, period) - (period - 1.7);
        float x = drop.x * mix(1.0, turned, drop.z);
        float ground = GROUND - 1.2 - 0.8 * drop.w;
        float landing = sqrt((drop.y - ground) / 24.0);
        opacity = 0.9 * smoothstep(drop.w - 0.08, drop.w, wetness);
        if (falling > landing) {
            float age = min(1.0, (falling - landing) / 0.4);
            ring = 1.0;
            opacity *= 1.0 - age;
            return vec3(x + position.x * 0.8 * age, ground + (position.y - 0.5) * 0.5 * age, 0.5);
        }
        // it grows until it is heavy enough
        float size = smoothstep(-(period - 1.7), -0.2, falling);
        float fallen = 24.0 * pow(max(0.0, falling), 2.0);
        float y = drop.y - fallen + position.y * (0.32 * size + min(1.3, fallen * 0.25));
        return vec3(x + position.x * 0.12 * size, y - 0.55 * size, 0.5);
    }`;
