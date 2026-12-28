import {
    AddEquation, AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Group, LineBasicMaterial,
    LineSegments, MathUtils as ThreeMath, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, Points, ShaderMaterial, Sprite,
    SpriteMaterial, Texture, Vector2, Vector3
} from "./three-component";
import {
    Area, BRANCH_SHAPE, CROWN_BASE, GROUND_AREA, GROUND_TILE, ROPE_X, ROPE_Y, TREE_AREA, WOODS, WOODS_AREA, WOODS_FLOOR_AREA, WOODS_TILE,
    LOWER_FORK_PLACE, LeafyPicture, TRUNK, Trunk, branchShape, paintBeam, paintFoliage, paintGlow, paintMoon, paintTree, paintWoods, paintWoodsFloor
} from "./forest-art";
import { Butterfly, Deer, Owl, Squirrel } from "./forest-animals";
import { Woodsmen, isWideEnough } from "./woodsmen";
import {
    CORNER_AREA, FERNS_AREA, FERN_ROW_AREA, FERN_ROW_TILE, MEADOW_AREA, MEADOW_TILE, STONES_AREA, paintCorner, paintFernRow, paintFerns, paintGround,
    paintMeadow, paintStones
} from "./forest-floor-art";
import { BLOSSOMS, FLOWERS_AREA, paintFlowers } from "./forest-flowers-art";
import { BRANCH_SNOW_AREA, WOODS_SNOW_AREA, paintBranchSnow, paintGroundSnow, paintRingSnow, paintStonesSnow, paintWoodsSnow, ringSnowArea } from "./forest-snow-art";
import { ForestWeather, WeatherPlan } from "./forest-weather";
import { Light, isFireflySeason, isWinter, lightAt } from "./daylight";
import { AnimalLight } from "./animal-light";
import { seasonColor } from "./leaf-seasons";
import { leafColor, leafTint } from "./themes";
import { Lightning } from "./lightning";
import { moonPhaseAt, moonShareAt } from "./moon-phase";
import { Moonlight } from "./moonlight";
import { MathUtils } from "./util";
import { Preview, isPreviewing, previewFromAddress, previewTime, previewWeather, windOf } from "./preview";
import { TemperatureUnit, Thermometer } from "./thermometer";
import { Performer, Visits } from "./visits";
import { Birdsong, WoodsmanSound } from "./wood-sound";
import { Breeze } from "./breeze";
import { gsap } from "gsap";

const FADE_SECS = 2.5;
const REACH = 320;                        // to each side, enough for a wide view zoomed all the way out
const DEEP = 600;                         // the ground goes down this far, enough when zoomed all the way out too
export const START_DISTANCE = 52;         // of the camera
const PAINTED_FROM = 30;                  // the pictures are painted as seen from this distance

const WOODS_DEPTHS = [26, 17, 9, 4];      // behind the clock, for each of WOODS
const CLEARED = [0.6, 1, 1, 1];           // how much the trees of each of WOODS fade behind the clock
const CLEARING_EDGE = 1.9;                // the woods are dense again from here on, in times the radius of the ring

const BEAMS = [                           // where they cross the top of the view, width and strength
    [-34, 4, 0.7], [-27, 7, 0.85], [-17, 3.5, 0.65], [-9.5, 8, 0.75], [2, 4.5, 0.6]
];
const BEAM_LEAN = 0.43;                   // in radians
const BEAM_LENGTH = 50;
const BEAM_SECS = [9, 17];                // to grow brighter and fainter again

const MOON_RADIUS = 5;
const MOON_X = [-7.5, -24.5];             // up and to the left of the clock, closer to it in a narrow view
const MOON_Y = [13, 9.3];
const MOON_ROW = 2;                       // of WOODS. The farthest trees would hide too much of it
const MOON_SHINE = 2.6;                   // how far it shines, in times its radius
// what changes from a new to a full moon, in times what it is on average
const MOON_BEAMS = [0.08, 1.7];
const MOON_BRIGHTENS = [0.85, 1.15];      // the woods and what is close by
const MOON_STARS = [1.25, 0.7];
const DIAL_GLOW = 0.85;                   // behind the clock by day
const FIREFLIES = 6;
const FIREFLY_SIZE = 0.75;                // across the glow. The light itself is a fifth of it, the size of the insect
const FIREFLY_WAIT_SECS = 45;             // from one to the next
const FIREFLY_PREVIEW_SECS = 2;
const FIREFLY_LEAVE_SECS = 5;             // for each of them
const FIREFLY_DUSK = 0.15;                // how dark it has to be for the first one, see Light
const FIREFLY_REACH = 45;                 // to each side, in a wide view
const FLOWERS_FADE_SECS = 6;

const SWAY = 0.05;                        // how far leaves move, in still air and in a gust
const GUST_SWAY = 0.3;
const BRANCH_DIP = 1.1;                   // how far the tip of the branch moves up and down in a storm
const WOODS_BEND = [0.6, 0.9, 1.2, 1.5];  // how far the tops of the trees lean in a storm, for each of WOODS
const CROWN_BEND = 1.6;                   // the old tree is stiffer than the thin ones behind it, but taller
const FERNS_BEND = 1.8;
const FLOWERS_BEND = 1.1;
const CORNER_BEND = 1.6;

// The plants in the lower corners of the view: the distance of the camera that they frame the view from, and their size.
const CORNERS = [[START_DISTANCE, 1], [100, 1.75]];
const CORNER_WIDTH = 60;                  // they are smaller where the view reaches less far to the sides than this
const ROPE_BOW = 0.35;                    // how far the middle of a rope is blown aside
const BUTTERFLY_WIND = 0.4;               // they stay away from here on

const SQUIRREL_WAIT_SECS = [15, 75];      // by day, from one visit to the next. Each animal has its own timer
const DEER_WAIT_SECS = [20, 90];
const OWL_WAIT_SECS = [20, 90];           // at night
const BUTTERFLY_WAIT_SECS = [20, 75];     // by day, for each of them
const ANIMAL_FIRST_WAIT_SECS = [1, 15];   // from when the forest shows, for each of them
const BUTTERFLIES = 3;
const WOODSMAN_WAIT_SECS = [4, 12];       // at any time of day. With the visit itself they come at least once a minute
const WOODSMAN_FIRST_WAIT_SECS = [2, 5];  // from when the forest shows
const WOODSMAN_RETRY_SECS = 2;            // when the squirrel is on the branch
const OLD_TREE_REACH = 7;                 // to each side of its trunk, near the ground
const HIDEOUT_CLEAR = 1.75;                // the far trees closer to the clock than this fade, see CLEARING_EDGE
const HIDEOUT_EDGE = 0.9;                 // of the view
const WOODSMAN_SHYNESS = 5;                // they hide when the pointer comes this close
const ANIMAL_RETRY_SECS = 5;              // when it is not the right time of day
const ANIMAL_MOONLIGHT = new Color(0.75, 0.85, 1);
const WHITE = new Color(0xffffff);
const RAIN_GLOOM = new Color(0.74, 0.81, 0.86); // tints the scene when it rains
const SNOW_GLOOM = new Color(0.86, 0.91, 0.97); // and when it snows
const SNOW_MOONLIGHT = [0.35, 0.75];      // snow is brighter than the rest of the forest at night, most of all on the clock
const STORM_GLOOM = new Color(0.6, 0.65, 0.76);   // on top of that of the rain, in a thunderstorm
const LIGHTNING = new Color(0.8, 0.87, 1);
const BOLT_ASPECT = 1.3;                  // in a narrower view a bolt would be right behind the dial
const LIGHTNING_ON_WOODS = 0.4;           // how much of it falls on the far trees
const LIGHTNING_NEARBY = 0.14;            // and close by, where the clock is
const DEER_ROW = 3;                       // of WOODS. It walks behind these trees

