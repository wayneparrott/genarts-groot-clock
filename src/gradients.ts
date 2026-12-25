import { Color } from "./three-component";

/** Colors of a gradient, evenly spaced. */
export type Gradient = Color[];

export function gradient(...colors: string[]): Gradient {
    return colors.map(color => new Color(color));
}

/** The color at a share from 0 to 1 of the way through a gradient. */
export function colorAt(gradient: Gradient, share: number): Color {
    const at = Math.min(1, Math.max(0, share)) * (gradient.length - 1);
    const i = Math.min(gradient.length - 2, Math.floor(at));
    return gradient[i].clone().lerp(gradient[i + 1], at - i);
}
