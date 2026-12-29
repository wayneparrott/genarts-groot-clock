import {
    ThreeComponent, Object3D, Vector3,
    Line, LineDashedMaterial, PerspectiveCamera,
    TextureLoader, SpriteMaterial, Sprite, Color, REVISION, MOUSE, TOUCH, MathUtils as ThreeMath
} from "./three-component";
import { MathUtils, ThreeUtils, prefersCalm } from "./util";
import { LeafFall, GROUND_HALF_DEPTH } from "./leaf-fall";
import { Aardvark } from "./aardvark";
import { Bird } from "./bird";
import { BEHIND_WOODS, Forest, START_DISTANCE } from "./forest";
import { AnimalLight } from "./animal-light";
import { Moonlight } from "./moonlight";
import { LullBreaker, Parade, Visits } from "./visits";
import { ClockSound } from "./clock-sound";
import { leafMonth } from "./leaf-seasons";
import { Theme, ThemePainter } from "./themes";
import { ClockFlowers } from "./clock-flowers";
import { DialName } from "./dial-name";
import { AuthorMark } from "./author-mark";
import { DIGITS } from "./digits";
import { WeatherPlan } from "./forest-weather";
import { Preview, previewFromAddress } from "./preview";
import { TemperatureUnit } from "./thermometer";
import { NewYear, PARTY_UNTIL, isNewYearNear } from "./new-year";
import { OPENING_GROW_SPEED, Opening } from "./opening";
import { gsap } from "gsap";



const FACE_RADIUS = 10;
const HOUR_HAND_LEN = FACE_RADIUS * 0.55;
const MINUTE_HAND_LEN = FACE_RADIUS * 0.9;
const SECOND_HAND_LEN = MINUTE_HAND_LEN;
const CENTER_PT_LEN = 0.25;

const CIRCLE_LINES = 50;
const HOUR_HAND_LINES = 20;
const MIN_HAND_LINES = 15;
const SEC_HAND_LINES = 2;
const CENTER_PT_LINES = 12;
const LINE_WIDTH = 1;
const RING_START_SECS = [3, 15];          // when the vines of the ring, and of the ground, start to grow
const RING_MIDDLE = FACE_RADIUS + 0.375;  // the vines wobble around this radius
const BALANCE_DISTANCE = 17;              // zoomed in this close, both sides of the ring are equally thick
const INSET = 1.5;

const INCLUDE_LEAFS = true;
const LEAFS = 1250;
const LEAF_MAX_RADIUS = FACE_RADIUS + 1.1;
const HOUR_HAND_LEAFS = 5;
const MINUTE_HAND_LEAFS = 10;
const SECOND_HAND_LEAFS = 10;

// the hours that get a number
const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const NUMBER_RADIUS = FACE_RADIUS * 0.74; // from the clock center to the middle of a number
const NUMBER_HEIGHT = 1.9;
const NUMBER_LINES = 10;                  // vines in each stroke of a digit
const NUMBER_LEAFS = 2;                   // leafs at the tip of each stroke
const NUMBER_INSET = INSET + 0.7;         // a little behind the hands
const NUMBER_START_SECS = 7;
const NUMBER_GROW_SECS = [4, 13];          // all numbers start together, each grows at its own random rate

const NAME_START_SECS = 11;               // the maker's name on the dial
const NAME_GROW_SECS = 13;
const NAME_LEAFS = 3;                     // at the end of its tail

const MARK_START_SECS = 22;               // the author's mark in the corner, once the name is nearly done
const MARK_GROW_SECS = 4;
const MARK_LEAFS = 2;

const GROUND_Y = -20;                     // leaves a gap for leafs to fall, even above a full pile
const GROUND_LINES = 28;
const GROUND_LINE_LEN = 300;              // to each side, enough to cross a wide view zoomed all the way out
const OPENING_GROW_FROM = 2.8;            // just before the first vines, for the first visit
const LEAF_FALL_START_SECS = 26;          // once the clock has grown
const FLOWERS_START_SECS = 18;            // most of the leafs of the ring are out

// Add ?leaf-pace=60 to the page address to see an hour of falling leafs in a minute.
const LEAF_PACE = Math.min(200, Math.max(1, Number(new URLSearchParams(location.search).get('leaf-pace')) || 1));

const VISIT_WAIT_SECS = [60, 120];        // from one visit of the aardvark to the next
const VISIT_FIRST_WAIT_SECS = [1, 15];    // from when the clock starts to grow
const VISIT_BACK_SECS = [10, 18];         // when someone is making friends with it
const VISIT_RETRY_SECS = 5;               // when it is windy

// in pixels of the page
const MOUSE_MARGIN = 6;                   // how far beside the aardvark a click still touches it
const FINGER_MARGIN = 22;
const MOUSE_SLOP = 6;                     // a click that moves farther than this is a drag
const FINGER_SLOP = 14;

const BIRD_WAIT_SECS = [30, 150];         // from one visit of the bird to the next
const BIRD_PERCH_SECS = [20, 180];        // how long it stays
const BIRD_FIRST_WAIT_SECS = [1, 20];
const BIRD_RETRY_SECS = 3;                // when it is windy, or the ring has not grown yet
const PERCH_READY_SECS = 9;               // enough of the ring has grown for the bird to land on
const BIRD_PERCH_RADIUS = FACE_RADIUS + 0.75;

// Add ?aardvark or ?bird to the page address to grow the clock and pile quickly and see that
// creature visit again and again.
const AARDVARK_PREVIEW = new URLSearchParams(location.search).has('aardvark');
const BIRD_PREVIEW = new URLSearchParams(location.search).has('bird');
const PREVIEW_GROW_SPEED = 6;
const PREVIEW_PILE_SECS = 30 * 60;        // start with the leafs of this much time
const PREVIEW_WAIT_SECS = 6;              // between visits
const PREVIEW_PERCH_SECS = [20, 35];

const SEASON_DELAY_SECS = 0.25;           // painting all the leafs takes a moment, so a preview waits for the slider to rest

const LIGHT_BACKDROPS = ['parchment', 'woods', 'cyan', 'wheel']; // fireworks would not show on these as light
const GREETING_COVERS = [7, 6, 5];        // the hours behind the greeting for the new year
const GREETING_FADE = 0.93;               // how far these fade
const FORK_REACH = 33.5;                  // how far the view has to reach to show the brothers in the old tree
const PARTY_VIEW_SECS = 70;               // how long a narrow view stays that far away

// Add ?new-year to see the countdown to the new year once the clock has grown, whatever the date.
const NEW_YEAR_PREVIEW = new URLSearchParams(location.search).has('new-year');
const PREVIEW_MIDNIGHT = new Date(Date.now() + 60 * 1000);

const RAD_PER_DEG = Math.PI / 180.0;
const DEG_PER_SEC = 6.0;
const DEG_PER_MIN = 6.0;
const DEG_PER_HOUR = 30.0;
const CIRCUMFERENCE = 2 * FACE_RADIUS * Math.PI * 1.5; //scaled by 150%

const TWO_PI = 2 * Math.PI;