const HUSHING_RAIN = 0.6;                 // the birds fall silent from here on. More than light rain in SKIES

const ROPE_GROW_SECS = 5;
const ROPE_STRANDS = 13;
const ROPE_SEGMENTS = 36;
const ROPE_LEAFS = 7;
const ROPE_ANGLE = 0.61;                  // from 12 to where a rope meets the ring, in radians
const ROPE_COLORS = ['#6b5a35', '#4f6b35', '#7f8a45', '#8a6a48', '#5d4a2c'];

const BEHIND = -100;                      // render orders. The clock itself has 0
const IN_FRONT = 100;
export const BEHIND_WOODS = BEHIND + 1;   // for something far away in the sky

// Add ?wildlife to see the animals of that time of day visit again and again.
const WILDLIFE_PREVIEW = new URLSearchParams(location.search).has('wildlife');
const PREVIEW_WAIT_SECS = 4;

// Add ?woodsman to see the woodsmen again and again.
const WOODSMAN_PREVIEW = new URLSearchParams(location.search).has('woodsman');

/**
 * Blending for a picture that is already multiplied by its alpha. What is behind the clock has to be
 * drawn before its vines, which three.js draws as opaque. With this a picture can count as opaque too,
 * and still blend with what is there.
 */
const BLEND_OVER = {
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor
} as const;

/** A vine of a rope that winds around the others. */
type Strand = { radius: number, turns: number, start: number };

type Rope = {
    side: number,                         // -1 left, 1 right
    strands: Strand[],
    leafs: { sprite: Sprite, green: Color, seed: number, share: number, aside: number, size: number }[]
};

/**
 * A misty forest clearing around the clock, which hangs from the branch of an old tree.
 *
 * It is a stack of flat pictures, painted to be seen from the front. The light follows the time of
 * day, see daylight.ts.
 *
 * Call update() before each frame.
 */
export class Forest extends Object3D {

    private scenery?: Group;              // painted when the forest is first shown
    private clearings = new Array<{ depth: number, material: ShaderMaterial }>(); // the trees that make room for the clock
    private swaying = new Array<ShaderMaterial>();
    private fade = { value: 0 };
    private steadyTime = { value: 0 };
    private swayTime = { value: 0 };      // runs faster in the wind
    private blow = { value: 0 };          // the wind right now, from -1 to 1. Above 0 it blows to the right
    private branchDip = { value: 0 };
    private woodsLight = { value: new Color() };
    private nearLight = { value: new Color() };
    private beamLight = { value: new Color() };
    private moon: Mesh<PlaneGeometry, ShaderMaterial>;
    private dialGlow: ShaderMaterial;
    private sky: ShaderMaterial;
    private fireflies: ShaderMaterial;
    private firefliesOut = 0;             // how many have come out so far
    private fireflyWeather = false;
    private beams = new Array<{ material: ShaderMaterial, glow: { value: number } }>();
    private spell = 0;                    // the part of the wind that belongs to the gusts on the pile
    private lightning = new Lightning(seconds => this.onThunder?.(seconds));

    private light: Light;
    private weather: ForestWeather;
    private weatherPlan: WeatherPlan = 'now and then';
    private preview = previewFromAddress();
    private snow = new Array<ShaderMaterial>();       // the pictures of the snow that lies
    private frosted = new Array<{ material: ShaderMaterial, share: number }>();
    private snowLight = { value: new Color() };
    private ringSnow: ShaderMaterial;
    private ringSnowLight = { value: new Color() };
    private corners = new Array<{ mesh: Mesh, side: number, distance: number, size: number }>();
    private flowers: ShaderMaterial;
    private flowering?: number;           // how much the flowers show. Unknown until the first frame
    private latitude?: number;
    private month?: number;               // that the leaves live by, see leafMonth()
    private leafy = new Array<LeafyPicture>(); // the pictures that change with it
    private thermometer?: Thermometer;
    private temperature: { celsius?: number, unit: TemperatureUnit } = { unit: 'fahrenheit' };
    private squirrel: Squirrel;
    private deer: Deer;
    private owl: Owl;
    private butterflies = new Array<Butterfly>();
    private woodsmen: Woodsmen;
    private visits = new Array<Visits>();     // of the animals
    private woodsmenVisits: Visits;
    private trunks: Trunk[];              // of the nearest row of far trees, on one tile of the picture

    /** Called when the squirrel scolds, and when the owl hoots. */
    onChatter?: () => void;
    onHoot?: () => void;
    /** Called when one of the woodsmen laughs, whispers or rustles the leaves. */
    onWoodsman?: (sound: WoodsmanSound) => void;
    /** Called when they fall silent at once. */
    onWoodsmenHush?: () => void;

    /** Called in each frame, with how much it rains, from 0 to 1. */
    onRain?: (rain: number) => void;

    /** Called in each frame, with how windy it is in the town, from 0 to 1. */
    onWind?: (wind: number) => void;

    /** Called when lightning strikes, with the seconds until the thunder. */
    onThunder?: (seconds: number) => void;

    /** The light of fireworks on the woods. */
    fireGlow = new Color(0, 0, 0);
    /** Set around the new year, so that no other visit is in the way of the brothers. */
    isPartyNear = false;

    private ropes = new Array<Rope>();
    private ropeLines: LineSegments;
    private ropeGrowth = 0;
    private ropeTween: gsap.core.Tween;

    /**
     * @param leafTexture - for the leafs on the ropes
     * @param ringRadius - of the clock
     * @param camera - it always looks at the forest from the front
     * @param moonlight - turns the vines of the clock silver at night
     * @param animalLight - lets the light fall on the animals and the leaf pile
     * @param addWavingLeaf - lets a leaf wave in the wind
     */
    constructor(private leafTexture: Texture, private ringRadius: number, private camera: PerspectiveCamera,
        private moonlight: Moonlight, private animalLight: AnimalLight, private addWavingLeaf: (leaf: Sprite) => void) {
        super();
        this.visible = false;
    }

    /** Fade in, and let the ropes grow down to the clock. */
    show(): void {
        if (this.visible) return;
        if (this.scenery) this.weather.resume();
        else this.create();
        this.visible = true;
        gsap.fromTo(this.fade, { value: 0 }, { value: 1, duration: FADE_SECS, ease: 'power1.inOut' });
        this.ropeTween = gsap.fromTo(this, { ropeGrowth: 0 }, { ropeGrowth: 1, duration: ROPE_GROW_SECS, delay: FADE_SECS * 0.6, ease: 'power1.in' });
    }

    /** Show the temperature on the trunk, or take the thermometer away. Call at any time. */
    setTemperature(celsius: number | undefined, unit: TemperatureUnit): void {
        this.temperature = { celsius, unit };
        this.thermometer?.show(celsius, unit);
    }

    /** Choose the showers and mist. Call at any time. */
    setWeather(plan: WeatherPlan): void {
        this.weatherPlan = plan;
        this.applyWeather(isPreviewing(this.preview));
    }

    /** Show other conditions than the real ones. Call at any time. */
    setPreview(preview: Preview): void {
        this.preview = preview;
        this.applyWeather(true);
    }

    /** What is shown right now, whether it is real or a preview. The wind is in miles per hour, see Preview. */
    get conditions(): { time: Date, moon: number, wind: number, preview: Preview } {
        const { preview, weatherPlan } = this;
        return { time: this.time(), moon: preview.moon ?? moonShareAt(new Date()), wind: windOf(preview, weatherPlan), preview };
    }

