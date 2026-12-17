import type { ShapeBuilder } from "./shape-builder";

/** Colors of one house. Only the wall, roof and door are required; the rest fall back to them. */
export type HouseLook = {
    readonly wall: string;
    readonly roof: string;
    readonly door: string;
    /** The lower course of the roof. */
    readonly dark?: string;
    readonly timber?: string;
    readonly shutter?: string;
    /** A shop awning over the door. */
    readonly cloth?: string;
    /** Flower colors in the window boxes. */
    readonly blooms?: readonly string[];
};

/** Walls of a Willowbank house, x by z: its two-tile parcel leaves a walkway around them. */
export const WILLOW_HOUSE = [1.7, 1.6] as const;

const STONE = "#8d8676", GLASS = "#a9d3df", FLOOR = 0.18, OVERHANG = 0.16;
/** The roof stands this much steeper than the ridge height a caller names, for a storybook silhouette. */
const ROOF_STEEPEN = 1.3;
const COURSE = "#a59c8b", IVY = "#5f8a4a", LAMP = "#f6d98a";
const defaultBlooms = ["#e38ba2", "#f1c76b", "#b8a2e3"] as const;

/** Stagger the joins along the roof. Each course laps over the next one down the slope. */
function shingles(s: ShapeBuilder, look: HouseLook, wide: number, run: number, peak: number, slope: number) {
    const rows = 6, columns = Math.ceil(wide * 6);
    const step = wide * 2 / columns;
    for (const side of [-1, 1]) {
        for (let row = 0; row < rows; row++) {
            const end = (row + 1) * run / rows, start = row * run / rows;
            const y = peak - start * slope, lip = peak - end * slope + 0.03;
            const offset = (row % 2) * 0.5;
            for (let i = 0; i < columns + offset; i++) {
                const left = Math.max(-wide, (i - offset) * step - wide);
                const right = Math.min(wide, (i + 1 - offset) * step - wide);
                const color = (row * 3 + i * 7) % 5 === 0 ? look.dark ?? look.roof : look.roof;
                const z = side * (end + 0.007 * ((i + row) % 3));
                s.slab([[left, y, side * start], [right, y, side * start], [right, lip, z], [left, lip, z]], 0.055, color);
            }
        }
    }
}

/** A window on a wall that faces `axis`: frame, panes, shutters and a flower box. */
function windowOn(s: ShapeBuilder, look: HouseLook, axis: "x" | "z", wall: number, along: number, y: number) {
    const timber = look.timber ?? "#6b5440";
    // `across` runs along the wall and `out` away from it.
    const at = (across: number, up: number, out: number): [number, number, number] => axis === "z" ? [along + across, y + up, wall + out] : [wall + out, y + up, along - across];
    const size = (across: number, up: number, out: number): [number, number, number] => axis === "z" ? [across, up, out] : [out, up, across];
    s.box(at(0, 0, 0.012), size(0.4, 0.42, 0.03), timber);
    s.box(at(0, 0, 0.02), size(0.32, 0.34, 0.03), GLASS);
    s.box(at(0, 0, 0.03), size(0.03, 0.34, 0.02), timber);
    s.box(at(0, 0, 0.03), size(0.32, 0.03, 0.02), timber);
    for (const side of [-1, 1]) s.box(at(side * 0.27, 0, 0.02), size(0.11, 0.4, 0.03), look.shutter ?? look.door);
    s.box(at(0, -0.27, 0.07), size(0.44, 0.09, 0.12), timber);
    for (const [i, hex] of (look.blooms ?? defaultBlooms).entries()) s.lobe(at((i - 1) * 0.14, -0.2, 0.08), [0.075, 0.065, 0.075], i, 0.1, 1, hex);
}

/** A gabled window in the south roof slope at `x`, between `back` and `front` along z, standing on `y`. */
function dormer(s: ShapeBuilder, look: HouseLook, x: number, y: number, back: number, front: number) {
    const timber = look.timber ?? "#6b5440", half = 0.2, wall = 0.24, peak = 0.15, mid = (back + front) / 2;
    // Turned a quarter, so the gable of the box faces south.
    s.box([x, y + wall / 2, mid], [front - back, wall, half * 2], look.wall, Math.PI / 2, peak);
    for (const side of [-1, 1]) {
        s.slab([[x + side * (half + 0.06), y + wall - 0.03, back], [x + side * (half + 0.06), y + wall - 0.03, front + 0.05], [x, y + wall + peak + 0.03, front + 0.05], [x, y + wall + peak + 0.03, back]], 0.05, look.roof);
    }
    s.box([x, y + wall * 0.55, front + 0.008], [0.24, 0.22, 0.03], timber);
    s.box([x, y + wall * 0.55, front + 0.016], [0.18, 0.16, 0.03], GLASS);
}

/**
 * A gabled house on a stone plinth, `width` along x and `depth` along z, with walls `height` tall and
 * the ridge `ridge` above them. The door is in the south wall (+z); turn the piece to face it elsewhere.
 */
