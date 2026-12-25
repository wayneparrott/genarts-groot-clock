import {
    AmbientLight, ColorManagement, LinearSRGBColorSpace, PerspectiveCamera,
    Scene, WebGLRenderer, WebGLRendererParameters
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export * from "three";
export { OrbitControls };

// Use colors exactly as written. three.js now converts between color spaces by
// default, which would change the look of the line gradients and leaves.
ColorManagement.enabled = false;

// Phones and tablets draw at least this many pixels across, as their screens are sharper than their size tells.
const TOUCH_PIXELS_ACROSS = 980;
const touchScreen = matchMedia('(pointer: coarse)');

/**
 * A simple framework for creating and managing a three.js scene, brought over from the
 * three-component-ts package (https://github.com/wayneparrott/three-component-ts).
 *
 * Subclasses must implement populateScene(). The defaults are a PerspectiveCamera,
 * AmbientLight and OrbitControls. Change them by overriding createCamera(), createLight()
 * and createControls().
 *
 * To set up a scene call initThree(domElement) with either a canvas, or an element in
 * which a canvas will be created. Then call startRenderer().
 */
export abstract class ThreeComponent {

    protected canvas: HTMLCanvasElement;
    protected scene: Scene;
    protected renderer: WebGLRenderer;
    protected camera: PerspectiveCamera;
    protected light: AmbientLight;
    protected controls: OrbitControls;

    private animationFrameRef = 0;

    fieldOfView = 75;
    nearClippingPane = 1;
    farClippingPane = 1000;
    updateCanvasStyleOnResize = false;

    /** Create the scene, all its parts and the renderer. */
    initThree(domElement?: HTMLElement): void {
        this.initCanvas(domElement);
        this.createScene();
        this.createLight();
        this.createCamera();
        this.createRenderer();
        this.populateScene();
        this.createControls();
    }

    /** Start the rendering loop. Call initThree() first. */
    startRenderer(): void {
        if (this.animationFrameRef) {
            this.stopRenderer();
        }
        this.render();
    }

    /** Stop the rendering loop. */
    stopRenderer(): void {
        cancelAnimationFrame(this.animationFrameRef);
        this.animationFrameRef = 0;
    }

    /** Use the canvas given, or create one inside domElement (default <body>). */
    protected initCanvas(domElement: HTMLElement = document.body): void {
        if (domElement instanceof HTMLCanvasElement) {
            this.canvas = domElement;
            return;
        }
        this.canvas = document.createElement('canvas');
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        domElement.appendChild(this.canvas);
    }

    protected createScene(): void {
        this.scene = new Scene();
    }

    protected createLight(): void {
        // soft white light
        this.light = new AmbientLight(0x404040);
        this.light.position.z = 10;
        this.scene.add(this.light);
    }

    protected createCamera(): void {
        this.camera = new PerspectiveCamera(
            this.fieldOfView, this.getAspectRatio(), this.nearClippingPane, this.farClippingPane);
        this.camera.position.z = 5;
        this.scene.add(this.camera);
    }

    protected createRenderer(options: WebGLRendererParameters = {}): void {
        this.renderer = new WebGLRenderer({
            canvas: this.canvas,
            alpha: true,     // transparent background
            antialias: true, // smooth edges
            ...options
        });
        this.renderer.outputColorSpace = LinearSRGBColorSpace; // see ColorManagement above
        this.renderer.setPixelRatio(this.getPixelRatio());
        this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    }

    protected createControls(): void {
        this.createOrbitControls();
    }

    protected createOrbitControls(): void {
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true; // needs controls.update() in the animation loop
        this.controls.dampingFactor = 0.25;
        this.controls.screenSpacePanning = false;
        this.controls.minDistance = 100;
        this.controls.maxDistance = 500;
        this.controls.maxPolarAngle = Math.PI / 2;
    }

    protected abstract populateScene(): void;

    /** Called before each frame. Override to animate the scene. */
    protected animate(): void {
    }

    protected getAspectRatio(): number {
        const height = this.canvas.clientHeight;
        return height === 0 ? 0 : this.canvas.clientWidth / height;
    }

    /** How many pixels to draw for each CSS pixel. */
    protected getPixelRatio(): number {
        const width = this.canvas.clientWidth;
        return touchScreen.matches && width > 0 ? Math.max(1, TOUCH_PIXELS_ACROSS / width) : 1;
    }

    protected render(): void {
        this.resizeIfNeeded();
        this.animationFrameRef = requestAnimationFrame(() => this.render());
        this.animate();
        this.renderer.render(this.scene, this.camera);
    }

    /** Match the canvas, camera and renderer to the canvas's current size on the page. */
    protected resizeIfNeeded(): void {
        const width = this.canvas.clientWidth;
        const height = this.canvas.clientHeight;
        const pixelRatio = this.getPixelRatio();
        // rounded down, as the renderer does
        if (this.canvas.width === Math.floor(width * pixelRatio) && this.canvas.height === Math.floor(height * pixelRatio)) {
            return;
        }
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(width, height, this.updateCanvasStyleOnResize);
    }
}