    private applyWeather(isPreview: boolean): void {
        this.weather?.setPlan(previewWeather(this.preview, this.weatherPlan), isPreview);
    }

    /** Tell where the town is, as that sets the season. Without it the clock guesses. Call at any time. */
    setLatitude(latitude?: number): void {
        this.latitude = latitude;
    }

    /** Give the trees and the ropes the leaves of a month, see leafMonth(). Call at any time. */
    setSeason(month?: number): void {
        this.month = month;
        for (const picture of this.leafy) picture.paint(month);
        this.colorRopeLeafs();
    }

    /** Tell whether the weather of the town is known to be right for fireflies. Call at any time. */
    setFireflyWeather(suits: boolean): void {
        this.fireflyWeather = suits;
    }

    hide(): void {
        gsap.killTweensOf([this.fade, this]);
        this.moonlight.set(0);
        this.animalLight.reset();
        for (const animal of [this.squirrel, this.deer, this.owl, this.woodsmen, ...this.butterflies]) animal?.leave();
        this.weather?.clear();
        this.firefliesOut = 0;
        this.onRain?.(0);
        this.onWind?.(0);
        this.visible = false;
    }

    /**
     * @param seconds - since the last frame
     * @param gust - whether a run of gusts blows over the pile: -1 to the left, 1 to the right, or 0
     */
    update(seconds: number, gust: number): void {
        if (!this.visible) return;
        seconds = Math.min(seconds, 0.1);
        this.updateWind(seconds, gust);
        this.lightning.update(seconds, this.weather.now.thunder);

        const inFlower = this.isInFlower() ? 1 : 0;
        this.flowering = ThreeMath.clamp(inFlower, (this.flowering ?? inFlower) - seconds / FLOWERS_FADE_SECS,
            (this.flowering ?? inFlower) + seconds / FLOWERS_FADE_SECS);
        this.updateLight();
        this.updateFireflies(seconds);
        const width = ThreeMath.clamp((this.camera.aspect - 0.5) / 0.9, 0, 1);
        this.moon.position.set(ThreeMath.lerp(MOON_X[0], MOON_X[1], width), ThreeMath.lerp(MOON_Y[0], MOON_Y[1], width), 0);

        this.placeCorners();

        // the clearing is as large as the ring looks, also when zoomed
        const distance = this.camera.position.length();
        for (const { depth, material } of this.clearings) {
            material.uniforms.clearing.value = this.ringRadius * (1 + depth / distance) / (1 + depth / PAINTED_FROM);
        }
        this.thermometer.update(this.light.moon);
        this.updateAnimals(seconds);
        this.weather.update(seconds, this.blow.value, this.light.moon, distance / PAINTED_FROM);
        this.onRain?.(this.weather.now.rain);
        this.onWind?.(Math.abs(this.weather.now.wind + this.weather.now.gusts) / 2);
        this.scenery.updateMatrixWorld();
        this.updateRopes();
    }

    /** Keep the tall plants in the lower corners of the view, however wide it is. */
    private placeCorners(): void {
        const slope = Math.tan(this.camera.fov * Math.PI / 360);
        const scale = ThreeMath.clamp(this.viewWidth() / CORNER_WIDTH, 0.4, 1);
        for (const { mesh, side, distance, size } of this.corners) {
            mesh.position.set(side * distance * slope * this.camera.aspect, -distance * slope, 0);
            mesh.scale.set(-side * size * scale, size * scale, 1);
        }
    }

    /** The wind of the town. It is still if that is not known, or not wanted. */
    get breeze(): Breeze | undefined {
        return this.visible ? this.weather?.breeze : undefined;
    }

    private updateWind(seconds: number, gust: number): void {
        const { breeze, now } = this.weather;
        breeze.update(seconds, now);
        this.spell += (gust - this.spell) * Math.min(1, seconds * 1.5);
        const blow = this.blow.value = ThreeMath.clamp(breeze.at(0) + this.spell, -1, 1);
        const strength = Math.abs(blow);
        this.steadyTime.value += seconds;
        this.swayTime.value += seconds * (1 + 2 * strength);
        for (const material of this.swaying) material.uniforms.sway.value = SWAY + (GUST_SWAY - SWAY) * strength;
        // the branch is heavy, so it moves slowly
        const t = this.steadyTime.value;
        this.branchDip.value = BRANCH_DIP * strength * (0.65 * Math.sin(t * 1.3) + 0.35 * Math.sin(t * 2.1 + 1) - 0.3);
    }

    private updateAnimals(seconds: number): void {
        if (!this.woodsmen.isOpening) for (const visits of [...this.visits, this.woodsmenVisits]) visits.update(seconds);
        for (const animal of [this.squirrel, this.deer, this.owl, this.woodsmen, ...this.butterflies]) animal.update(seconds);
        // these two sit on the branch
        for (const { position } of [this.squirrel, this.owl]) position.y += this.branchDip.value * branchShape(position.x);
        if (this.weather.now.rain > 0.2 || this.isTooWindy() || !this.isInFlower()) {
            for (const butterfly of this.butterflies) if (butterfly.visible) butterfly.flee();
        }
    }

    /** The time that sets the light and the season. */
    time(): Date {
        return previewTime(this.preview);
    }

    private updateLight(): void {
        const time = this.time();
        const light = this.light = lightAt(time);
        const phase = moonPhaseAt(new Date(), this.latitude, this.preview.moon); // tonight's, also in a preview of another season
        // a half moon gives much less than half the light of a full one
        const byMoon = ([atNew, atFull]: number[]) => ThreeMath.lerp(1, ThreeMath.lerp(atNew, atFull, phase.lit ** 1.5), light.moon);
        const { clouds, rain, snow } = this.weather.now;
        const { snowCover } = this.weather;
        const clear = 1 - clouds;
        const gloom = WHITE.clone().lerp(RAIN_GLOOM.clone().lerp(SNOW_GLOOM, snow / (rain + snow || 1)), clouds);
        gloom.multiply(WHITE.clone().lerp(STORM_GLOOM, this.weather.now.thunder));
        const { glow, bolt, x, seed } = this.lightning;
        this.woodsLight.value.copy(light.woods).multiply(gloom).multiplyScalar(byMoon(MOON_BRIGHTENS)).lerp(LIGHTNING, LIGHTNING_ON_WOODS * glow);
        this.nearLight.value.copy(light.near).multiply(gloom).multiplyScalar(byMoon(MOON_BRIGHTENS)).lerp(LIGHTNING, LIGHTNING_NEARBY * glow);
        this.woodsLight.value.add(this.fireGlow.clone().multiplyScalar(0.55));
        this.nearLight.value.add(this.fireGlow.clone().multiplyScalar(0.3));
        this.sky.uniforms.glow.value = glow;
        this.sky.uniforms.bolt.value = this.camera.aspect > BOLT_ASPECT ? bolt : 0;
        this.sky.uniforms.strike.value.set(x, seed);
        this.sky.uniforms.aspect.value = this.camera.aspect;
        // clouds make it less gray than the rest
        this.snowLight.value.copy(light.near).multiply(gloom.clone().lerp(WHITE, 0.6));
        this.ringSnowLight.value.copy(this.snowLight.value).lerp(ANIMAL_MOONLIGHT, SNOW_MOONLIGHT[1] * light.moon);
        this.snowLight.value.lerp(ANIMAL_MOONLIGHT, SNOW_MOONLIGHT[0] * light.moon);
        for (const material of this.snow) material.uniforms.strength.value = snowCover;
        this.ringSnow.uniforms.strength.value = snowCover * this.ropeGrowth; // there has to be a clock for it to lie on
        for (const { material, share } of this.frosted) material.uniforms.frost.value = share * snowCover;
        this.flowers.uniforms.strength.value = this.flowering;
        this.beamLight.value.copy(light.beams);
        // the moon shines on the animals, or they would be hard to see
        this.animalLight.tint.value.copy(this.nearLight.value).lerp(ANIMAL_MOONLIGHT, 0.45 * light.moon)
            .lerp(WHITE, 0.25 * (1 - light.moon)) // so that the aardvark stands out from the pile at sunset
            .lerp(WHITE, 1 - this.fade.value);
        this.animalLight.earth.value = this.fade.value;
        const moon = this.moon.material.uniforms;
        moon.strength.value = light.moon * (1 - 0.65 * clouds) * (1 - this.weather.now.thunder);
        moon.lit.value = phase.lit;
        moon.sun.value.set(Math.sin(phase.angle), -Math.cos(phase.angle));
        this.moon.rotation.z = phase.turn;
        this.dialGlow.uniforms.strength.value = DIAL_GLOW * (1 - light.silver);
        this.moonlight.set(light.silver * this.fade.value);
        this.sky.uniforms.skyTop.value.copy(light.skyTop).multiply(gloom);
        this.sky.uniforms.skyMiddle.value.copy(light.skyMiddle).multiply(gloom);
        this.sky.uniforms.skyLow.value.copy(light.skyLow).multiply(gloom);
        this.sky.uniforms.stars.value = light.stars * clear * byMoon(MOON_STARS);
        (this.ropeLines.material as LineBasicMaterial).color.copy(this.nearLight.value);
        const beamStrength = light.beamStrength * byMoon(MOON_BEAMS) * (1 - 0.9 * clouds);
        for (const { material, glow } of this.beams) material.uniforms.strength.value = glow.value * beamStrength;
    }

