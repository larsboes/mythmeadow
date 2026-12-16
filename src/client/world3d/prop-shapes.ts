import { COTTAGE, SEEDS } from "../../domain/map";
import type { ShapeData } from "./scene-kit";
import { ShapeBuilder } from "./shape-builder";

/** Props keep more of their own color in the shade than foliage does, so small pieces stay readable. */
const PROP_SHADE = 0.78;

type Build = (shape: ShapeBuilder) => void;
const prop = (build: Build) => (): ShapeData => {
    const shape = new ShapeBuilder();
    build(shape);
    return shape.build(PROP_SHADE);
};

/** A tilled bed: three furrows inside a low timber frame. */
const soil: Build = (s) => {
    s.box([0, 0.03, 0], [0.84, 0.06, 0.84], "#7a5a3c");
    for (const z of [-0.24, 0, 0.24]) s.lobe([0, 0.06, z], [0.38, 0.05, 0.1], z * 10, 0.08, 1, "#654b35");
};

function stalk(s: ShapeBuilder, height: number, hex = "#4d7745", x = 0, z = 0) {
    s.trunk(height, 0.03, 0.02, 5, hex, [x, 0, z]);
}

function leaves(s: ShapeBuilder, height: number, count: number, hex: string) {
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.6;
        s.lobe([Math.sin(a) * 0.1, height * (0.3 + 0.18 * i), Math.cos(a) * 0.1], [0.11, 0.035, 0.07], 20 + i, 0, 1, hex);
    }
}

/** A flower head: a ring of petals around a paler center. */
function bloom(s: ShapeBuilder, y: number, radius: number, petal: string, center: string) {
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        s.lobe([Math.sin(a) * radius, y, Math.cos(a) * radius], [radius * 0.75, radius * 0.5, radius * 0.75], 40 + i, 0, 1, petal);
    }
    s.lobe([0, y + radius * 0.2, 0], [radius * 0.8, radius * 0.6, radius * 0.8], 50, 0, 1, center);
}

const ripeCrop = (seed: (typeof SEEDS)[number]): Build => (s) => {
    soil(s);
    for (const [x, z, h] of [[-0.14, -0.08, 0.34], [0.12, -0.1, 0.4], [0, 0.12, 0.44]] as const) {
        stalk(s, h, "#5d8a4c", x, z);
        s.lobe([x, h + 0.05, z], [0.09, 0.11, 0.09], x * 100, 0.1, 1, seed.color);
        s.lobe([x + 0.02, h + 0.12, z], [0.04, 0.04, 0.04], 2, 0, 1, seed.tip);
    }
};

/** A mushroom pair or a herb cluster, by the spot's index parity as in the 2D view. */
const forage = (cap: string, highlight: string): Build => (s) => {
    s.lobe([-0.12, 0.03, 0], [0.13, 0.03, 0.08], 1, 0, 1, "#4d774b");
    s.lobe([0.12, 0.03, 0.02], [0.13, 0.03, 0.08], 2, 0, 1, "#689259");
    for (const [x, h, r] of [[0, 0.16, 0.14], [0.13, 0.1, 0.09]] as const) {
        s.trunk(h, 0.035, 0.03, 6, "#efe5cc", [x, 0, 0.03]);
        s.lobe([x, h + 0.02, 0.03], [r, r * 0.55, r], 5, 0.08, 1, cap);
        s.lobe([x - r * 0.3, h + r * 0.4, 0.03 + r * 0.2], [r * 0.3, r * 0.15, r * 0.3], 6, 0, 1, highlight);
    }
};

/** Tall blades around a find, so it reads as tucked into the meadow. */
function grassNest(s: ShapeBuilder) {
    for (const [x, z, h, hex] of [[-0.2, 0.05, 0.22, "#436e45"], [-0.1, -0.14, 0.28, "#58894e"], [0.12, -0.12, 0.26, "#4b7847"], [0.2, 0.06, 0.2, "#699857"], [0, 0.18, 0.16, "#74a35c"]] as const) {
        s.trunk(h, 0.035, 0.004, 4, hex, [x, 0, z]);
    }
}

const satchel = (strap: string): Build => (s) => {
    grassNest(s);
    s.box([0, 0.1, 0], [0.3, 0.18, 0.2], "#8a6845");
    s.box([0, 0.2, 0], [0.32, 0.06, 0.22], "#b58e5e");
    s.box([0, 0.13, 0.11], [0.07, 0.12, 0.02], strap);
};

const house = (walls: string, roof: string, [width, depth]: readonly [number, number], height = 1.15): Build => (s) => {
    s.box([0, 0.09, 0], [width + 0.08, 0.18, depth + 0.08], "#8d8676");
    s.box([0, 0.18 + height / 2, 0], [width, height, depth], walls);
    s.box([0, 0.18 + height + 0.05, 0], [width + 0.24, 0.1, depth + 0.24], roof, 0, depth * 0.42);
    // Door and window sit proud of the south and east walls, the two sides the default camera sees.
    s.box([-width * 0.18, 0.18 + 0.33, depth / 2 + 0.01], [0.3, 0.66, 0.04], "#7a5337");
    s.box([width / 2 + 0.01, 0.18 + height * 0.55, 0.05], [0.04, 0.32, 0.36], "#bfe0e6");
    s.box([width * 0.22, 0.18 + height + depth * 0.3, -depth * 0.12], [0.2, 0.55, 0.2], "#9a8f80");
};

/**
 * One mesh per prop, in world units with the origin on the ground at the tile center. Every part
 * carries its color, so all props draw with one white material. A new prop is one row.
 */
