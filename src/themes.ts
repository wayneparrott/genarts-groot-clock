import { BufferAttribute, Color, Line, Sprite, Vector3 } from "./three-component";
import { seasonColor } from "./leaf-seasons";
import { Gradient, colorAt, gradient } from "./gradients";


/** The colors of the clock in a theme. Its background is in index.html. */
export type Theme = {
    /**
     * How the ring, the numbers and their leafs run through their gradients: 'mixed' gives each vine
     * its own part of the gradient, 'up' runs from the bottom of the clock to the top, and 'around'
     * runs clockwise from 12, so the gradient should end as it starts.
     */
    flow: 'mixed' | 'up' | 'around',
    ring: Gradient,
    numbers: Gradient,
    leafs: Gradient,        // on the ring and the numbers

    /** The hands run through these from the center to the tip. */
    hands: Gradient,
    secondHand: Gradient,
    handLeafs: Gradient,

    ground: Gradient,
    mark: Gradient,         // the author's mark in the corner, two colors from left to right
    fallenLeafs: Gradient   // once they have lain for a while
};

/** The themes that change more than the background, by their value in the panel's select. */
export const THEMES: { [name: string]: Theme | undefined } = {
    ember: {
        flow: 'mixed',
        ring: gradient('#8f1a08', '#e0400c', '#ff8a1e', '#ffd36b'),
        numbers: gradient('#ff9d2e', '#ffe39a'),
        leafs: gradient('#c92a0a', '#ff7a14', '#ffc23d'),
        hands: gradient('#ff6a1a', '#ffc04d', '#fff0c2'),
        secondHand: gradient('#ff3d1a', '#ffffff'),
        handLeafs: gradient('#ffb52e', '#ffe08a'),
        ground: gradient('#6b1e08', '#c4581a'),
        mark: gradient('#ff8a1e', '#ffe39a'),
        fallenLeafs: gradient('#7a1d0a', '#b8430f', '#d9821f')
    },
    neon: {
        flow: 'mixed',
        ring: gradient('#2bff88', '#12e6ff', '#c44dff', '#ff2bd6', '#ff2bd6'),
        numbers: gradient('#ff4fd8', '#ff9df0'),
        leafs: gradient('#1fe07a', '#a8ff2e', '#17e8d0'),
        hands: gradient('#12e6ff', '#b8fbff'),
        secondHand: gradient('#ffe92e', '#ffffff'),
        handLeafs: gradient('#c6ff3d', '#5cffb0'),
        ground: gradient('#7a2bff', '#12b8d9'),
        mark: gradient('#ff4fd8', '#ffb8f4'),
        fallenLeafs: gradient('#8a2be0', '#e0269c', '#2a7fe0')
    },
    cobalt: {
        flow: 'mixed',
        ring: gradient('#f2b21b', '#ffdf73', '#ffffff', '#7fd0ff'),
        numbers: gradient('#ffd84d', '#fff6cf'),
        leafs: gradient('#ffb300', '#ffd91a', '#fff0a3'),
        hands: gradient('#ffd34d', '#ffffff'),
        secondHand: gradient('#ff8a5c', '#ffe0d1'),
        handLeafs: gradient('#ffc928', '#fff0a3'),
        ground: gradient('#e0a21a', '#ffe28a'),
        mark: gradient('#ffd84d', '#fff6cf'),
        fallenLeafs: gradient('#d98a14', '#f0b429', '#c96f1a')
    },
    sunset: {
        flow: 'up',
        ring: gradient('#4a0d3f', '#7d1670', '#ff5f8f', '#ffa95c', '#ffe9a8'),
        numbers: gradient('#fffbe8', '#ffe9b0'),
        leafs: gradient('#5c1050', '#a3207a', '#ff7a7a', '#ffb04d', '#ffd873'),
        hands: gradient('#ffc46b', '#fff6dc'),
        secondHand: gradient('#ff9ebc', '#ffffff'),
        handLeafs: gradient('#ffb04d', '#ffe08a'),
        ground: gradient('#5c1a3a', '#8a2f3a'),
        mark: gradient('#4a0d3f', '#a3207a'),
        fallenLeafs: gradient('#7a1f3d', '#a83a32', '#5c1a4a')
    },
    aurora: {
        flow: 'around',
        ring: gradient('#5cffb0', '#2ee6d6', '#4da3ff', '#a06bff', '#ff7ad9', '#a06bff', '#4da3ff', '#2ee6d6', '#5cffb0'),
        numbers: gradient('#c4ffe0', '#b5fbff', '#c9dcff', '#e0cfff', '#ffd1f2', '#e0cfff', '#c9dcff', '#b5fbff', '#c4ffe0'),
        leafs: gradient('#3de89a', '#24cfc4', '#3f8df0', '#8a5cf0', '#e865c4', '#8a5cf0', '#3f8df0', '#24cfc4', '#3de89a'),
        hands: gradient('#5cffb0', '#eafff5'),
        secondHand: gradient('#ff9de6', '#ffffff'),
        handLeafs: gradient('#8affc9', '#c4fff0'),
        ground: gradient('#1f8a7a', '#5c6bd9'),
        mark: gradient('#7dffc4', '#d9b8ff'),
        fallenLeafs: gradient('#1f7a74', '#3f5cb8', '#7a4db8')
    },
    wheel: {
        flow: 'around',
        ring: gradient('#e0184d', '#f06a00', '#c79a00', '#3f9a1a', '#00948a', '#0f6fe0', '#6a35d9', '#c41fa8', '#e0184d'),
        numbers: gradient('#b30f3b', '#b84a00', '#8a6500', '#2a7010', '#006b66', '#0a4fa8', '#4d1fb0', '#8f1279', '#b30f3b'),
        leafs: gradient('#ff3d6b', '#ff8a24', '#f0bd14', '#62bd2e', '#14b8a8', '#3d94ff', '#8f5cff', '#e645c8', '#ff3d6b'),
        hands: gradient('#1d1a3d', '#3a2a7a'),
        secondHand: gradient('#e0184d', '#c41fa8'),
        handLeafs: gradient('#3a2a7a', '#6a4dc4'),
        ground: gradient('#6a35d9', '#0f8fb8'),
        mark: gradient('#6a1fb0', '#d9265c'),
        fallenLeafs: gradient('#d9365c', '#e08a1f', '#3f9a5c', '#4d6bd9')
    }
};