    private create(): void {
        this.scenery = new Group();
        this.add(this.scenery);

        let order = BEHIND;
        let [behindWoods, frontOfWoods] = [BEHIND, BEHIND];
        this.weather = new ForestWeather(this.scenery, this.ringRadius, this.fade, this.branchDip);
        const addMist = (renderOrder: number, bottom: number, top: number, drift: number, strength: number) =>
            this.weather.addMist(this.addPart, this.woodsLight, renderOrder, bottom, top, drift, strength);
        this.createSky(order++);
        order++; // for BEHIND_WOODS
        WOODS.forEach((row, i) => {
            if (i == MOON_ROW) this.createMoon(order++);
            if (i == DEER_ROW) this.createDeer(order++);
            const scale = (PAINTED_FROM + WOODS_DEPTHS[i]) / PAINTED_FROM;
            const woods = paintWoods(row);
            if (i == WOODS.length - 1) {
                this.trunks = woods.trunks;
                behindWoods = order++;
            }
            const trees = this.addPicture(this.addLeafy(woods), WOODS_AREA, order++, WOODS_TILE);
            if (i == WOODS.length - 1) frontOfWoods = order++;
            trees.material.uniforms.light = this.woodsLight;
            trees.material.uniforms.cleared.value = CLEARED[i];
            this.bend(trees.material, WOODS_BEND[i], row.base, WOODS_AREA.top);
            this.clearings.push({ depth: WOODS_DEPTHS[i], material: trees.material });
            const floor = this.addPicture(paintWoodsFloor(row), WOODS_FLOOR_AREA, order++, WOODS_TILE);
            floor.material.uniforms.light = this.woodsLight;
            const snow = this.addSnow(paintWoodsSnow(row), WOODS_SNOW_AREA, order++, WOODS_TILE);
            for (const mesh of [trees, floor, snow]) {
                mesh.scale.set(scale, scale, 1);
                mesh.position.z = -WOODS_DEPTHS[i];
            }
            if (i > 0) addMist(order++, -21, 3 + 4 * i, 0.35 * (i % 2 ? 1 : -1.4), 0.9);
        });
        const rainOrder = order++;

        const beam = paintBeam();
        for (const [x, width, strength] of BEAMS) {
            const mesh = this.addPicture(beam, { left: -width / 2, right: width / 2, bottom: -BEAM_LENGTH, top: 0 }, order++);
            mesh.position.set(x, 27, 0);
            mesh.rotation.z = BEAM_LEAN;
            mesh.material.uniforms.light = this.beamLight;
            const beamGlow = { value: strength };
            this.beams.push({ material: mesh.material, glow: beamGlow });
            gsap.fromTo(beamGlow, { value: strength }, {
                value: strength * 0.35, duration: MathUtils.random(BEAM_SECS[0], BEAM_SECS[1]) / 2,
                ease: 'sine.inOut', repeat: -1, yoyo: true
            }).seek(MathUtils.random(0, 30));
        }

        // By day a bright face keeps the numbers easy to read, whatever is behind them. At night they are silver.
        const glow = this.ringRadius * 1.45;
        this.dialGlow = this.addPicture(paintGlow(), { left: -glow, right: glow, bottom: -glow, top: glow }, order++).material;
        const foliage = [];
        const nearby = [
            this.addPicture(this.addLeafy(paintGround()), GROUND_AREA, order++, GROUND_TILE),
            this.addPicture(paintTree(), TREE_AREA, order + 1)
        ];
        this.addSnow(paintGroundSnow(), GROUND_AREA, order, GROUND_TILE);
        const behindTree = order + 0.5;
        order += 2;
        nearby.push(this.addPicture(paintStones(), STONES_AREA, order++));
        this.addSnow(paintStonesSnow(), STONES_AREA, order++);
        this.thermometer = new Thermometer(this.addPart, () => order++, this.animalLight.tint);
        const branchSnow = this.addSnow(paintBranchSnow(), BRANCH_SNOW_AREA, order++);
        const inFrontOfTree = order++;
        const ringSnow = this.addSnow(paintRingSnow(this.ringRadius), ringSnowArea(this.ringRadius), IN_FRONT - 1);
        ringSnow.material.uniforms.light = this.ringSnowLight;
        ringSnow.material.side = DoubleSide;
        this.ringSnow = ringSnow.material;
        this.add(ringSnow); // it belongs to the clock, not to the scenery
        nearby.push(
            foliage[0] = this.addPicture(this.addLeafy(paintFoliage()), TREE_AREA, order++),
            foliage[1] = this.addPicture(this.addLeafy(paintFerns()), FERNS_AREA, IN_FRONT),
            foliage[2] = this.addPicture(paintFlowers(), FLOWERS_AREA, IN_FRONT + 0.1)
        );
        const floor = this.createFloorPlants();
        foliage.push(...floor);
        nearby.push(...floor);
        for (const { material } of nearby) material.uniforms.light = this.nearLight;
        this.flowers = foliage[2].material;
        this.frosted = [{ material: foliage[0].material, share: 0.35 }, ...[foliage[1], ...floor].map(({ material }) => ({ material, share: 0.6 }))];
        this.swaying.push(...foliage.map(({ material }) => material));
        for (const { material } of [nearby[1], foliage[0], branchSnow]) material.uniforms.onBranch.value = 1;
        for (const { material } of [nearby[1], foliage[0], branchSnow]) this.bend(material, CROWN_BEND, CROWN_BASE, TREE_AREA.top);
        this.bend(foliage[1].material, FERNS_BEND, -24, -16);
        this.bend(foliage[2].material, FLOWERS_BEND, FLOWERS_AREA.bottom, FLOWERS_AREA.top);
        this.thermometer.show(this.temperature.celsius, this.temperature.unit);
        this.createWoodsmen({ behind: behindTree, front: inFrontOfTree, behindWoods, frontOfWoods }, order++);
        this.createBranchAnimals(order++);
        addMist(IN_FRONT + 2, -25, -13, 0.8, 0.75);
        this.weather.addRain(rainOrder, IN_FRONT + 3);
        this.applyWeather(isPreviewing(this.preview));
        this.scheduleVisits();
        this.createRopes();
        this.createFireflies();
    }