const namedShapes = {
    cottage: prop(house("#e8c796", "#b5533c", [COTTAGE.width, COTTAGE.depth])),
    plot: prop(soil),
    sprout: prop((s) => {
        soil(s);
        stalk(s, 0.14);
        s.lobe([-0.05, 0.15, 0], [0.07, 0.025, 0.04], 1, 0, 1, "#7ea95b");
        s.lobe([0.05, 0.16, 0], [0.07, 0.025, 0.04], 2, 0, 1, "#9cc168");
    }),
    "golden-crop": prop((s) => {
        soil(s);
        stalk(s, 0.62);
        leaves(s, 0.62, 3, "#6a9650");
        bloom(s, 0.66, 0.11, "#e8b458", "#fff2bd");
    }),
    "forage-0": prop(forage("#d69458", "#f3c78a")),
    "forage-1": prop(forage("#6aa175", "#a8d4a2")),
    "pickup-charm": prop((s) => {
        grassNest(s);
        s.trunk(0.2, 0.09, 0.09, 8, "#bfead9", [0, 0.04, 0]);
        s.lobe([0, 0.14, 0], [0.05, 0.05, 0.05], 1, 0, 1, "#fff6c4");
        s.trunk(0.04, 0.1, 0.1, 8, "#b58b4c", [0, 0.24, 0]);
    }),
    "pickup-seed": prop(satchel("#6c9653")),
    "pickup-crowns": prop(satchel("#d6a444")),
    "pickup-wood": prop(satchel("#8c5f3c")),
    stump: prop((s) => {
        s.trunk(0.16, 0.2, 0.17, 9, "#6b4a33");
        s.lobe([0, 0.16, 0], [0.165, 0.015, 0.165], 1, 0, 1, "#d4b483");
    }),
    "offering-stone": prop((s) => {
        s.lobe([0, 0.1, 0], [0.3, 0.14, 0.24], 9, 0.25, 1, "#a7a59a");
        s.lobe([0.05, 0.22, 0], [0.16, 0.05, 0.14], 11, 0.2, 1, "#b9b6a8");
    }),
    sluice: prop((s) => {
        for (const x of [-0.22, 0.22]) s.box([x, 0.25, 0], [0.07, 0.5, 0.07], "#6b4a33");
        s.box([0, 0.47, 0], [0.56, 0.07, 0.09], "#7b6043");
        s.box([0, 0.2, 0], [0.38, 0.3, 0.04], "#8a6845");
    }),
    "decor-0": prop((s) => {
        s.box([0, 0.3, 0], [0.06, 0.6, 0.06], "#4d4339");
        s.lobe([0, 0.68, 0], [0.11, 0.13, 0.11], 1, 0, 1, "#f5cc6c");
    }),
    "decor-1": prop((s) => {
        s.box([0, 0.2, 0], [0.62, 0.05, 0.2], "#7a5337");
        s.box([0, 0.36, -0.09], [0.6, 0.12, 0.04], "#7a5337");
        for (const x of [-0.26, 0.26]) s.box([x, 0.1, 0], [0.06, 0.2, 0.18], "#6b4a33");
    }),
    "decor-2": prop((s) => {
        s.box([0, 0.1, 0], [0.46, 0.2, 0.22], "#8a5a3f");
        for (const [x, hex] of [[-0.13, "#e38ba2"], [0, "#b8a2e3"], [0.13, "#f1c76b"]] as const) s.lobe([x, 0.26, 0], [0.09, 0.08, 0.09], x * 50, 0.1, 1, hex);
    }),
    "decor-3": prop((s) => {
        for (const x of [-0.32, 0.32]) s.box([x, 0.3, 0], [0.12, 0.6, 0.14], "#8e968c");
        s.box([0, 0.66, 0], [0.84, 0.14, 0.16], "#9aa297");
    }),
    "town-bistro": prop(house("#e6d3a8", "#7f9a8a", [1.5, 1.3])),
    "town-atelier": prop(house("#d9c4c0", "#8a6a8f", [1.5, 1.3], 1.4)),
    "town-greenhouse": prop(house("#cfe6dc", "#9ccbb8", [1.4, 1.1], 0.8)),
    "town-pavilion": prop(house("#d8cfa6", "#b5853c", [1.7, 1.5], 0.9)),
    "town-cottage": prop(house("#ecd9b0", "#a85f44", [1.3, 1.2])),
    lens: prop((s) => {
        s.lobe([0, 0.06, 0], [0.13, 0.06, 0.13], 1, 0, 1, "#c7884b");
        s.lobe([0, 0.1, 0], [0.09, 0.04, 0.09], 2, 0, 1, "#cef3df");
    }),
    signal: prop((s) => {
        s.box([0, 0.3, 0], [0.07, 0.6, 0.07], "#5c4731");
        s.box([0, 0.66, 0], [0.7, 0.2, 0.05], "#dfca96");
        s.lobe([0, 0.9, 0], [0.07, 0.1, 0.07], 1, 0, 1, "#ffed9c");
    }),
} as const satisfies Record<string, () => ShapeData>;

/** A ripe crop per seed, named by the seed's index in `SEEDS`. */
export type PropName = keyof typeof namedShapes | `crop-${number}`;

export const propShapes: Readonly<Partial<Record<PropName, () => ShapeData>>> = {
    ...namedShapes,
    ...Object.fromEntries(SEEDS.map((seed, index) => [`crop-${index}`, prop(ripeCrop(seed))])),
};
