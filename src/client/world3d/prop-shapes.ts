import { COTTAGE, regionLandmarks, SEEDS } from "../../domain/map";
import { willowBuildings } from "./willow-houses";
import type { ShapeData } from "./scene-kit";
import { house, type HouseLook, WILLOW_HOUSE } from "./house-shapes";
import { landmarkShape } from "./landmark-shapes";
import { BED_TOP } from "./detail";
import { ShapeBuilder } from "./shape-builder";
import { storyMarkBuilds } from "./story-shapes";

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
    for (const side of [-1, 1]) {
        s.box([0, 0.06, side * 0.42], [0.9, 0.11, 0.055], "#ae8052");
        s.box([side * 0.42, 0.06, 0], [0.055, 0.11, 0.8], "#996639");
        for (const z of [-0.41, 0.41]) s.box([side * 0.41, 0.08, z], [0.085, 0.16, 0.085], "#795136");
    }
    for (const z of [-0.24, 0, 0.24]) s.lobe([0, 0.06, z], [0.38, BED_TOP - 0.06, 0.1], z * 10, 0.08, 1, "#654b35");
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

/** Where plants stand in a bed: two per furrow. */
const bedSpots = [-0.24, 0, 0.24].flatMap((z, row) => [-0.19, 0.19].map((x) => [x + (row % 2 ? 0.05 : -0.05), z] as const));

/** A bed of seedlings `height` tall, each with `pairs` pairs of leaves. */
function seedlings(s: ShapeBuilder, height: number, pairs: number) {
    soil(s);
    for (const [x, z] of bedSpots) {
        stalk(s, height, "#4d7745", x, z);
        for (let pair = 0; pair < pairs; pair++) {
            const y = height * (1 - pair * 0.45) + 0.01, reach = 0.05 + pair * 0.015;
            s.lobe([x - reach, y, z], [0.065 + pair * 0.01, 0.022, 0.04], 1 + pair, 0, 1, "#7ea95b");
            s.lobe([x + reach, y + 0.01, z], [0.065 + pair * 0.01, 0.022, 0.04], 2 + pair, 0, 1, "#9cc168");
        }
    }
}

type Seed = (typeof SEEDS)[number];
/** Draws one ripe plant of a seed at a bed spot. `i` is the spot's index, for variety between plants. */
type Plant = (s: ShapeBuilder, seed: Seed, i: number, x: number, z: number) => void;
const LEAF = "#5d8a4c", LEAF_LIGHT = "#6f9c55";

/** Tall stalks that lean apart, each under a long ear. */
const grain: Plant = (s, seed, i, x, z) => {
    for (const [k, lean] of [-0.045, 0.01, 0.05].entries()) {
        const h = 0.36 + ((i * 7 + k * 3) % 5) * 0.025, sx = x + lean, sz = z + (k - 1) * 0.04;
        stalk(s, h, "#a9a455", sx, sz);
        s.lobe([sx + lean * 0.3, h + 0.07, sz], [0.03, 0.09, 0.03], i * 10 + k, 0.1, 1, seed.color);
        s.lobe([sx + lean * 0.4, h + 0.16, sz], [0.015, 0.035, 0.015], k, 0, 1, seed.tip);
    }
};

/** A low bush that carries berries on its outside. */
const berryBush: Plant = (s, seed, i, x, z) => {
    s.lobe([x, 0.14, z], [0.14, 0.12, 0.13], i * 31, 0.18, 1, "#4f7f4f");
    for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + i, hex = k % 3 === 0 ? seed.tip : seed.color;
        s.lobe([x + Math.sin(a) * 0.11, 0.13 + (k % 3) * 0.05, z + Math.cos(a) * 0.1], [0.032, 0.032, 0.032], k, 0, 1, hex);
    }
};

/** A clipped shrub with pale new growth on top. */
const shrub: Plant = (s, seed, i, x, z) => {
    s.lobe([x, 0.13, z], [0.15, 0.12, 0.12], i * 17, 0.14, 1, seed.color);
    for (const [k, dx] of [-0.06, 0.05].entries()) s.lobe([x + dx, 0.24, z + (k - 0.5) * 0.06], [0.06, 0.035, 0.05], i + k, 0.1, 1, seed.tip);
};