    /** The plants that fill the forest floor: more ferns to the sides, the meadow, and tall plants in the corners of the view. */
    private createFloorPlants(): Mesh<PlaneGeometry, ShaderMaterial>[] {
        const plants = [];
        const row = this.addLeafy(paintFernRow());
        for (const side of [-1, 1]) {
            for (let i = 0; FERN_ROW_AREA.left + i * FERN_ROW_TILE < REACH; i++) {
                const mesh = this.addPicture(row, FERN_ROW_AREA, IN_FRONT);
                mesh.position.x = side < 0 ? -FERN_ROW_AREA.left - FERN_ROW_AREA.right - i * FERN_ROW_TILE : i * FERN_ROW_TILE;
                this.bend(mesh.material, FERNS_BEND, -24, -16);
                plants.push(mesh);
            }
        }
        plants.push(this.addPicture(this.addLeafy(paintMeadow()), MEADOW_AREA, IN_FRONT + 0.2, MEADOW_TILE));
        for (const side of [-1, 1]) {
            const corner = this.addLeafy(paintCorner());
            for (const [distance, size] of CORNERS) {
                const mesh = this.addPicture(corner, CORNER_AREA, IN_FRONT + 0.3);
                mesh.material.side = DoubleSide; // the right one is mirrored
                this.bend(mesh.material, CORNER_BEND, 0, CORNER_AREA.top);
                this.corners.push({ mesh, side, distance, size });
                plants.push(mesh);
            }
        }
        return plants;
    }

    /** Have a picture follow the season. */
    private addLeafy(picture: LeafyPicture): Texture {
        picture.paint(this.month);
        this.leafy.push(picture);
        return picture.texture;
    }

    /** Let what grows in a picture lean with the wind, from its roots up. @param reach - how far, at the top */
    private bend({ uniforms }: ShaderMaterial, reach: number, bottom: number, top: number): void {
        uniforms.bend.value = reach;
        uniforms.roots.value.set(bottom, top - bottom);
    }

    /** Add a picture of snow, which shows once it has snowed. */
    private addSnow(texture: Texture, area: Area, renderOrder: number, tile?: number): Mesh<PlaneGeometry, ShaderMaterial> {
        const mesh = this.addPicture(texture, area, renderOrder, tile);
        mesh.material.uniforms.light = this.snowLight;
        this.snow.push(mesh.material);
        return mesh;
    }

    private readonly addPart = (texture: Texture, area: Area, renderOrder: number, tile?: number) =>
        this.addPicture(texture, area, renderOrder, tile);

    /** Half the width of the view at the clock, as seen from where the camera starts. */
    private readonly viewWidth = () =>
        START_DISTANCE * Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect;

    private createDeer(renderOrder: number): void {
        const row = DEER_ROW - 1;
        const scale = (PAINTED_FROM + WOODS_DEPTHS[row]) / PAINTED_FROM;
        this.deer = new Deer(this.addPart, renderOrder, this.woodsLight, WOODS[row].base - 0.2, scale, this.viewWidth);
        this.deer.position.z = -WOODS_DEPTHS[row];
        this.scenery.add(this.deer);
    }

    private createWoodsmen(orders: ConstructorParameters<typeof Woodsmen>[1], overLeaves: number): void {
        const depth = WOODS_DEPTHS[WOODS_DEPTHS.length - 1];
        const woods = new Group();
        woods.scale.setScalar((PAINTED_FROM + depth) / PAINTED_FROM);
        woods.position.z = -depth;
        this.woodsmen = new Woodsmen(this.addPart, orders, overLeaves, this.animalLight.tint, woods, () => ({
            isNight: this.light.moon > 0.3,
            isCold: this.weather.snowCover > 0 || this.weather.now.snow > 0 || isWinter(this.time(), this.latitude),
            isSnowy: this.weather.snowCover > 0,
            leafColor: () => seasonColor(new Color('#8dbb4a'), this.month, Math.random(), Math.random()),
            canClimb: this.canSeeFork(),
            trunks: this.findHideouts()
        }));
        this.woodsmen.onSound = (sound, place) => this.onWoodsman?.({ ...sound, x: place.project(this.camera).x });
        this.woodsmen.onHush = () => this.onWoodsmenHush?.();
        this.scenery.add(this.woodsmen);
    }

    /** The trees of the nearest row that the woodsmen can hide behind: in view, and not behind the clock or the old tree. */
    private findHideouts(): Trunk[] {
        const depth = WOODS_DEPTHS[WOODS_DEPTHS.length - 1];
        const { base } = WOODS[WOODS.length - 1];
        const scale = (PAINTED_FROM + depth) / PAINTED_FROM;
        const clearing: number = this.clearings[this.clearings.length - 1].material.uniforms.clearing.value;
        const project = (x: number, y: number, z: number) => new Vector3(x, y, z).project(this.camera);
        const footY = base + 3;
        const treeX = TRUNK[1][0];
        const [treeLeft, treeRight] = [-1, 1].map(side => project(treeX + side * OLD_TREE_REACH, footY, 0).x);
        const found: Trunk[] = [];
        for (const { middleAt, halfWidthAt } of this.trunks.filter(isWideEnough)) {
            for (let tile = -4; tile < 4; tile++) {
                const shift = tile * WOODS_TILE;
                const x = middleAt(0) + shift;
                const spot = project(x * scale, footY * scale, -depth);
                if (Math.abs(spot.x) > HIDEOUT_EDGE || Math.abs(spot.y) > HIDEOUT_EDGE) continue;
                if (spot.x > treeLeft && spot.x < treeRight) continue;
                if (Math.hypot(x, footY * 0.55) < clearing * HIDEOUT_CLEAR) continue;
                found.push({ middleAt: height => middleAt(height) + shift, halfWidthAt });
            }
        }
        return found;
    }

    /** Whether the brothers would be in view in the forks of the old tree. */
    canSeeFork(): boolean {
        const { x, y } = new Vector3(...LOWER_FORK_PLACE, 0).project(this.camera);
        return Math.abs(x) < 0.95 && Math.abs(y) < 0.95;
    }

    private canSeeWoodsmen(): boolean {
        return this.canSeeFork() || this.findHideouts().length > 0;
    }

    /**
     * Have the woodsman and his little brother peek out right away, in the old tree or behind the far ones in turn.
     *
     * @returns where they do, across and up the view, each from -1 to 1. It is empty if all these trees are out of view
     */
    callWoodsmen(): { x: number, y: number }[] {
        if (!this.visible || !this.canSeeWoodsmen()) return [];
        this.woodsmenVisits.call();
        return this.woodsmen.visitedPlaces.map(place => place.clone().project(this.camera));
    }

    /**
     * Have the brothers celebrate the new year in the old tree, see Woodsmen.
     *
     * @param toMidnight - seconds until then
     * @param until - seconds after midnight when they leave
     */
    celebrate(toMidnight: number, until: number): void {
        this.squirrel.leave();
        // to the visits it is one of them
        if (!this.woodsmenVisits.isOn) this.woodsmenVisits.hold();
        this.woodsmen.celebrate(toMidnight, until, () => this.woodsmenVisits.postpone());
    }