const randomIn = ([min, max]: number[]) => MathUtils.random(min, max);

const DIGIT_GAP = 0.24;

const LEAF_IMG_BASE64 = 'data:image/png;base64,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';



/** Part of a digit's stroke, which grows from the first point of its path. */
type Arm = {
    path: Vector3[],
    start: number,      // length of vine between the root of the digit and this arm
    length: number
};

export class GrootClock extends ThreeComponent {

    /** Called once the clock has grown. */
    onGrown?: () => void;

    private prevTime: Date;
    private tic = false;

    private face = new Object3D();
    private hourHand = new Object3D();
    private minuteHand = new Object3D();
    private secondHand = new Object3D();
    private ground = new Object3D();

    private viewpoint: PerspectiveCamera;     // what the controls move, see placeCamera()
    private timeline = gsap.timeline();
    private painter = new ThemePainter();
    private dialName: DialName;
    private authorMark: AuthorMark;
    private theme?: Theme;
    private latitude?: number;
    private month?: number;               // see leafMonth()
    private seasonTimer?: number;         // while someone may still move the slider of the season
    private leafFall: LeafFall;
    private flowers: ClockFlowers;
    private aardvark: Aardvark;
    private bird: Bird;
    private forest: Forest;
    private sound?: ClockSound;
    private newYear?: NewYear;            // only around midnight on New Year's Eve
    private holidays = NEW_YEAR_PREVIEW;
    private opening?: Opening;            // only on the first visit
    private isOpeningDue = false;
    private centerPt = new Object3D();
    private backdrop = '';
    private covered = 0;                  // how far the greeting has the dial behind it fade
    private numbers = new Map<number, Object3D>();
    private moonlight = new Moonlight();
    private animalLight = new AnimalLight();
    private visits = new Array<Visits>();
    private aardvarkVisits?: Visits;
    private birdVisits?: Visits;
    private parade = new Parade(() => this.endParade());
    private lullBreaker = new LullBreaker();
    private prevFrameTime = 0;
    private mouse?: { x: number, y: number, margin: number }; // while there is one over the clock

    private loader = new TextureLoader();
    private leafMaterial = new SpriteMaterial(
        {
            color: 0xffffff,
            transparent: true,
            //depthWrite: false
        }); 


    constructor() {
        super();

        this.prevTime = new Date();
        this.prevTime.setSeconds(0);
        this.prevTime.setMinutes(0);
        this.prevTime.setHours(0);

        this.leafMaterial.map = this.loader.load(LEAF_IMG_BASE64);

        const canvas = document.getElementById("scene");
        this.initThree(canvas);
        try {
            this.addSound();
        } catch (error) {
            console.error('The clock runs without sound', error);
        }

        console.log(REVISION);
    }

    /** Bind the panel, let the sound follow the leafs and creatures, and a few leafs fall with the chime. */
    private addSound(): void {
        const sound = new ClockSound(() => this.leafFall?.startFlurry(), () => this.forest?.birdsong ?? 'song');
        this.sound = sound;
        if (!this.leafFall) return;
        this.leafFall.onGust = () => sound.gust();
        this.leafFall.onKick = count => sound.crunch(count);
        this.bird.onSing = () => sound.sing();
        this.bird.onFlutter = () => sound.flutter();
        this.aardvark.onClick = (count, seconds) => sound.click(count, seconds);
        this.aardvark.onVoice = (voice, seconds) => sound.playAardvark(voice, seconds);
        this.forest.onChatter = () => sound.chatter();
        this.forest.onHoot = () => sound.hoot();
        this.forest.onWoodsman = woodsman => sound.playWoodsman(woodsman);
        this.forest.onWoodsmenHush = () => sound.hushWoodsmen();
        this.forest.onRain = rain => sound.setRain(rain);
        this.forest.onWind = wind => sound.setWind(wind);
        this.forest.onThunder = seconds => sound.thunder(seconds);
        document.getElementById('call-animals').addEventListener('click', () => {
            sound.closePanel(); // it may cover the animals
            this.callAnimals();
        });
    }