/** A gourd on the soil among broad leaves. Every second spot stays free, so each gourd has room. */
const gourd: Plant = (s, seed, i, x, z) => {
    for (const side of [-1, 1]) s.lobe([x + side * 0.12, 0.05, z + side * 0.04], [0.1, 0.02, 0.075], i + side, 0.1, 1, side > 0 ? LEAF : LEAF_LIGHT);
    if (i % 2) return;
    const r = 0.13 + (i % 3) * 0.012;
    s.lobe([x, r * 0.72, z], [r, r * 0.74, r], i * 13, 0.06, 2, seed.color);
    s.lobe([x + 0.03, r * 1.25, z - 0.02], [r * 0.5, r * 0.2, r * 0.4], 3, 0, 1, seed.tip);
    s.trunk(0.07, 0.02, 0.014, 5, "#6c7a3c", [x, r * 1.4, z], [0.015, 0]);
};

/** A stalk with a pair of leaves under one round head: the plant for a seed without a habit of its own. */
const flowerHead: Plant = (s, seed, i, x, z) => {
    const h = 0.3 + ((i * 7) % 5) * 0.03;
    stalk(s, h, LEAF, x, z);
    for (const side of [-1, 1]) s.lobe([x + side * 0.07, h * 0.5, z], [0.08, 0.025, 0.045], i + side, 0, 1, LEAF_LIGHT);
    s.lobe([x, h + 0.05, z], [0.085, 0.1, 0.085], i * 100, 0.1, 1, seed.color);
    s.lobe([x + 0.02, h + 0.12, z], [0.04, 0.04, 0.04], 2, 0, 1, seed.tip);
};

/** How each seed grows, in the order of `SEEDS`. A seed past the end of this list grows as a flower head. */
const habits: readonly Plant[] = [grain, berryBush, shrub, gourd];

const ripeCrop = (seed: Seed, index: number): Build => (s) => {
    soil(s);
    for (const [i, [x, z]] of bedSpots.entries()) (habits[index] ?? flowerHead)(s, seed, i, x, z);
};

/** A mushroom pair or a herb cluster, by the spot's index parity. */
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

const home = (look: HouseLook, size: readonly [number, number], height = 1.15, ridge = size[1] * 0.42): Build => (s) => house(s, look, size, height, ridge);

/** Lift units of the authored house heights per world unit of wall. */
const HOUSE_PIXELS = 52;

/** Both construction stages of each Willowbank parcel. */
const willowShapes = Object.fromEntries(willowBuildings.flatMap(([, base, upgrade], index) =>
    [base, upgrade].flatMap((look, stage) => look
        ? [[`willow-${index}-${stage}`, prop(home({ ...look, blooms: "dressing" in look ? look.dressing.blooms : undefined, shutter: "dressing" in look ? look.dressing.shutter : undefined }, WILLOW_HOUSE, look.eaves / HOUSE_PIXELS, (look.ridge - look.eaves) / HOUSE_PIXELS))]]
        : [])));

/**
 * One mesh per prop, in world units with the origin on the ground at the tile center. Every part
 * carries its color, so all props draw with one white material. A new prop is one row.
 */