    /** Have the brothers play the joke of the first visit, see Opening. The ropes wait until growRopes(). */
    playOpening(): void {
        this.ropeTween.pause(0);
        this.woodsmenVisits.hold();
        this.woodsmen.playOpening(() => this.woodsmenVisits.postpone());
    }

    growRopes(): void {
        this.ropeTween.play();
    }

    /** Let them be shy again, as the opening was skipped. */
    endOpening(): void {
        this.woodsmen.isOpening = false;
    }

    /** Have them leave the party at once, as the time has changed. */
    endParty(): void {
        this.woodsmen?.endParty();
    }

    /** They call out a number, or the greeting. */
    callOut(isGreeting: boolean): void {
        this.woodsmen?.callOut(isGreeting);
    }

    /** Tell where the pointer moves, as the woodsmen are shy. Both go from -1 to 1 across the view. */
    pointAt(x: number, y: number): void {
        if (!this.visible) return;
        for (const { place, brother } of this.woodsmen.places) {
            const spot = place.clone().project(this.camera);
            const reach = place.clone().setY(place.y + WOODSMAN_SHYNESS).project(this.camera).y - spot.y;
            if (Math.hypot((x - spot.x) * this.camera.aspect, y - spot.y) < reach) return this.woodsmen.duck(brother);
        }
    }

    private createBranchAnimals(renderOrder: number): void {
        this.squirrel = new Squirrel(this.addPart, renderOrder, this.animalLight.tint);
        this.squirrel.onChatter = () => this.onChatter?.();
        this.owl = new Owl(this.addPart, renderOrder, this.animalLight.tint, { value: WHITE }, this.viewWidth);
        this.owl.onHoot = () => this.onHoot?.();
        this.butterflies = Array.from({ length: BUTTERFLIES }, (_, i) =>
            new Butterfly(this.addPart, IN_FRONT + 0.4 + i * 0.1, this.animalLight.tint, i, BLOSSOMS, this.viewWidth));
        this.scenery.add(this.squirrel, this.owl, ...this.butterflies);
    }

    /**
     * @param others - animals that come to the clock whatever is behind it
     * @returns all animals of the scene in random order. The ones of the forest are among them while it shows
     */
    shuffleAnimals(others: Performer[]): Performer[] {
        const performers = [...others];
        if (this.visible) {
            const [squirrel, deer, owl, ...butterflies] = this.visits;
            performers.push(
                { visits: squirrel, canCome: () => !this.owl.visible && !this.woodsmen.visible },
                { visits: deer, canCome: () => true },
                { visits: owl, canCome: () => !this.squirrel.visible },
                // without flowers they would only keep the others waiting
                ...(this.isInFlower() ? butterflies : []).map(visits => ({ visits, canCome: () => this.canFlutter() })));
            if (this.canSeeWoodsmen()) performers.push({ visits: this.woodsmenVisits, canCome: () => !this.squirrel.visible });
        }
        for (let i = performers.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [performers[i], performers[j]] = [performers[j], performers[i]];
        }
        if (this.visible) {
            // they share the branch, and the owl stays longer. So the squirrel goes first
            const [first, last] = [this.visits[0], this.visits[2]].map(visits => performers.findIndex(one => one.visits == visits));
            if (first > last) [performers[first], performers[last]] = [performers[last], performers[first]];
        }
        return performers;
    }

    /** Butterflies need dry weather without much wind, and flowers. */
    private canFlutter(): boolean {
        return this.weather.now.rain == 0 && !this.isTooWindy() && this.isInFlower();
    }

    private isTooWindy(): boolean {
        return Math.abs(this.weather.now.wind) > BUTTERFLY_WIND;
    }

    /**
     * How the birds sing. They only call in winter or while snow lies, and hardly at all while it snows or
     * rains hard. The season counts for the other backdrops too, but the weather is only in the forest.
     */
    get birdsong(): Birdsong {
        const weather = this.visible ? this.weather : undefined;
        if (weather && (weather.now.snow > 0 || weather.now.rain >= HUSHING_RAIN)) return 'hush';
        return weather?.snowCover > 0 || isWinter(this.time(), this.latitude) ? 'calls' : 'song';
    }

    /** Whether it snows or snow lies in the forest, and it is in view. */
    get isSnowy(): boolean {
        return this.visible && (this.weather.now.snow > 0 || this.weather.snowCover > 0);
    }

    /** No flowers in winter, while it snows, or while any snow lies. */
    private isInFlower(): boolean {
        return this.weather.now.snow == 0 && this.weather.snowCover == 0 && !isWinter(this.time(), this.latitude);
    }

    private scheduleVisits(): void {
        const schedule = (waitSecs: number[], canVisit: () => boolean, animal: Squirrel | Deer | Owl | Butterfly) => new Visits(
            () => WILDLIFE_PREVIEW ? PREVIEW_WAIT_SECS : MathUtils.random(waitSecs[0], waitSecs[1]),
            canVisit, WILDLIFE_PREVIEW ? PREVIEW_WAIT_SECS : ANIMAL_RETRY_SECS, onLeft => animal.visit(onLeft),
            () => MathUtils.random(ANIMAL_FIRST_WAIT_SECS[0], ANIMAL_FIRST_WAIT_SECS[1]));
        this.visits = [
            schedule(SQUIRREL_WAIT_SECS, () => this.light.moon == 0 && this.weather.now.rain == 0 && !this.owl.visible && !this.woodsmen.isInOldTree, this.squirrel),
            schedule(DEER_WAIT_SECS, () => true, this.deer),
            schedule(OWL_WAIT_SECS, () => this.light.moon > 0.9 && !this.squirrel.visible, this.owl),
            ...this.butterflies.map(butterfly => schedule(
                BUTTERFLY_WAIT_SECS, () => this.light.moon == 0 && this.weather.now.clouds == 0 && this.canFlutter(), butterfly))
        ];
        // the squirrel would run into them
        this.woodsmenVisits = new Visits(
            () => WOODSMAN_PREVIEW ? PREVIEW_WAIT_SECS : MathUtils.random(WOODSMAN_WAIT_SECS[0], WOODSMAN_WAIT_SECS[1]),
            () => !this.isPartyNear && this.canSeeWoodsmen() && !this.squirrel.visible,
            WOODSMAN_RETRY_SECS, (onLeft, called) => {
                this.woodsmen.isCalled = called;
                this.woodsmen.visit(onLeft);
            }, () => MathUtils.random(WOODSMAN_FIRST_WAIT_SECS[0], WOODSMAN_FIRST_WAIT_SECS[1]));
    }

    /** The visits of the animals that count for a lull. The butterflies are too small, and the woodsmen are no animals. */
    get animalVisits(): Visits[] {
        return this.visible ? this.visits.slice(0, 3) : [];
    }