const LEAF_IMAGE_COLOR = new Color(0x33cd33);

/** The leaf image is green, and is tinted by multiplying. Undo the green to get exactly this color. */
export function leafTint(color: Color): Color {
    return new Color(
        color.r / LEAF_IMAGE_COLOR.r, color.g / LEAF_IMAGE_COLOR.g, color.b / LEAF_IMAGE_COLOR.b);
}

/** The color that a leaf with this tint shows. */
export function leafColor(tint: Color): Color {
    return tint.clone().multiply(LEAF_IMAGE_COLOR);
}

/** A part of the clock with its own gradient. */
type Part = Exclude<keyof Theme, 'flow' | 'mark' | 'fallenLeafs'>;

/** Which share of its gradient a point gets. The seed is random, and differs per vine or leaf. */
function shareAt(theme: Theme, part: Part, point: Vector3, radius: number, seed: number): number {
    const spread = 0.12 * (seed - 0.5);
    switch (part) {
        case 'hands':
        case 'secondHand':
            return point.y / radius + spread;
        case 'ring':
        case 'numbers':
        case 'leafs':
            if (theme.flow == 'up') return (point.y / radius + 1) / 2 + spread;
            if (theme.flow == 'around') {
                const turn = Math.atan2(point.x, point.y) / (2 * Math.PI) + spread / 2;
                return turn - Math.floor(turn);
            }
    }
    return seed;
}

/** Gives the vines and leafs of the clock the colors of a theme, and can give them back their own. */
export class ThemePainter {

    private repaints = new Array<(theme?: Theme, month?: number) => void>();

    /**
     * @param line - a line with a color at each point
     * @param radius - the length of a hand, or the radius of the clock
     * @param origin - where the line is on the clock, for a line that is not at its center
     */
    addVine(line: Line, part: Part, radius: number, origin = new Vector3()): void {
        const colors = line.geometry.getAttribute('color') as BufferAttribute;
        const points = line.geometry.getAttribute('position');
        const own = colors.array.slice();
        const start = Math.random();
        const end = start + 0.6 * (Math.random() - start); // vines that ran all the way would look alike
        const point = new Vector3();
        this.repaints.push(theme => {
            if (theme) {
                for (let i = 0; i < points.count; i++) {
                    point.fromBufferAttribute(points, i).add(origin);
                    const seed = start + (end - start) * i / (points.count - 1);
                    const color = colorAt(theme[part], shareAt(theme, part, point, radius, seed));
                    colors.setXYZ(i, color.r, color.g, color.b);
                }
            } else {
                colors.array.set(own);
            }
            colors.needsUpdate = true;
        });
    }

    /**
     * Add a leaf. See addVine() for the parameters.
     *
     * @returns its seed, which sets when it turns and falls. See leaf-seasons.ts
     */
    addLeaf(leaf: Sprite, part: Part, radius: number, origin = new Vector3()): number {
        const own = leafColor(leaf.material.color);
        const point = leaf.position.clone().add(origin);
        const seed = Math.random();
        const shade = Math.random();
        this.repaints.push((theme, month) => leaf.material.color.copy(theme ?
            leafTint(colorAt(theme[part], shareAt(theme, part, point, radius, seed)))
                .multiplyScalar(0.85 + 0.25 * seed) :
            leafTint(seasonColor(own, month, seed, shade))));
        return seed;
    }

    /**
     * Paint everything added so far.
     *
     * @param month - gives the leafs the colors of the season, see leafMonth(). A theme has its own colors all year
     */
    paint(theme?: Theme, month?: number): void {
        for (const repaint of this.repaints) repaint(theme, month);
    }
}