const namedShapes = {
    cottage: prop(home({ wall: "#e8c796", roof: "#b9573f", dark: "#9a4533", door: "#7a5337", timber: "#7a5a40", shutter: "#5f7f6a" }, [COTTAGE.width, COTTAGE.depth])),
    plot: prop(soil),
    sprout: prop((s) => seedlings(s, 0.13, 1)),
    // The second stage of growth: taller, with a second pair of leaves.
    young: prop((s) => seedlings(s, 0.22, 2)),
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
    "town-bistro": prop(home({ wall: "#e6d3a8", roof: "#7f9a8a", door: "#7a5337" }, [1.5, 1.3])),
    "town-atelier": prop(home({ wall: "#d9c4c0", roof: "#8a6a8f", door: "#7a5337" }, [1.5, 1.3], 1.4)),
    "town-greenhouse": prop(home({ wall: "#cfe6dc", roof: "#9ccbb8", door: "#7a5337" }, [1.4, 1.1], 0.8)),
    "town-pavilion": prop(home({ wall: "#d8cfa6", roof: "#b5853c", door: "#7a5337" }, [1.7, 1.5], 0.9)),
    "town-cottage": prop(home({ wall: "#ecd9b0", roof: "#a85f44", door: "#7a5337" }, [1.3, 1.2])),
    lens: prop((s) => {
        s.lobe([0, 0.06, 0], [0.13, 0.06, 0.13], 1, 0, 1, "#c7884b");
        s.lobe([0, 0.1, 0], [0.09, 0.04, 0.09], 2, 0, 1, "#cef3df");
    }),
    "lesson-book": prop((s) => {
        s.box([0, 0.28, 0], [0.09, 0.56, 0.09], "#795239");
        s.box([0, 0.53, 0], [0.54, 0.36, 0.06], "#356660");
        for (const side of [-1, 1]) {
            s.box([side * 0.123, 0.53, 0.05], [0.23, 0.3, 0.05], "#ffebbe");
            for (const y of [0.55, 0.61]) s.box([side * 0.123, y, 0.08], [0.14, 0.012, 0.01], "#795239");
        }
        s.box([0, 0.42, 0.08], [0.03, 0.21, 0.02], "#bf5262");
    }),
    invitation: prop((s) => {
        s.box([0, 0.28, 0], [0.06, 0.56, 0.06], "#795239");
        s.box([0, 0.51, 0], [0.39, 0.27, 0.05], "#ffebbe");
        s.box([0, 0.51, 0.03], [0.06, 0.28, 0.02], "#bf5262");
        s.lobe([0, 0.5, 0.05], [0.05, 0.05, 0.02], 1, 0, 1, "#eda746");
    }),
    "supper-bowl": prop((s) => {
        s.box([0, 0.18, 0], [0.09, 0.36, 0.09], "#795239");
        s.box([0, 0.37, 0], [0.38, 0.05, 0.38], "#bc8051");
        s.box([0, 0.4, 0], [0.16, 0.02, 0.4], "#bf5262");
        s.lobe([0, 0.48, 0], [0.16, 0.09, 0.16], 1, 0, 1, "#f5ead0");
        s.lobe([0, 0.54, 0], [0.13, 0.04, 0.13], 2, 0, 1, "#eda746");
    }),
    "delivery-board": prop((s) => {
        for (const x of [-0.31, 0.31]) s.box([x, 0.46, 0], [0.07, 0.92, 0.07], "#62432e");
        s.box([0, 0.69, 0], [0.84, 0.5, 0.08], "#965f36");
        s.box([0, 0.97, 0], [0.94, 0.08, 0.15], "#48654b");
        for (const [x, y, pin] of [[-0.24, 0.71, "#ae4930"], [0, 0.65, "#49736b"], [0.24, 0.73, "#b27920"]] as const) {
            s.box([x, y, 0.045], [0.19, 0.26, 0.01], "#ffe7ad");
            s.box([x, y + 0.09, 0.055], [0.04, 0.04, 0.01], pin);
        }
    }),
    stall: prop((s) => {
        for (const [x, z] of [[-0.36, -0.28], [0.36, -0.28], [-0.36, 0.28], [0.36, 0.28]] as const) s.box([x, 0.4, z], [0.05, 0.8, 0.05], "#6b4a33");
        s.box([0, 0.36, 0], [0.8, 0.06, 0.62], "#b08a5c");
        s.box([0, 0.84, 0], [0.9, 0.04, 0.72], "#ba7958", 0, 0.18);
        for (const [x, hex] of [[-0.22, "#d86a4a"], [0, "#e5b84b"], [0.22, "#6aa175"]] as const) s.lobe([x, 0.44, 0], [0.1, 0.07, 0.1], x * 40, 0.1, 1, hex);
    }),
    "garden-wall": prop((s) => {
        s.box([0, 0.16, 0], [0.9, 0.32, 0.22], "#9b9182");
        s.box([0, 0.34, 0], [0.94, 0.05, 0.26], "#b3a892");
        s.lobe([-0.2, 0.42, 0], [0.16, 0.1, 0.14], 3, 0.15, 1, "#5f9a48");
        s.lobe([0.18, 0.41, 0], [0.13, 0.08, 0.12], 4, 0.15, 1, "#d86a8a");
    }),
    // The quest beacon floats above head height, so it shows over a villager on the marked tile.
    showcase: prop((s) => {
        // A rose heart with a gold pointer, above even the stone arch.
        s.trunk(0.12, 0.01, 0.075, 6, "#ffc34d", [0, 1.01, 0]);
        s.trunk(0.18, 0.01, 0.15, 8, "#f24e69", [0, 1.18, 0]);
        for (const x of [-0.065, 0.065]) s.lobe([x, 1.36, 0], [0.09, 0.085, 0.11], 1, 0, 1, "#f24e69");
    }),
    marker: prop((s) => {
        s.lobe([0, 1.3, 0], [0.13, 0.13, 0.13], 1, 0, 1, "#fff5ca");
        s.lobe([0, 1.3, 0], [0.19, 0.035, 0.19], 2, 0, 1, "#e9b44c");
        s.trunk(0.16, 0.012, 0.06, 6, "#e9b44c", [0, 1.0, 0]);
    }),
    // The painted arrow points along local −x.
    trailhead: prop((s) => {
        s.box([0, 0.46, 0], [0.09, 0.92, 0.09], "#69452d");
        s.box([0, 0.93, 0], [0.14, 0.04, 0.14], "#9c6035", 0, 0.06);
        s.box([0, 0.74, 0.06], [0.78, 0.31, 0.08], "#815030");
        s.box([0, 0.74, 0.105], [0.72, 0.25, 0.02], "#f2cb82");
        s.box([0.06, 0.74, 0.12], [0.41, 0.055, 0.015], "#31533c");
        s.facet([[-0.29, 0.74, 0.12], [-0.14, 0.84, 0.12], [-0.14, 0.64, 0.12]], [0, 0.74, 0], "#31533c");
    }),
    "bell-post": prop((s) => {
        s.box([-0.16, 0.57, 0], [0.09, 1.14, 0.09], "#69452d");
        s.box([0, 1.12, 0], [0.55, 0.09, 0.1], "#925631");
        s.box([0.11, 1, 0], [0.04, 0.17, 0.04], "#385947");
        s.trunk(0.23, 0.17, 0.09, 8, "#edac3e", [0.11, 0.7, 0]);
        s.lobe([0.11, 0.68, 0], [0.05, 0.06, 0.05], 1, 0, 1, "#ffdf85");
    }),
    signal: prop((s) => {
        s.box([0, 0.3, 0], [0.07, 0.6, 0.07], "#5c4731");
        s.box([0, 0.66, 0], [0.7, 0.2, 0.05], "#dfca96");
        s.lobe([0, 0.9, 0], [0.07, 0.1, 0.07], 1, 0, 1, "#ffed9c");
    }),
} as const satisfies Record<string, () => ShapeData>;

/** A ripe crop is named by its seed's index in `SEEDS`; a landmark by its index in `regionLandmarks`; a Willowbank house by its parcel index and stage. */
export type PropName = keyof typeof namedShapes | keyof typeof storyMarkBuilds | `crop-${number}` | `willow-${number}-${0 | 1}` | `landmark-${number}`;

export const propShapes: Readonly<Partial<Record<PropName, () => ShapeData>>> = {
    ...namedShapes,
    ...Object.fromEntries(Object.entries(storyMarkBuilds).map(([name, build]) => [name, prop(build)])),
    ...willowShapes,
    ...Object.fromEntries(SEEDS.map((seed, index) => [`crop-${index}`, prop(ripeCrop(seed, index))])),
    ...Object.fromEntries(regionLandmarks.map((_, index) => [`landmark-${index}`, prop(landmarkShape(index))])),
};