    /** The sun lights the moon from the side, which gives its phase. updateLight() sets where from. */
    private createMoon(renderOrder: number): void {
        const material = new ShaderMaterial({
            uniforms: {
                face: { value: paintMoon() }, fade: this.fade, strength: { value: 0 }, lit: { value: 1 },
                sun: { value: new Vector2(0, 1) } // to the right, and towards the viewer
            },
            vertexShader: `
                varying vec2 vPlace;
                void main() {
                    vPlace = position.xy;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform sampler2D face;
                uniform float fade, strength, lit;
                uniform vec2 sun;
                varying vec2 vPlace;
                void main() {
                    float away = length(vPlace);
                    // the shine is on the lit side only, unless the moon is nearly full
                    float beyond = max(0.0, away - 0.95) / (MOON_SHINE - 0.95);
                    float glow = beyond < 0.35 ? mix(0.6, 0.25, beyond / 0.35) : mix(0.25, 0.0, min(1.0, (beyond - 0.35) / 0.65));
                    float side = 0.5 + 0.5 * vPlace.x / max(away, 0.01) * sign(sun.x);
                    glow *= mix(side * side, 1.0, smoothstep(0.3, 1.0, lit)) * smoothstep(0.0, 0.7, lit);
                    vec4 color = vec4(0.5, 0.7, 0.86, 1.0) * glow;

                    float edge = fwidth(away);
                    float inside = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, away);
                    if (inside > 0.0) {
                        vec4 full = texture2D(face, vPlace * 0.5 + 0.5);
                        // not down to 0 at the edge, or a full moon would get a dark rim
                        float height = max(0.2 * lit, sqrt(max(0.0, 1.0 - away * away)));
                        float day = smoothstep(0.0, 0.2, dot(vec2(vPlace.x, height), sun));
                        // the earth lights the dark side a little. A new moon can't be seen at all
                        vec4 dark = vec4(full.rgb * vec3(0.1, 0.18, 0.36), 1.0) * smoothstep(0.0, 0.2, lit);
                        color = mix(color, mix(dark, vec4(full.rgb, 1.0), day), inside);
                    }
                    gl_FragColor = color * strength * fade;
                }`,
            defines: { MOON_SHINE },
            depthTest: false,
            depthWrite: false,
            ...BLEND_OVER
        });
        this.moon = new Mesh(new PlaneGeometry(2 * MOON_SHINE, 2 * MOON_SHINE), material);
        this.moon.scale.setScalar(MOON_RADIUS);
        this.moon.renderOrder = renderOrder;
        this.moon.frustumCulled = false;
        this.scenery.add(this.moon);
    }