export function house(s: ShapeBuilder, look: HouseLook, [width, depth]: readonly [number, number], height: number, lowRidge: number) {
    const ridge = lowRidge * ROOF_STEEPEN;
    const timber = look.timber ?? "#6b5440";
    const hx = width / 2, hz = depth / 2, top = FLOOR + height;
    s.box([0, FLOOR / 2, 0], [width + 0.1, FLOOR, depth + 0.1], STONE);
    // The wall box carries its own gable, so both gable ends show wall color under the open roof.
    s.box([0, FLOOR + height / 2, 0], [width, height, depth], look.wall, 0, ridge);
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box([x * (hx - 0.02), FLOOR + height / 2, z * (hz - 0.02)], [0.08, height, 0.08], timber);
    for (const z of [-1, 1]) s.box([0, top - 0.04, z * (hz + 0.005)], [width, 0.07, 0.03], timber);
    for (const x of [-1, 1]) s.box([x * (hx + 0.005), top - 0.04, 0], [0.03, 0.07, depth], timber);

    const wide = hx + OVERHANG, ridgeY = top + ridge + 0.04;
    shingles(s, look, wide, hz + OVERHANG, ridgeY, ridge / hz);
    s.box([0, ridgeY + 0.03, 0], [wide * 2 + 0.04, 0.07, 0.12], look.dark ?? look.roof);
    s.box([width * 0.24, top + ridge * 0.55 + 0.25, -depth * 0.22], [0.22, 0.7, 0.22], "#9a8f80");
    s.box([width * 0.24, top + ridge * 0.55 + 0.62, -depth * 0.22], [0.28, 0.06, 0.28], STONE);

    // A stone course under timber framing: a rail at the top of the stone, studs on the front, a post in each gable.
    const course = height * 0.3;
    s.box([0, FLOOR + course / 2, 0], [width + 0.05, course, depth + 0.05], COURSE);
    for (const z of [-1, 1]) s.box([0, FLOOR + course + 0.03, z * (hz + 0.01)], [width + 0.05, 0.06, 0.04], timber);
    for (const x of [-1, 1]) {
        s.box([x * (hx + 0.01), FLOOR + course + 0.03, 0], [0.04, 0.06, depth + 0.05], timber);
        s.box([x * (hx + 0.008), top + ridge * 0.4, 0], [0.03, ridge * 0.8, 0.07], timber);
        s.box([x * (hx + 0.008), top + ridge * 0.42, 0], [0.03, 0.06, depth * 0.5], timber);
    }
    for (const x of [-0.02, 0.46]) s.box([x * width, FLOOR + course + (height - course) / 2, hz + 0.008], [0.06, height - course, 0.03], timber);
    dormer(s, look, width * 0.24, top + ridge * 0.42, hz * 0.2, hz * 0.86);
    // Ivy climbs the east corner of the front, and plants grow along the foot of the wall.
    for (let i = 0; i < 6; i++) s.lobe([hx - 0.04 - (i % 2) * 0.07, FLOOR + 0.1 + i * height * 0.17, hz + 0.03], [0.13, 0.12, 0.09], i + 3, 0.2, 1, IVY);
    for (const [i, x] of [0.02, 0.4, -0.44].entries()) s.lobe([x * width, FLOOR + 0.07, hz + 0.14], [0.16, 0.13, 0.13], i + 11, 0.2, 1, i === 1 ? "#7f9f55" : IVY);

    const doorX = -width * 0.2;
    // A lantern beside the door, and a small roof over it where no awning hangs.
    s.box([doorX + 0.3, FLOOR + 0.64, hz + 0.05], [0.07, 0.11, 0.07], LAMP);
    s.box([doorX + 0.3, FLOOR + 0.71, hz + 0.05], [0.1, 0.03, 0.1], timber);
    if (!look.cloth) s.slab([[doorX - 0.3, FLOOR + 0.96, hz], [doorX + 0.3, FLOOR + 0.96, hz], [doorX + 0.3, FLOOR + 0.82, hz + 0.3], [doorX - 0.3, FLOOR + 0.82, hz + 0.3]], 0.05, look.dark ?? look.roof);
    s.box([doorX, FLOOR + 0.37, hz + 0.012], [0.4, 0.74, 0.03], timber);
    s.box([doorX, FLOOR + 0.34, hz + 0.022], [0.3, 0.66, 0.03], look.door);
    s.lobe([doorX + 0.1, FLOOR + 0.34, hz + 0.045], [0.02, 0.02, 0.02], 1, 0, 1, "#e9c46a");
    s.box([doorX, FLOOR / 2 - 0.03, hz + 0.16], [0.46, FLOOR - 0.06, 0.24], STONE);
    if (look.cloth) {
        for (let i = -3; i <= 3; i++) {
            const x = doorX + i * 0.12, cloth = i % 2 ? look.cloth : "#ffedc5";
            s.slab([[x - 0.06, FLOOR + 0.92, hz], [x + 0.06, FLOOR + 0.92, hz],
                [x + 0.06, FLOOR + 0.8, hz + 0.42], [x - 0.06, FLOOR + 0.8, hz + 0.42]], 0.03, cloth);
            s.lobe([x, FLOOR + 0.77, hz + 0.42], [0.066, 0.07, 0.018], i, 0, 1, cloth);
        }
    }
    // A low planter along the gable, inside the eaves. Keep the doorway clear.
    s.box([hx + 0.08, 0.08, 0], [0.16, 0.16, depth * 0.84], timber);
    for (let i = 0; i < 9; i++) {
        const z = depth * (i - 4) * 0.09;
        s.lobe([hx + 0.11, 0.2, z], [0.1, 0.1, 0.12], i, 0.14, 1, i % 2 ? IVY : "#87ac53");
        s.lobe([hx + 0.13, 0.29 + (i % 3) * 0.024, z], [0.054, 0.055, 0.054], i, 0.12, 1, defaultBlooms[i % defaultBlooms.length]!);
    }
    windowOn(s, look, "z", hz, width * 0.24, FLOOR + height * 0.56);
    windowOn(s, look, "x", hx, 0, FLOOR + height * 0.56);
}
