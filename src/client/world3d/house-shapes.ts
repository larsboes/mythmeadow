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

const STONE = "#8d8676", GLASS = "#a9d3df", FLOOR = 0.18, OVERHANG = 0.16;
const defaultBlooms = ["#e38ba2", "#f1c76b", "#b8a2e3"] as const;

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

/**
 * A gabled house on a stone plinth, `width` along x and `depth` along z, with walls `height` tall and
 * the ridge `ridge` above them. The door is in the south wall (+z); turn the piece to face it elsewhere.
 */
export function house(s: ShapeBuilder, look: HouseLook, [width, depth]: readonly [number, number], height: number, ridge: number) {
    const timber = look.timber ?? "#6b5440";
    const hx = width / 2, hz = depth / 2, top = FLOOR + height;
    s.box([0, FLOOR / 2, 0], [width + 0.1, FLOOR, depth + 0.1], STONE);
    // The wall box carries its own gable, so both gable ends show wall color under the open roof.
    s.box([0, FLOOR + height / 2, 0], [width, height, depth], look.wall, 0, ridge);
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box([x * (hx - 0.02), FLOOR + height / 2, z * (hz - 0.02)], [0.08, height, 0.08], timber);
    for (const z of [-1, 1]) s.box([0, top - 0.04, z * (hz + 0.005)], [width, 0.07, 0.03], timber);
    for (const x of [-1, 1]) s.box([x * (hx + 0.005), top - 0.04, 0], [0.03, 0.07, depth], timber);

    // Two courses per slope: the upper one sits proud of the lower, like rows of shingles.
    const slope = ridge / hz, wide = hx + OVERHANG, eaveZ = hz + OVERHANG, eaveY = top - OVERHANG * slope + 0.04, midY = top + ridge / 2 + 0.04, ridgeY = top + ridge + 0.04;
    for (const side of [-1, 1]) {
        s.slab([[-wide, eaveY, side * eaveZ], [wide, eaveY, side * eaveZ], [wide, midY + 0.01, side * hz / 2], [-wide, midY + 0.01, side * hz / 2]], 0.07, look.dark ?? look.roof);
        s.slab([[-wide, midY + 0.03, side * (hz / 2 + 0.03)], [wide, midY + 0.03, side * (hz / 2 + 0.03)], [wide, ridgeY + 0.03, 0], [-wide, ridgeY + 0.03, 0]], 0.07, look.roof);
    }
    s.box([0, ridgeY + 0.03, 0], [wide * 2 + 0.04, 0.07, 0.12], look.dark ?? look.roof);
    s.box([width * 0.24, top + ridge * 0.55 + 0.25, -depth * 0.22], [0.22, 0.7, 0.22], "#9a8f80");
    s.box([width * 0.24, top + ridge * 0.55 + 0.62, -depth * 0.22], [0.28, 0.06, 0.28], STONE);

    const doorX = -width * 0.2;
    s.box([doorX, FLOOR + 0.37, hz + 0.012], [0.4, 0.74, 0.03], timber);
    s.box([doorX, FLOOR + 0.34, hz + 0.022], [0.3, 0.66, 0.03], look.door);
    s.lobe([doorX + 0.1, FLOOR + 0.34, hz + 0.045], [0.02, 0.02, 0.02], 1, 0, 1, "#e9c46a");
    s.box([doorX, FLOOR / 2 - 0.03, hz + 0.16], [0.46, FLOOR - 0.06, 0.24], STONE);
    if (look.cloth) s.slab([[doorX - 0.3, FLOOR + 0.92, hz], [doorX + 0.3, FLOOR + 0.92, hz], [doorX + 0.3, FLOOR + 0.8, hz + 0.34], [doorX - 0.3, FLOOR + 0.8, hz + 0.34]], 0.03, look.cloth);
    windowOn(s, look, "z", hz, width * 0.24, FLOOR + height * 0.56);
    windowOn(s, look, "x", hx, 0, FLOOR + height * 0.56);
}