    /** The sky fills the view, however the clock is moved or zoomed. */
    private createSky(renderOrder: number): void {
        this.sky = new ShaderMaterial({
            uniforms: {
                fade: this.fade, time: this.steadyTime, stars: { value: 0 },
                glow: { value: 0 }, bolt: { value: 0 }, strike: { value: new Vector2() }, aspect: { value: 1 }, lightning: { value: LIGHTNING },
                skyTop: { value: new Color() }, skyMiddle: { value: new Color() }, skyLow: { value: new Color() }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = vec4(position.xy, 0.0, 1.0);
                }`,
            fragmentShader: `
                uniform vec3 skyTop, skyMiddle, skyLow, lightning;
                uniform float fade, time, stars, glow, bolt, aspect;
                uniform vec2 strike;             // where, and a random number
                varying vec2 vUv;
                float random(vec2 cell) {
                    return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
                }
                // how far a bolt is off its straight way down, at a height
                float jag(float y, float seed) {
                    float off = 0.0;
                    float reach = 0.05;
                    float steps = 7.0;
                    for (int i = 0; i < 4; i++) {
                        float at = y * steps;
                        off += reach * (mix(random(vec2(floor(at), seed)), random(vec2(floor(at) + 1.0, seed)), fract(at)) - 0.5);
                        reach *= 0.55;
                        steps *= 2.1;
                    }
                    return off;
                }
                float boltAt(vec2 from, float seed, float width) {
                    float away = abs(from.x - jag(from.y, seed));
                    return smoothstep(width, width * 0.3, away) + 0.3 * smoothstep(width * 9.0, 0.0, away);
                }
                void main() {
                    vec3 color = vUv.y > 0.6 ?
                        mix(skyMiddle, skyTop, (vUv.y - 0.6) / 0.4) :
                        mix(skyLow, skyMiddle, smoothstep(0.25, 0.6, vUv.y));
                    // a grid with a star in some of its cells
                    vec2 grid = gl_FragCoord.xy / 26.0;
                    vec2 cell = floor(grid);
                    vec2 star = 0.2 + 0.6 * vec2(random(cell + 3.1), random(cell + 7.7));
                    float size = 0.03 + 0.05 * random(cell + 1.3);
                    float shine = step(0.6, random(cell)) * (1.0 - smoothstep(size * 0.4, size, distance(fract(grid), star)));
                    shine *= 0.65 + 0.35 * sin(time * (0.5 + 2.0 * random(cell + 5.9)) + 6.3 * random(cell + 9.2));
                    color += vec3(0.85, 0.9, 1.0) * shine * stars * smoothstep(0.35, 0.8, vUv.y);
                    if (glow > 0.0) {
                        // clouds light up around it, most of all low in the sky
                        vec2 from = vec2((vUv.x - strike.x) * aspect, vUv.y);
                        float near = exp(-3.0 * dot(vec2(from.x, from.y - 0.62), vec2(from.x, from.y - 0.62)));
                        color = mix(color, lightning, glow * (0.12 + 0.6 * near));
                        // a bolt, and a branch that leaves it on its way down
                        float shape = boltAt(from, strike.y, 0.0028) * smoothstep(0.3, 0.4, from.y);
                        float fork = 0.72 - 0.12 * random(vec2(strike.y, 2.0));
                        float side = random(vec2(strike.y, 4.0)) < 0.5 ? -0.6 : 0.6;
                        vec2 forked = vec2(from.x - jag(fork, strike.y) + jag(fork, strike.y + 9.0) - (fork - from.y) * side, from.y);
                        shape = max(shape, 0.7 * boltAt(forked, strike.y + 9.0, 0.0018) * step(from.y, fork) * smoothstep(fork - 0.25, fork - 0.1, from.y));
                        color = mix(color, vec3(1.0, 0.98, 0.95), min(1.0, shape * bolt * 1.3));
                    }
                    // a little noise hides bands in the gradient
                    color += (random(gl_FragCoord.xy) - 0.5) / 100.0;
                    gl_FragColor = vec4(color, 1.0) * fade;
                }`,
            depthTest: false,
            depthWrite: false,
            ...BLEND_OVER
        });
        const mesh = new Mesh(new PlaneGeometry(2, 2), this.sky);
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = false;
        this.scenery.add(mesh);
    }

    /** Fireflies come out one after the other, once the town is known to have the season and the weather for them. */
    private updateFireflies(seconds: number): void {
        const isOut = this.light.fireflies > FIREFLY_DUSK && (this.preview.fireflies ||
            this.fireflyWeather && this.latitude !== undefined && isFireflySeason(this.time(), this.latitude));
        const change = isOut ? seconds / (this.preview.fireflies ? FIREFLY_PREVIEW_SECS : FIREFLY_WAIT_SECS) : -seconds / FIREFLY_LEAVE_SECS;
        this.firefliesOut = ThreeMath.clamp(this.firefliesOut + change, 0, FIREFLIES);
        const { uniforms } = this.fireflies;
        uniforms.arrived.value = this.firefliesOut;
        uniforms.glow.value = this.light.fireflies * this.weather.calm;
        uniforms.width.value = Math.min(FIREFLY_REACH, this.viewWidth() * 0.92);
    }

    /** Fireflies drift low over the grass, and leave the clock face alone. */
    private createFireflies(): void {
        const places = new Float32Array(FIREFLIES * 3); // sideways from -1 to 1, up from 0 to 1, and depth
        const seeds = new Float32Array(FIREFLIES * 2);  // a random number, and its turn to come out
        const start = Math.random();
        for (let i = 0; i < FIREFLIES; i++) {
            // steps of the golden ratio keep the few there are apart
            const aside = (start + i * 0.618) % 1 * 2 - 1;
            places.set([aside, Math.random(), MathUtils.random(-2, 4)], i * 3);
            seeds.set([Math.random(), i], i * 2);
        }
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(places, 3));
        geometry.setAttribute('seeds', new BufferAttribute(seeds, 2));
        this.fireflies = new ShaderMaterial({
            uniforms: { fade: this.fade, time: this.steadyTime, glow: { value: 0 }, arrived: { value: 0 }, width: { value: 0 }, pixels: { value: 0 } },
            vertexShader: `
                attribute vec2 seeds;
                uniform float time, fade, glow, arrived, width, pixels;
                varying float shine;
                void main() {
                    float seed = seeds.x;
                    float turn = seed * 6.283;
                    float aside = position.x * width;
                    // lower in front of the clock
                    float top = abs(aside) < 17.0 ? -14.0 : -1.0;
                    vec3 at = vec3(aside, mix(-21.0, top, position.y), position.z) + vec3(
                        1.6 * sin(time * (0.16 + 0.2 * seed) + turn) + 0.5 * sin(time * 0.71 + turn * 3.0),
                        0.8 * sin(time * (0.23 + 0.15 * seed) + turn * 2.0) + 0.3 * sin(time * 0.93 + turn * 5.0),
                        0.0);
                    // each lights up and goes dark in its own rhythm
                    shine = fade * glow * smoothstep(seeds.y, seeds.y + 0.15, arrived) * smoothstep(-0.25, 0.7, sin(time * (0.7 + 0.7 * seed) + turn * 7.0));
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
                    gl_PointSize = ${FIREFLY_SIZE.toFixed(2)} * (0.85 + 0.3 * fract(seed * 7.0)) * pixels / gl_Position.w;
                }`,
            fragmentShader: `
                varying float shine;
                void main() {
                    float reach = 2.0 * distance(gl_PointCoord, vec2(0.5));
                    float halo = pow(max(0.0, 1.0 - reach), 2.2) * 0.75;
                    float heart = 1.0 - smoothstep(0.08, 0.2, reach);
                    gl_FragColor = vec4(mix(vec3(0.78, 0.91, 0.3), vec3(1.0, 1.0, 0.85), heart), (halo + heart) * shine);
                }`,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: AdditiveBlending
        });
        const points = new Points(geometry, this.fireflies);
        points.renderOrder = IN_FRONT + 1;
        points.frustumCulled = false;
        // a point is sized in pixels, so it needs the height of the picture to match the rest
        points.onBeforeRender = renderer => {
            this.fireflies.uniforms.pixels.value =
                renderer.domElement.height / 2 * this.camera.projectionMatrix.elements[5];
        };
        this.scenery.add(points);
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
                light: { value: new Color(0xffffff) },
                shift: { value: 0 },
                sway: { value: 0 },
                blow: this.blow,
                bend: { value: 0 },           // how far its top leans in a storm
                roots: { value: new Vector2(0, 1) }, // where that starts, and the height from there to the top
                branchDip: this.branchDip,
                onBranch: { value: 0 },       // 1 moves along with the branch
                frost: { value: 0 },
                clearing: { value: 1 },       // radius of the ring
                cleared: { value: 0 },        // how much the picture fades behind the clock
                hiddenBelow: { value: new Vector2(-1e4, 0) }, // a line in the scene: its height at x = 0, and its slope
                size: { value: new Vector2(area.right - area.left, area.top - area.bottom) }
            },
            vertexShader: `
                varying vec2 vUv, vPlace, vInScene;
                void main() {
                    vUv = uv;
                    vPlace = position.xy;
                    vInScene = (modelMatrix * vec4(position, 1.0)).xy;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform sampler2D picture;
                uniform float fade, time, strength, shift, sway, frost, clearing, cleared, blow, bend, branchDip, onBranch;
                uniform vec2 size, roots, hiddenBelow;
                uniform vec3 light;
                varying vec2 vUv, vPlace, vInScene;
                ${BRANCH_SHAPE}
                void main() {
                    if (vInScene.y < hiddenBelow.x + hiddenBelow.y * vInScene.x) discard;
                    vec2 uv = vUv + vec2(shift, 0.0);
                    if (bend > 0.0) {
                        float up = clamp((vPlace.y - roots.x) / roots.y, 0.0, 1.0);
                        float wave = 0.75 + 0.35 * sin(time * 0.8 + vPlace.x * 0.3);
                        uv.x -= bend * blow * wave * up * sqrt(up) / size.x;
                    }
                    if (onBranch > 0.0) uv.y -= branchDip * branchShape(vPlace.x) / size.y;
                    if (sway > 0.0) {
                        vec2 at = vUv * size;
                        uv += sway / size * vec2(
                            sin(time * 1.1 + at.x * 0.35 + at.y * 0.5) + 0.5 * sin(time * 2.3 + at.x * 1.1 - at.y * 0.8),
                            0.6 * sin(time * 1.4 + at.x * 0.6));
                    }
                    vec4 color = texture2D(picture, uv);
                    color.rgb = mix(color.rgb, vec3(0.95, 0.97, 1.0) * color.a, frost);
                    if (cleared > 0.0) {
                        // the clearing reaches down to the ground, so that no trunks are cut off under the clock
                        float away = length(vec2(vPlace.x, vPlace.y * (vPlace.y < 0.0 ? 0.55 : 1.0))) / clearing;
                        float open = 1.0 - smoothstep(1.0, CLEARING_EDGE, away);
                        color *= 1.0 - cleared * open;
                    }
                    gl_FragColor = color * vec4(light, 1.0) * strength * fade;
                }`,
            defines: { CLEARING_EDGE },
            depthTest: false,
            depthWrite: false,
            transparent: inFront,
            ...BLEND_OVER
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
                return { sprite, green: leafColor(sprite.material.color), seed: Math.random(), share: MathUtils.random(0.12, 0.95), aside: MathUtils.random(-0.3, 0.3), size: MathUtils.random(0.45, 0.8) };
            });
            this.ropes.push({ side, strands, leafs });
        }
        this.colorRopeLeafs();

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

    private colorRopeLeafs(): void {
        for (const { leafs } of this.ropes) {
            for (const { sprite, green, seed, share } of leafs) sprite.material.color.copy(leafTint(seasonColor(green, this.month, seed, share)));
        }
    }

    /** Stretch the ropes from the branch to the ring. */
    private updateRopes(): void {
        const position = this.ropeLines.geometry.getAttribute('position') as BufferAttribute;
        const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
        const toCamera = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 2);
        const point = new Vector3();
        this.ropes.forEach(({ side, strands, leafs }, ropeIndex) => {
            const from = this.scenery.localToWorld(new Vector3(
                side * ROPE_X, ROPE_Y - 0.8 + this.branchDip.value * branchShape(side * ROPE_X), 0));
            const to = new Vector3(
                side * Math.sin(ROPE_ANGLE) * this.ringRadius, Math.cos(ROPE_ANGLE) * this.ringRadius, 0);
            const bow = (share: number) => ROPE_BOW * this.blow.value * Math.sin(Math.PI * share);
            strands.forEach(({ radius, turns, start }, strandIndex) => {
                // all strands of one segment are next to each other, so a part of them is a short rope
                const place = (segment: number, end: number) => {
                    const share = (segment + end) / ROPE_SEGMENTS;
                    const angle = start + turns * share;
                    point.lerpVectors(from, to, share)
                        .addScaledVector(right, radius * Math.sin(angle) + bow(share))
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
                    .addScaledVector(right, aside + bow(share)).addScaledVector(toCamera, 0.4);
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
