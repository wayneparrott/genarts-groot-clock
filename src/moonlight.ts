import { Color, LineBasicMaterial, Object3D } from "./three-component";

// each for the darkest and the brightest vines
const SILVER = [new Color('#a9ccff'), new Color('#ffffff')];
const SHADE = [new Color('#426a8c'), new Color('#5682a2')];  // only a little brighter than the dial at night


/**
 * Turns vines silver, so that they stand out from a dark background. This happens as they are
 * drawn, so they keep their own colors for the day.
 */
export class Moonlight {

    /** From 0, their own colors, to 1. */
    private amount = { value: 0 };

    set(amount: number): void {
        this.amount.value = amount;
    }

    /**
     * Let the moon shine on all vines that are in an object by now.
     *
     * @param share - how silver they get, from 0 to 1
     */
    shineOn(object: Object3D, share: number): void {
        this.tint(object, share, SILVER);
    }

    /** Let all vines that are in an object by now fade into the dark instead. Call it after shineOn(). */
    shade(object: Object3D): void {
        this.tint(object, 1, SHADE);
    }

    private tint(object: Object3D, share: number, [dark, bright]: Color[]): void {
        object.traverse(child => {
            const material = (child as { material?: unknown }).material;
            if (!(material instanceof LineBasicMaterial)) return;
            material.onBeforeCompile = shader => {
                Object.assign(shader.uniforms, {
                    moonlight: this.amount, moonShare: { value: share },
                    darkSilver: { value: dark }, brightSilver: { value: bright }
                });
                shader.fragmentShader = 'uniform float moonlight, moonShare;\nuniform vec3 darkSilver, brightSilver;\n' +
                    shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
                        float brightness = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
                        diffuseColor.rgb = mix(diffuseColor.rgb, mix(darkSilver, brightSilver, brightness), moonlight * moonShare);`);
            };
            material.customProgramCacheKey = () => 'moonlight';
        });
    }
}