    protected populateScene(): void {

        this.camera.position.setZ(START_DISTANCE);

        const material = new LineDashedMaterial({
            vertexColors: true,
            dashSize: 0,
            gapSize: 1e10,
            //side: FrontSide   //DoubleSide
        })

        // draw clock face
        let balance = 0;
        for (let i = 0; i < CIRCLE_LINES; i++) {
            const circle = ThreeUtils.createCircleLine2D(
                new Vector3(),
                MathUtils.random(FACE_RADIUS, FACE_RADIUS + 0.75),
                {
                    width: LINE_WIDTH,
                    color: [MathUtils.randomColor(), MathUtils.randomColor()],
                    perturbance: MathUtils.random(0, 1.5),
                    segmentCount: 25,
                    startAngle: MathUtils.random(0, TWO_PI),
                    material: material.clone()
                }
            );
            //circle.position.z = random(0, 5);
            circle.rotateX(MathUtils.random(-0.2,0.2));
            circle.rotateY(MathUtils.random(-0.2,0.2));
            balance = this.balanceRing(circle, balance);
            this.face.add(circle);
            this.painter.addVine(circle, 'ring', FACE_RADIUS);
            this.timeline.to(circle.material, { duration: MathUtils.random(2, 6), dashSize: CIRCUMFERENCE }, MathUtils.random(RING_START_SECS[0], RING_START_SECS[1]));
        }
        this.scene.add(this.face);

        // draw hour hand
        for (let i = 0; i < HOUR_HAND_LINES; i++) {
            const line = ThreeUtils.createLine2D(
                new Vector3(),
                MathUtils.random(HOUR_HAND_LEN - 1, HOUR_HAND_LEN),
                Math.PI / 2,
                {
                    width: LINE_WIDTH,
                    color: [MathUtils.randomColor(), MathUtils.randomColor()],
                    perturbance: MathUtils.random(0, 0.7),
                    segmentCount: 10,
                    material: material.clone()
                }
            );
            this.hourHand.add(line);
            this.painter.addVine(line, 'hands', HOUR_HAND_LEN);
            this.timeline.to(line.material, { duration: 6, dashSize: HOUR_HAND_LEN }, MathUtils.random(3, 15));
        }
        this.hourHand.position.z = -INSET;
        this.scene.add(this.hourHand);

        // draw minute hand
        for (let i = 0; i < MIN_HAND_LINES; i++) {
            const line = ThreeUtils.createLine2D(
                new Vector3(),
                MathUtils.random(MINUTE_HAND_LEN - 1, MINUTE_HAND_LEN),
                Math.PI / 2,
                {
                    width: LINE_WIDTH,
                    color: [MathUtils.randomColor(), MathUtils.randomColor()],
                    perturbance: MathUtils.random(0, 0.5),
                    segmentCount: 10,
                    material: material.clone()
                });
            this.minuteHand.add(line);
            this.painter.addVine(line, 'hands', MINUTE_HAND_LEN);
            this.timeline.to(line.material, { duration: 6, dashSize: MINUTE_HAND_LEN }, MathUtils.random(3, 15));
        }
        this.minuteHand.position.z = -INSET;
        this.scene.add(this.minuteHand);


        // draw secondHand
        for (let i = 0; i < SEC_HAND_LINES; i++) {
            const line = ThreeUtils.createLine2D(
                new Vector3(0, 0, 0),
                SECOND_HAND_LEN,
                Math.PI / 2,
                {
                    width: LINE_WIDTH,
                    color: [MathUtils.randomColor(), MathUtils.randomColor()],
                    perturbance: MathUtils.random(0, 0.45),
                    segmentCount: 10,
                    material: material.clone()
                });
            this.secondHand.add(line);
            this.painter.addVine(line, 'secondHand', SECOND_HAND_LEN);
            this.timeline.to(line.material, { duration: 6, dashSize: SECOND_HAND_LEN }, MathUtils.random(3, 15));
        }
        this.secondHand.position.z = -INSET;
        this.scene.add(this.secondHand);

        // add center pt
        const { centerPt } = this;
        for (let i = 0; i < CENTER_PT_LINES; i++) {
            const circle = ThreeUtils.createCircleLine2D(
                new Vector3(),
                CENTER_PT_LEN,
                {
                    width: LINE_WIDTH,
                    color: [new Color('yellow'), new Color('darkgreen')],
                    perturbance: MathUtils.random(0, 1.0),
                    segmentCount: 25
                });
            centerPt.add(circle);
            this.painter.addVine(circle, 'hands', CENTER_PT_LEN);
        }
        centerPt.position.z = -INSET;
        this.scene.add(centerPt);
        this.timeline.call(() => this.onGrown?.(), null, LEAF_FALL_START_SECS);


        if (INCLUDE_LEAFS) {
            this.leafFall = new LeafFall(this.leafMaterial.map, GROUND_Y, LEAF_MAX_RADIUS, this.camera, this.animalLight.tint, LEAF_PACE);
            this.scene.add(this.leafFall.mesh);
            this.timeline.call(() => this.leafFall.start(), null, LEAF_FALL_START_SECS);
            this.flowers = new ClockFlowers(this.minuteHand, this.hourHand, this.leafFall);
            this.scene.add(this.flowers);
            this.createGround(material);
            this.scene.add(this.ground);
            this.forest = new Forest(this.leafMaterial.map, FACE_RADIUS + 0.4, this.camera, this.moonlight, this.animalLight,
                leaf => this.leafFall.addWavingLeaf(leaf));
            this.scene.add(this.forest);
            this.aardvark = new Aardvark(this.leafMaterial.map, GROUND_Y, this.leafFall, this.camera);
            this.aardvark.trust.preview = previewFromAddress().bond;
            this.animalLight.shineOn(this.aardvark, true);
            this.scene.add(this.aardvark);
            this.bird = new Bird(BIRD_PERCH_RADIUS, this.leafFall, this.camera,
                () => this.secondHand.localToWorld(new Vector3(0, SECOND_HAND_LEN, 0)),
                () => randomIn(BIRD_PREVIEW ? PREVIEW_PERCH_SECS : BIRD_PERCH_SECS),
                () => this.forest.birdsong);
            this.animalLight.shineOn(this.bird, false);
            this.scene.add(this.bird);
            this.scheduleVisits();
            if (AARDVARK_PREVIEW || BIRD_PREVIEW) {
                this.timeline.timeScale(PREVIEW_GROW_SPEED);
                this.timeline.call(() => this.leafFall.update(PREVIEW_PILE_SECS), null, LEAF_FALL_START_SECS + 0.1);
            }

            // create leafs
            for (let i = 0; i < LEAFS; i++) {
                const angle = MathUtils.random(0, TWO_PI);
                const radius = MathUtils.random(FACE_RADIUS - 0.5, LEAF_MAX_RADIUS);
                const rotation =
                    (radius < FACE_RADIUS ? angle + Math.PI : angle) +
                    MathUtils.random(-Math.PI / 3, Math.PI / 3);
                const leaf = this.createLeaf(
                    radius * Math.cos(angle),
                    radius * Math.sin(angle),
                    //randomColor());
                    new Color(1.0, 0.6 + MathUtils.random(0, 0.4), 0));
                const scale = MathUtils.random(0.5, 1.0);
                leaf.scale.set(scale, scale, 1);
                leaf.material.rotation = rotation;
                leaf.position.z = MathUtils.random(-2.5,2.5);
                leaf.material.opacity = 0;

                const opacity = MathUtils.random(0.1, 0.9);
                this.face.add(leaf);
                const seed = this.painter.addLeaf(leaf, 'leafs', FACE_RADIUS);
                this.leafFall.addVineLeaf(leaf, opacity, seed);
                this.timeline.to(
                    leaf.material,
                    { duration: MathUtils.random(2, 6), opacity },
                    MathUtils.random(6.5, 20));
            }

            //second hand leafs
            for (let i = 0; i < SECOND_HAND_LEAFS; i++) {
                const x = MathUtils.random(-0.15, 0.15);
                const leaf = this.createLeaf(
                    x, MathUtils.random(2, SECOND_HAND_LEN - 1),
                    new Color(0.5, 0.6 + MathUtils.random(0, 0.4), 0.5));
                const scale = MathUtils.random(0.5, 0.75);
                leaf.scale.set(scale, scale, 1);
                leaf.material.rotation =
                    Math.PI + (x < 0 ? MathUtils.random(0, 0.5) : MathUtils.random(-0.5, 0));
                //leaf.position.z = -INSET;
                leaf.material.opacity = 0;

                this.secondHand.add(leaf);
                this.painter.addLeaf(leaf, 'handLeafs', SECOND_HAND_LEN);
                this.leafFall.addWavingLeaf(leaf);
                this.timeline.to(
                    leaf.material,
                    { duration: MathUtils.random(2, 5), opacity: MathUtils.random(0.2, 0.9) },
                    MathUtils.random(12, 20));
            }

            //minute hand leafs
            for (let i = 0; i < MINUTE_HAND_LEAFS; i++) {
                const leaf = this.createLeaf(
                    MathUtils.random(-0.25, 0.25), MathUtils.random(2, MINUTE_HAND_LEN),
                    new Color(0.5, 0.6 + MathUtils.random(0, 0.4), 0.5));
                const scale = MathUtils.random(0.5, 0.75);
                leaf.scale.set(scale, scale, 1);
                leaf.material.rotation = MathUtils.random(0, TWO_PI);
                //leaf.position.z = -INSET; //random(0, 5);
                leaf.material.opacity = 0;

                this.minuteHand.add(leaf);
                this.painter.addLeaf(leaf, 'handLeafs', MINUTE_HAND_LEN);
                this.leafFall.addWavingLeaf(leaf);
                this.timeline.to(
                    leaf.material,
                    { duration: MathUtils.random(2, 5), opacity: MathUtils.random(0.2, 0.9) },
                    MathUtils.random(12, 20));
            }

            //hour hour leafs
            for (let i = 0; i < HOUR_HAND_LEAFS; i++) {
                const leaf = this.createLeaf(
                    MathUtils.random(-0.25, 0.25), MathUtils.random(2, HOUR_HAND_LEN),
                    new Color(0, 0.75, MathUtils.random(0.5, 1)));
                const scale = MathUtils.random(0.5, 0.75);
                leaf.scale.set(scale, scale, 1);
                leaf.material.rotation = MathUtils.random(0, TWO_PI);
                //leaf.position.z = -INSET; //random(0, 5);
                leaf.material.opacity = 0;

                this.hourHand.add(leaf);
                this.painter.addLeaf(leaf, 'handLeafs', HOUR_HAND_LEN);
                this.leafFall.addWavingLeaf(leaf);
                this.timeline.to(
                    leaf.material,
                    { duration: MathUtils.random(2, 5), opacity: MathUtils.random(0.2, 0.9) },
                    MathUtils.random(12, 20));
            }
        }

        // draw numbers, they all sprout from the ring at once and grow at different rates
        for (const hour of NUMBERS) {
            const num = this.createNumber(hour, material, NUMBER_START_SECS,
                MathUtils.random(NUMBER_GROW_SECS[0], NUMBER_GROW_SECS[1]));
            this.scene.add(num);
            this.numbers.set(hour, num);
        }

        this.addDialName();
        this.addAuthorMark();
        for (const part of [this.hourHand, this.minuteHand, this.secondHand, this.dialName, this.authorMark]) this.moonlight.shineOn(part, 1);
        this.moonlight.shade(this.authorMark.shadow);
        this.moonlight.shineOn(this.face, 0.45);
    }

