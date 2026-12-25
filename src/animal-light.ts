import {
    Color, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, Object3D, SpriteMaterial
} from "./three-component";

const EARTH = [new Color('#54341a'), new Color('#f2cc92')]; // for the darkest and the brightest vines


/**
 * Lets the light of a scene fall on the aardvark and the bird. This happens as they are drawn, so
 * they have their own colors again without a scene.
 */
export class AnimalLight {

    /** Their colors are multiplied by this. White is no change. */
    readonly tint = { value: new Color(0xffffff) };

    /** How far the pink vines of an earthy animal turn brown, from 0 to 1. */
    readonly earth = { value: 0 };

    /** Give the animals their own colors back. */
    reset(): void {
        this.tint.value.set(0xffffff);
        this.earth.value = 0;
    }

    /**
     * Let the light fall on all parts that are in an object by now.
     *
     * @param earthy - whether its pink vines turn brown in a scene
     */
    shineOn(object: Object3D, earthy: boolean): void {
        // the animals share some materials, so each gets its own copies
        const copies = new Map<object, LineBasicMaterial | MeshBasicMaterial>();
        object.traverse(child => {
            const part = child as Mesh | Line;
            const { material } = part as { material?: unknown };
            if (material instanceof SpriteMaterial) {
                this.addTo(material, false);
            } else if (material instanceof LineBasicMaterial || material instanceof MeshBasicMaterial) {
                if (!copies.has(material)) copies.set(material, this.addTo(material.clone(), earthy));
                part.material = copies.get(material);
            }
        });
    }

    private addTo<M extends LineBasicMaterial | MeshBasicMaterial | SpriteMaterial>(material: M, earthy: boolean): M {
        material.onBeforeCompile = shader => {
            Object.assign(shader.uniforms, {
                tint: this.tint, earth: earthy ? this.earth : { value: 0 },
                darkEarth: { value: EARTH[0] }, brightEarth: { value: EARTH[1] }
            });
            // green parts stay green
            shader.fragmentShader = 'uniform vec3 tint, darkEarth, brightEarth;\nuniform float earth;\n' +
                shader.fragmentShader.replace('#include <opaque_fragment>', `
                    float brightness = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
                    float pink = smoothstep(-0.02, 0.06, max(outgoingLight.r, outgoingLight.b) - outgoingLight.g);
                    vec3 brown = mix(darkEarth, brightEarth, smoothstep(0.1, 0.85, brightness));
                    outgoingLight = mix(outgoingLight, mix(brown, outgoingLight, 0.12), earth * pink) * tint;
                    #include <opaque_fragment>`);
        };
        material.customProgramCacheKey = () => 'animal-light';
        return material;
    }
}