    /** Write the maker's name on the dial, behind the hands. */
    private addDialName(): void {
        this.dialName = new DialName(this.timeline, NAME_START_SECS, NAME_GROW_SECS);
        this.dialName.position.z = -NUMBER_INSET;
        this.scene.add(this.dialName);

        if (!INCLUDE_LEAFS) return;
        const { tip } = this.dialName;
        for (let i = 0; i < NAME_LEAFS; i++) {
            const leaf = this.createLeaf(
                tip.x + MathUtils.random(-0.08, 0.08),
                tip.y + MathUtils.random(-0.05, 0.05),
                new Color(1.0, 0.6 + MathUtils.random(0, 0.4), 0));
            const scale = MathUtils.random(0.2, 0.3);
            leaf.scale.set(scale, scale, 1);
            leaf.material.rotation = MathUtils.random(0, TWO_PI);
            leaf.material.opacity = 0;

            this.dialName.add(leaf);
            this.painter.addLeaf(leaf, 'leafs', FACE_RADIUS);
            this.leafFall.addWavingLeaf(leaf);
            this.timeline.to(
                leaf.material,
                { duration: 2, opacity: MathUtils.random(0.5, 0.9) },
                NAME_START_SECS + NAME_GROW_SECS * MathUtils.random(0.8, 0.95));
        }
    }

    /** Sign the picture in its bottom left corner. The mark stays there when the clock is moved or zoomed. */
    private addAuthorMark(): void {
        this.authorMark = new AuthorMark(this.timeline, MARK_START_SECS, MARK_GROW_SECS);
        this.camera.add(this.authorMark);
        this.timeline.call(() => document.getElementById('author-link').hidden = false, undefined, MARK_START_SECS);

        if (!INCLUDE_LEAFS) return;
        for (let i = 0; i < MARK_LEAFS; i++) {
            const leaf = this.createLeaf(0, 0, new Color(1.0, 0.6 + MathUtils.random(0, 0.4), 0));
            this.authorMark.addLeaf(leaf, i);
            this.painter.addLeaf(leaf, 'leafs', FACE_RADIUS);
            this.leafFall.addWavingLeaf(leaf);
            this.timeline.to(
                leaf.material,
                { duration: 2, opacity: MathUtils.random(0.7, 0.95) },
                MARK_START_SECS + MARK_GROW_SECS * MathUtils.random(0.8, 0.95));
        }
    }

    /** Let the creatures come by now and then. Call once the clock has grown. */
    private scheduleVisits(): void {
        this.visits = [
            this.aardvarkVisits = new Visits(
                () => AARDVARK_PREVIEW ? PREVIEW_WAIT_SECS : randomIn(this.aardvark.isBefriended ? VISIT_BACK_SECS : VISIT_WAIT_SECS),
                () => !this.leafFall.isWindy(),
                VISIT_RETRY_SECS, (onLeft, called) => this.aardvark.visit(onLeft, called),
                () => AARDVARK_PREVIEW ? PREVIEW_WAIT_SECS : randomIn(VISIT_FIRST_WAIT_SECS)),
            this.birdVisits = new Visits(
                () => BIRD_PREVIEW ? PREVIEW_WAIT_SECS : randomIn(BIRD_WAIT_SECS),
                () => this.hasPerch() && !this.leafFall.isWindy(),
                BIRD_RETRY_SECS, onLeft => this.bird.visit(onLeft),
                () => BIRD_PREVIEW ? PREVIEW_WAIT_SECS : randomIn(BIRD_FIRST_WAIT_SECS))
        ];
    }

    /** Whether the ring has grown enough for the bird to land on. */
    private hasPerch(): boolean {
        return this.timeline.time() >= PERCH_READY_SECS;
    }

    /** Have all the animals of the scene come soon after each other. */
    private callAnimals(): void {
        const button = document.getElementById('call-animals') as HTMLButtonElement;
        button.disabled = true;
        button.textContent = 'The animals are coming';
        this.startParade();
    }

    private startParade(): void {
        this.parade.start(this.forest.shuffleAnimals([
            { visits: this.aardvarkVisits, canCome: () => true },
            // it would fly off right away
            { visits: this.birdVisits, canCome: () => this.hasPerch() && !this.leafFall.isWindy() && !this.aardvark.isDigging() }
        ]));
    }

    private endParade(): void {
        const button = document.getElementById('call-animals') as HTMLButtonElement;
        button.disabled = false;
        button.textContent = 'Call the animals';
    }

    private updateCreatures(seconds: number): void {
        if (!this.opening) for (const visits of this.visits) visits.update(seconds); // nothing distracts from it
        this.parade.update(seconds);
        this.lullBreaker.update(seconds, [...this.visits, ...this.forest.animalVisits]);
        this.aardvark.update(seconds);
        this.updateCursor();
        if (this.leafFall.isWindy() || this.aardvark.isDigging()) this.bird.startle();
        this.bird.update(seconds);
    }

    /** Draw the ground that fallen leafs land on. From the front it looks like a line across the view. */
    private createGround(material: LineDashedMaterial): void {
        const randomColor = () => new Color('saddlebrown').lerp(new Color('yellowgreen'), Math.random());
        for (let i = 0; i < GROUND_LINES; i++) {
            // half of the vines grow to each side. They start a little past the middle, so they overlap
            const direction = i % 2 ? 1 : -1;
            const path = new Array<Vector3>();
            for (let reach = MathUtils.random(-10, 0); reach < GROUND_LINE_LEN; reach += MathUtils.random(4, 8)) {
                // the vines wander over each other, or they would look like stripes
                path.push(new Vector3(
                    direction * reach, GROUND_Y, MathUtils.random(-0.5, 0.5) * GROUND_HALF_DEPTH));
            }
            const line = ThreeUtils.createPathLine(path, {
                width: LINE_WIDTH,
                color: [randomColor(), randomColor()],
                perturbance: MathUtils.random(0.03, 0.15),
                segmentCount: path.length * 3,
                material: material.clone()
            });
            this.ground.add(line);
            this.painter.addVine(line, 'ground', GROUND_LINE_LEN);
            const distances = line.geometry.getAttribute('lineDistance');
            // start along with the ring, one vine after the other. Each is slow at first, as most
            // of its length is out of view
            const [first, last] = RING_START_SECS;
            this.timeline.to(
                line.material,
                { duration: MathUtils.random(4, 6), ease: 'power2.in', dashSize: distances.getX(distances.count - 1) },
                first + (last - first) * i / GROUND_LINES);
        }
    }

    /**
     * Create the vines and leafs of one hour's number, and add their growth to the timeline.
     *
     * @param hour - 1 to 12
     * @param material - dashed line material, cloned for each vine
     * @param startTime - seconds into the timeline when the number starts to grow
     * @param growTime - seconds the number takes to grow
     */
    private createNumber(hour: number, material: LineDashedMaterial, startTime: number, growTime: number): Object3D {
        const num = new Object3D();
        const angle = Math.PI / 2 - hour * DEG_PER_HOUR * RAD_PER_DEG;
        num.position.set(NUMBER_RADIUS * Math.cos(angle), NUMBER_RADIUS * Math.sin(angle), -NUMBER_INSET);

        const grow = (path: Vector3[], color: [Color, Color], perturbance: number, segmentCount: number,
            start: number, duration: number): Object3D => {
            const line = ThreeUtils.createPathLine(path, {
                width: LINE_WIDTH,
                color,
                perturbance,
                segmentCount,
                material: material.clone()
            });
            num.add(line);
            this.painter.addVine(line, 'numbers', FACE_RADIUS, num.position);
            const distances = line.geometry.getAttribute('lineDistance');
            this.timeline.to(
                line.material,
                { duration, ease: 'none', dashSize: distances.getX(distances.count - 1) },
                start);
            return line;
        };

        const digits = String(hour).split('').map(digit => DIGITS[Number(digit)]);
        const width = digits.reduce((sum, digit) => sum + digit.width, DIGIT_GAP * (digits.length - 1));
        const strokes: Vector3[][] = [];
        const roots: Vector3[] = [];
        const arms: Arm[] = [];

        // Each digit hangs on a pale tendril from the ring, and grows from where that meets it.
        const ring = new Vector3(Math.cos(angle), Math.sin(angle), 0)
            .multiplyScalar(FACE_RADIUS - NUMBER_RADIUS);
        let left = -width / 2;
        for (const digit of digits) {
            const digitStrokes = digit.strokes.map(stroke => stroke.map(([x, y]) =>
                new Vector3((left + x) * NUMBER_HEIGHT, y * NUMBER_HEIGHT, 0)));
            const root = this.nearestPoint(digitStrokes.reduce((a, b) => a.concat(b)), ring);
            roots.push(root);
            arms.push(...this.createArms(digitStrokes, root));
            strokes.push(...digitStrokes);
            left += digit.width + DIGIT_GAP;
        }

        const tendrilTime = growTime * 0.25;
        const tendrils = roots.map(root =>
            grow([ring, root], [new Color('darkseagreen'), new Color('yellowgreen')], 0.12, 5, startTime, tendrilTime));

        const secsPerLength = growTime * 0.6 / Math.max(...arms.map(arm => arm.start + arm.length));
        for (const arm of arms) {
            for (let i = 0; i < NUMBER_LINES; i++) {
                grow(arm.path, [this.randomNumberColor(), this.randomNumberColor()], MathUtils.random(0.04, 0.13), arm.path.length * 2,
                    startTime + tendrilTime + arm.start * secsPerLength,
                    arm.length * secsPerLength * MathUtils.random(1, 1.25));
            }
        }

        if (INCLUDE_LEAFS) {
            for (const stroke of strokes) {
                const end = stroke[stroke.length - 1];
                for (let i = 0; i < NUMBER_LEAFS; i++) {
                    const leaf = this.createLeaf(
                        end.x + MathUtils.random(-0.12, 0.12),
                        end.y + MathUtils.random(-0.12, 0.12),
                        new Color(1.0, 0.6 + MathUtils.random(0, 0.4), 0));
                    const scale = MathUtils.random(0.35, 0.5);
                    leaf.scale.set(scale, scale, 1);
                    leaf.material.rotation = MathUtils.random(0, TWO_PI);
                    leaf.material.opacity = 0;

                    num.add(leaf);
                    this.painter.addLeaf(leaf, 'leafs', FACE_RADIUS, num.position);
                    this.leafFall.addWavingLeaf(leaf);
                    this.timeline.to(
                        leaf.material,
                        { duration: 2, opacity: MathUtils.random(0.5, 0.9) },
                        startTime + growTime * MathUtils.random(0.75, 0.95));
                }
            }
        }

        // at night only the digits turn silver, so the tendrils don't distract from them
        this.moonlight.shineOn(num, 1);
        for (const tendril of tendrils) this.moonlight.shade(tendril);

        return num;
    }

    /**
     * Split the strokes of a digit into arms that grow away from its root.
     *
     * @param strokes - the first stroke that holds the root grows from there. Any other stroke
     *                  grows from the point nearest to that one, once the vines have come that far
     * @param root - one of the points of the strokes
     */
    private createArms(strokes: Vector3[][], root: Vector3): Arm[] {
        const arms: Arm[] = [];
        const split = (stroke: Vector3[], from: Vector3, start: number) => {
            const index = stroke.indexOf(from);
            for (const path of [stroke.slice(0, index + 1).reverse(), stroke.slice(index)]) {
                if (path.length > 1) arms.push({ path, start, length: this.pathLength(path) });
            }
        };

        const trunk = strokes.find(stroke => stroke.indexOf(root) >= 0);
        split(trunk, root, 0);
        for (const stroke of strokes) {
            if (stroke === trunk) continue;
            const from = stroke.reduce((a, b) =>
                a.distanceTo(this.nearestPoint(trunk, a)) <= b.distanceTo(this.nearestPoint(trunk, b)) ? a : b);
            const joint = trunk.indexOf(this.nearestPoint(trunk, from));
            const rootIndex = trunk.indexOf(root);
            split(stroke, from, this.pathLength(
                trunk.slice(Math.min(joint, rootIndex), Math.max(joint, rootIndex) + 1)));
        }
        return arms;
    }

    private nearestPoint(points: Vector3[], to: Vector3): Vector3 {
        return points.reduce((a, b) => a.distanceTo(to) <= b.distanceTo(to) ? a : b);
    }

    private pathLength(path: Vector3[]): number {
        return path.slice(1).reduce((sum, point, i) => sum + point.distanceTo(path[i]), 0);
    }

    // The ring and hands use any color. Numbers keep to the deep greens, blues and violets
    // among them, which stand out from the pale background.
    private randomNumberColor(): Color {
        return new Color().setHSL(
            MathUtils.random(0.3, 0.85), MathUtils.random(0.75, 1), MathUtils.random(0.25, 0.42));
    }

    /**
     * Give a vine of the ring half a turn if that evens out the left and right side of the ring.
     * The vines are random, so without this one side can end up clearly thicker than the other.
     *
     * @param balance - of the vines before it: above 0 the right side is thicker
     * @returns the balance with this vine
     */
    private balanceRing(vine: Line, balance: number): number {
        vine.updateMatrix();
        const points = vine.geometry.getAttribute('position');
        const point = new Vector3();
        const [asIs, turned] = [1, -1].map(turn => {
            let sum = balance;
            for (let i = 0; i < points.count; i++) {
                point.fromBufferAttribute(points, i);
                point.set(turn * point.x, turn * point.y, point.z).applyMatrix4(vine.matrix);
                // how far it strays from the middle of the ring, as seen when zoomed in
                const stray = Math.hypot(point.x, point.y) / (1 - point.z / BALANCE_DISTANCE) - RING_MIDDLE;
                sum += stray * stray * point.x / FACE_RADIUS;
            }
            return sum;
        });
        if (Math.abs(asIs) <= Math.abs(turned)) return asIs;
        vine.geometry.rotateZ(Math.PI);
        return turned;
    }

    /** Put the clock in a scene. The other choices are only a background, which is in index.html. */
    setBackdrop(name: string): void {
        const inForest = name == 'forest';
        if (!inForest) this.opening?.skip();
        if (inForest) this.forest?.show();
        else this.forest?.hide();
        this.ground.visible = !inForest; // the forest has grass instead
        this.authorMark.setBackdrop(this.theme, inForest);
        this.backdrop = name;
        this.fitNewYear();
        if (inForest) this.newYear?.callParty();
    }

    /**
     * Show the temperature on the tree of the forest, or take the thermometer away.
     *
     * @param celsius - without it the scale stays off the tree too
     */
    setTemperature(celsius: number | undefined, unit: TemperatureUnit): void {
        this.forest?.setTemperature(celsius, unit);
    }

    /** Choose the showers and mist of the forest. */
    setWeather(plan: WeatherPlan): void {
        this.forest?.setWeather(plan);
    }

    /** Show the forest and the leafs under other conditions than the real ones. The hands keep the time. */
    setPreview(preview: Preview): void {
        this.forest?.setPreview(preview);
        const { trust } = this.aardvark;
        if (preview.bond !== trust.preview) trust.preview = preview.bond;
        clearTimeout(this.seasonTimer);
        this.seasonTimer = window.setTimeout(() => {
            this.seasonTimer = undefined;
            this.updateSeason();
        }, SEASON_DELAY_SECS * 1000);
    }

    /** What the forest shows right now, for the Preview tab. */
    getConditions() {
        const { preview, ...conditions } = this.forest.conditions;
        // it may have grown since
        return { ...conditions, preview: { ...preview, bond: this.aardvark.trust.preview }, latitude: this.latitude };
    }

    /** Have the aardvark come right away, unless it is there. */
    callAardvark(): void {
        this.aardvarkVisits.call();
    }

    /** Have the woodsman and his little brother peek out right away. @returns where on the page. It is empty if their trees are out of view */
    callWoodsmen(): { x: number, y: number }[] {
        const { left, top, width, height } = this.canvas.getBoundingClientRect();
        return (this.forest?.callWoodsmen() ?? []).map(({ x, y }) => ({ x: left + (x + 1) / 2 * width, y: top + (1 - y) / 2 * height }));
    }

    /** Tell the clock where the town is, as that sets the season. */
    setLatitude(latitude?: number): void {
        this.latitude = latitude;
        this.forest?.setLatitude(latitude);
        this.updateSeason();
    }

    /** Tell the forest whether the weather of the town is known to be right for fireflies. */
    setFireflyWeather(suits: boolean): void {
        this.forest?.setFireflyWeather(suits);
    }

    /** Color the clock and its leafs. Without a theme they get their own colors back. */
    setTheme(theme?: Theme): void {
        this.theme = theme;
        this.painter.paint(theme, this.month);
        this.dialName.setColors(theme?.numbers[0], theme?.numbers[theme.numbers.length - 1]);
        this.leafFall?.setTheme(theme);
        this.leafFall?.setSeason(theme ? undefined : this.month);
    }

    /** Let the leafs follow the season. A theme with its own colors is in full leaf all year. */
    private updateSeason(): void {
        if (!this.forest || this.seasonTimer) return;
        const month = leafMonth(this.forest.time(), this.latitude);
        if (month === this.month) return;
        this.month = month;
        this.flowers.setSeason(month);
        this.painter.paint(this.theme, month);
        if (!this.theme) this.leafFall.setSeason(month);
        this.forest.setSeason(month);
    }

    start() {

        this.startRenderer();
        gsap.to('#cover', { duration: 1.5, opacity: 0, ease: 'expo.in' });
        // start animation
        this.updateHandPositions();
        if (!this.opening) this.timeline.play(); // or else it waits for the leaf to land

    }

    /** Open with the brothers, as on a first visit. Call before start(). @returns whether it can, as it needs the forest */
    playOpening(): boolean {
        const toMidnight = (this.nextNewYear().getTime() - Date.now()) / 1000;
        if (this.backdrop != 'forest' || prefersCalm.matches || NEW_YEAR_PREVIEW || isNewYearNear(toMidnight)) return false;
        this.isOpeningDue = true;
        this.controls.enabled = false;
        this.centerPt.visible = false;
        this.timeline.pause(OPENING_GROW_FROM);
        this.opening = new Opening(START_DISTANCE, () => {
            this.centerPt.visible = true;
            this.forest.growRopes();
            this.timeline.timeScale(OPENING_GROW_SPEED).play();
            this.timeline.call(() => this.timeline.timeScale(1), undefined, LEAF_FALL_START_SECS);
        }, () => this.endOpening());
        this.canvas.addEventListener('pointerdown', this.skipOpening);
        this.canvas.addEventListener('wheel', this.skipOpening, { passive: true });
        addEventListener('keydown', this.skipOpening);
        return true;
    }

    private skipOpening = (event: Event): void => {
        // the keys of the panel are not meant for the scene
        if (event instanceof KeyboardEvent && (event.target != document.body || ['Shift', 'Control', 'Alt', 'Meta'].indexOf(event.key) >= 0)) return;
        this.opening?.skip();
        this.forest.endOpening();
    }

    private endOpening(): void {
        this.canvas.removeEventListener('pointerdown', this.skipOpening);
        this.canvas.removeEventListener('wheel', this.skipOpening);
        removeEventListener('keydown', this.skipOpening);
        this.opening = undefined;
        this.camera.clearViewOffset();
        this.controls.enabled = true;
    }

    protected createControls() {
        super.createControls();
        
        this.controls.minDistance = 10;
        this.controls.maxDistance = 100;
        this.controls.enableRotate = false; // the clock always faces the viewer
        // the clock has always zoomed faster than the three.js default
        this.controls.zoomSpeed = 2;

        // A drag slides the view. OrbitControls swaps sliding and rotating while Ctrl, Cmd or Shift
        // is down, so swap the button too, and a drag does the same with and without these keys.
        this.controls.touches.ONE = TOUCH.PAN;
        this.canvas.addEventListener('pointerdown', ({ ctrlKey, metaKey, shiftKey }) =>
            this.controls.mouseButtons.LEFT = ctrlKey || metaKey || shiftKey ? MOUSE.ROTATE : MOUSE.PAN,
            { capture: true }); // before the controls see it

        this.viewpoint = new PerspectiveCamera().copy(this.camera, false);
        this.controls.object = this.viewpoint;

        // the woodsmen hide when someone comes close
        const pointAt = ({ offsetX, offsetY }: PointerEvent) =>
            this.forest?.pointAt(offsetX / this.canvas.clientWidth * 2 - 1, 1 - offsetY / this.canvas.clientHeight * 2);
        this.canvas.addEventListener('pointermove', pointAt);
        this.canvas.addEventListener('pointerdown', pointAt);
        this.bindTouch();
    }

    /** Let a click or tap touch the aardvark, but not a drag or a pinch. */
    private bindTouch(): void {
        const { canvas } = this;
        let fingers = 0;
        let start: { x: number, y: number } | undefined;
        const viewOf = ({ offsetX, offsetY }: PointerEvent): [number, number] =>
            [offsetX / canvas.clientWidth * 2 - 1, 1 - offsetY / canvas.clientHeight * 2];
        const marginOf = ({ pointerType }: PointerEvent) =>
            (pointerType == 'mouse' ? MOUSE_MARGIN : FINGER_MARGIN) / canvas.clientHeight * 2;
        canvas.addEventListener('pointerdown', event => {
            fingers++;
            start = fingers == 1 && event.button == 0 ? { x: event.clientX, y: event.clientY } : undefined;
        });
        canvas.addEventListener('pointerup', event => {
            fingers = Math.max(0, fingers - 1);
            const slop = event.pointerType == 'mouse' ? MOUSE_SLOP : FINGER_SLOP;
            const isTap = start && Math.hypot(event.clientX - start.x, event.clientY - start.y) < slop;
            start = undefined;
            const [x, y] = viewOf(event);
            if (!isTap || !this.aardvark?.isAt(x, y, marginOf(event))) return;
            this.aardvark.pointAt(x, y);
            this.aardvark.touch();
        });
        canvas.addEventListener('pointercancel', () => {
            fingers = Math.max(0, fingers - 1);
            start = undefined;
        });
        canvas.addEventListener('pointermove', event => {
            const [x, y] = viewOf(event);
            this.aardvark?.pointAt(x, y);
            this.mouse = event.pointerType == 'mouse' ? { x, y, margin: marginOf(event) } : undefined;
        });
        canvas.addEventListener('pointerleave', () => { this.mouse = undefined; });
    }

    /** The mouse turns into a hand over the aardvark, also as it walks by underneath. */
    private updateCursor(): void {
        const { mouse } = this;
        const cursor = mouse && this.aardvark.isAt(mouse.x, mouse.y, mouse.margin) ? 'pointer' : '';
        if (cursor != this.canvas.style.cursor) this.canvas.style.cursor = cursor;
    }

    /**
     * Keep a drag from losing the clock. Up and down it moves the view away and closer, along with
     * the point the controls look at, so put that back at the clock for the zoom limits to hold.
     * To the side it can go as far as the edge of the start view, or of the view if that is wider.
     */
    private limitViewpoint(): void {
        const { controls: { target, minDistance, maxDistance }, viewpoint: { position } } = this;
        target.z = 0;
        position.z = ThreeMath.clamp(position.z, minDistance, maxDistance);

        const slope = Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect;
        const reach = Math.max(position.z, START_DISTANCE) * slope;
        position.x = target.x = ThreeMath.clamp(target.x, -reach, reach);
    }

    /**
     * Show the clock from where the controls are. The camera itself stays right in front of the
     * clock, and a slide to the side only shifts its picture. Seen from the side, the near half
     * of the ring would look thicker than the other, most of all when zoomed in.
     */
    private placeCamera(): void {
        if (this.opening) {
            this.opening.place(this.camera, this.canvas.clientWidth, this.canvas.clientHeight);
            return;
        }
        const { x, z } = this.viewpoint.position;
        this.camera.position.z = z;
        this.camera.filmOffset = this.camera.getFilmWidth() * x / Math.max(z, this.camera.near);
        this.camera.updateProjectionMatrix();
    }

    animate() {
        super.animate();
        //if (this.controls) this.controls.update();
        if (this.tic) {
            this.updateHandPositions();
            this.updateSeason();
            this.tic = false;
        }

        this.controls.update();
        this.limitViewpoint();
        this.placeCamera();
        this.authorMark.place(this.camera, this.canvas.width, this.canvas.height);

        const now = performance.now() / 1000;
        const seconds = now - (this.prevFrameTime || now);
        if (this.leafFall) this.leafFall.update(seconds, this.forest?.breeze);
        this.flowers?.update(seconds, this.timeline.time() >= FLOWERS_START_SECS && !this.forest.isSnowy);
        if (this.leafFall) this.updateCreatures(seconds);
        this.forest?.update(seconds, this.leafFall.spellDirection());
        if (this.isOpeningDue) {
            this.isOpeningDue = false;
            this.forest.playOpening();    // it needs to know the light first
        }
        if (this.forest) this.updateNewYear(seconds); // the brothers need the light of the forest
        this.prevFrameTime = now;
    }

    // ---- the new year

    /** Celebrate the new year on the clock, or not. Call at any time. */
    setHolidays(on: boolean): void {
        this.holidays = on || NEW_YEAR_PREVIEW;
    }

    private updateNewYear(seconds: number): void {
        const toMidnight = (this.nextNewYear().getTime() - Date.now()) / 1000;
        if (this.holidays && isNewYearNear(toMidnight)) {
            if (!this.newYear) this.addNewYear();
            this.newYear.update(toMidnight, seconds);
            this.forest.isPartyNear = this.newYear.isNear;
        } else if (this.newYear) this.removeNewYear();

        // the greeting needs room, but not while that part of the clock still grows
        const isCovered = this.newYear?.isGreeting && this.timeline.time() >= LEAF_FALL_START_SECS;
        const share = this.covered + ((isCovered ? 1 : 0) - this.covered) * Math.min(1, seconds * 2);
        this.coverDial(!isCovered && share < 0.004 ? 0 : share);
    }

    private addNewYear(): void {
        const { sound, forest } = this;
        const newYear = this.newYear = new NewYear(this.nextNewYear().getFullYear() + (NEW_YEAR_PREVIEW ? 1 : 0),
            () => START_DISTANCE * Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect,
            (x, y, color) => this.createLeaf(x, y, color));
        const { fireworks } = newYear;
        fireworks.renderOrder = BEHIND_WOODS;
        this.fitNewYear();
        forest.fireGlow = fireworks.glow;
        sound?.prepareVoices();
        newYear.onCount = count => {
            sound?.callOut(String(count));
            forest.callOut(false);
        };
        newYear.onMidnight = () => {
            this.leafFall.startFlurry();
            sound?.callOut('happy');
            forest.callOut(true);
        };
        fireworks.onLaunch = (firework, seconds) => sound?.launch(firework, seconds);
        fireworks.onBurst = firework => sound?.firework(firework);
        newYear.onParty = toMidnight => {
            if (!forest.visible) return;
            this.showBrothers();
            forest.celebrate(toMidnight, PARTY_UNTIL);
        };
        newYear.onPartyOver = () => forest.endParty();
        this.scene.add(newYear);
    }

    private fitNewYear(): void {
        const { backdrop } = this;
        this.newYear?.setBackdrop(
            backdrop == 'forest' ? 'scene' : LIGHT_BACKDROPS.indexOf(backdrop) >= 0 ? 'light' : 'dark');
    }

    private removeNewYear(): void {
        this.forest.endParty();
        this.forest.isPartyNear = false;
        this.forest.fireGlow = new Color(0, 0, 0);
        this.scene.remove(this.newYear);
        this.newYear.dispose();
        this.newYear = undefined;
    }

    /** Fade what is behind the greeting. @param share - from 0 to 1 */
    private coverDial(share: number): void {
        if (share == this.covered) return;
        this.covered = share;
        const isBelowCenter = (part: Object3D) =>
            (part instanceof Line ? part.geometry.getAttribute('position').getY(0) : part.position.y) < 0;
        const parts = [
            ...GREETING_COVERS.map(hour => this.numbers.get(hour)).filter(number => number),
            ...this.dialName.children.filter(isBelowCenter)
        ];
        for (const part of parts) part.traverse(child => {
            if (!(child instanceof Line || child instanceof Sprite)) return;
            const material = child.material as LineDashedMaterial | SpriteMaterial;
            const isLeaf = child instanceof Sprite;
            const { userData } = material;
            userData.opacity ??= material.opacity;
            const isClear = isLeaf || share > 0;
            if (material.transparent != isClear) material.needsUpdate = true;
            material.transparent = isClear;
            material.opacity = userData.opacity * (1 - GREETING_FADE * share);
            if (share == 0) delete userData.opacity;
        });
    }

    /** Step back until the brothers in the old tree are in view, as on a phone held upright. */
    private showBrothers(): void {
        if (prefersCalm.matches || this.forest.canSeeFork()) return;
        const { position } = this.viewpoint;
        const slope = Math.tan(this.camera.fov * Math.PI / 360) * Math.min(1, this.camera.aspect);
        const before = position.z;
        const away = gsap.to(position, { z: Math.min(this.controls.maxDistance, FORK_REACH / slope), duration: 4, ease: 'sine.inOut' });
        const back = gsap.to(position, { z: before, duration: 5, delay: PARTY_VIEW_SECS, ease: 'sine.inOut' });
        const stop = () => {
            away.kill();
            back.kill();
        };
        for (const type of ['pointerdown', 'wheel']) this.canvas.addEventListener(type, stop, { once: true, passive: true });
    }

    /** The start of the year that is near: the next one, or this one while it is still January. */
    private nextNewYear(): Date {
        if (NEW_YEAR_PREVIEW) return PREVIEW_MIDNIGHT;
        const now = new Date();
        return new Date(now.getFullYear() + (now.getMonth() == 0 ? 0 : 1), 0, 1);
    }

    updateHandPositions() {
        const time = new Date();

        try {
            // Each hand is checked on its own: when the page loads at second 0 or
            // minute 0 the hands that did change must still be set.

            // move secondHand by 6 deg per tick. Crossing the 0-pt is a special case:
            // to avoid a quick reversal from -2PI to 0, never tween across zero. 
            // Instead tween right up to 0 and then jump across 0 to 0.0001 and
            // resume normal secondHand animation. 
            if (time.getSeconds() != this.prevTime.getSeconds()) {
                let secAngle = (time.getSeconds() * -DEG_PER_SEC) * RAD_PER_DEG;
                let onSecsTweenComplete = null;
                if (secAngle == 0) {
                    secAngle = -(TWO_PI - 0.0001);
                    onSecsTweenComplete = () => this.secondHand.rotation.z = 0.0000;
                }
                gsap.to(this.secondHand.rotation, {
                    duration: 0.3,
                    z: secAngle,
                    onComplete: onSecsTweenComplete
                });
            }

            // move minuteHand by 6 deg every minute. Crossing the 0-pt is a special case.
            // Handled similar to secondHand's 0-pt logic.
            if (time.getMinutes() != this.prevTime.getMinutes()) {
                let minsAngle = (time.getMinutes() * -DEG_PER_MIN) * RAD_PER_DEG;
                let onMinsTweenComplete = null;
                if (minsAngle == 0) {
                    minsAngle = -(TWO_PI - 0.0001);
                    onMinsTweenComplete = () => this.minuteHand.rotation.z = 0.0000;
                }
                gsap.to(this.minuteHand.rotation, {
                    duration: 0.3,
                    z: minsAngle,
                    onComplete: onMinsTweenComplete
                });
            }

            // creep the hourHand by half a degree every minute. Crossing the 0-pt is a special case.
            // Used similar logic as above.
            if (time.getHours() != this.prevTime.getHours() ||
                time.getMinutes() != this.prevTime.getMinutes()) {
                const hours = time.getHours() % 12 + time.getMinutes() / 60;
                let hoursAngle = (hours * -DEG_PER_HOUR) * RAD_PER_DEG;
                let onHoursTweenComplete = null;
                if (hoursAngle == 0) {
                    hoursAngle = -(TWO_PI - 0.0001);
                    onHoursTweenComplete = () => this.hourHand.rotation.z = 0.0000;
                }
                gsap.to(this.hourHand.rotation, {
                    duration: 0.3,
                    z: hoursAngle,
                    onComplete: onHoursTweenComplete
                });
            }
        } finally {
            this.prevTime = time;
        }
    }

    startRenderer() {
        super.startRenderer();

        setInterval(() => this.tic = true, 1000);
    }

    // createControls() {
    //     super.createControls();
    //     this.controls.minDistance = 10;
    //     this.controls.maxDistance = 50;
    // }

    createLeaf(x = 0, y = 0, color = new Color(0xffffff)): Sprite {
        let material = this.leafMaterial;
        if (!color.equals(this.leafMaterial.color)) {
            material = material.clone();
            material.color = color;
        }
        const sprite = new Sprite(material);
        sprite.position.x = x;
        sprite.position.y = y;
        return sprite;
    }

}


