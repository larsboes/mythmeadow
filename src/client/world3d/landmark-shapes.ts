import type { ShapeBuilder } from "./shape-builder";

type Build = (s: ShapeBuilder) => void;

// A `trunk` has no cap: a flat top, such as water in a well, is a flattened lobe.
const STONE = "#969184", STONE_DARK = "#7f7a6c", STONE_PALE = "#b1a995", WOOD = "#6b4a33", WOOD_PALE = "#a58762", GLOW = "#f1c876", MOSS = "#6f9455";

/** Stacked stones under a small lantern. */
const cairn: Build = (s) => {
    for (const [y, r, hex] of [[0.08, 0.26, "#8e8572"], [0.22, 0.21, STONE], [0.35, 0.16, STONE_PALE], [0.46, 0.12, "#a9a38d"]] as const) {
        s.lobe([0, y, 0], [r, 0.09, r * 0.9], y * 100, 0.3, 1, hex);
    }
    s.box([0, 0.66, 0], [0.16, 0.2, 0.16], "#634f3e");
    s.box([0, 0.66, 0.085], [0.09, 0.12, 0.01], GLOW);
    s.box([0, 0.78, 0], [0.22, 0.03, 0.22], "#74675d", 0, 0.08);
};

/** A stout post with painted bands that record how high the river rose. */
const floodMarker: Build = (s) => {
    s.trunk(1.2, 0.09, 0.08, 8, "#e6dcc4");
    for (const [y, hex] of [[0.3, "#4f86b8"], [0.62, "#4f86b8"], [0.9, "#c9463d"]] as const) s.trunk(0.07, 0.095, 0.094, 8, hex, [0, y, 0]);
    s.box([0, 1.24, 0], [0.22, 0.06, 0.22], WOOD, 0, 0.08);
    s.lobe([0.16, 0.06, 0.1], [0.14, 0.07, 0.11], 3, 0.3, 1, STONE);
};

/** A small roofed shrine with closed doors on a stone step. */
const shrine: Build = (s) => {
    s.box([0, 0.06, 0], [0.7, 0.12, 0.6], STONE);
    s.box([0, 0.42, 0], [0.5, 0.6, 0.4], "#b9a888");
    for (const side of [-1, 1]) s.box([side * 0.11, 0.38, 0.205], [0.2, 0.46, 0.02], "#7a4f3a");
    s.box([0, 0.76, 0], [0.74, 0.08, 0.62], "#8f4a3c", 0, 0.24);
    s.lobe([0.26, 0.2, 0.2], [0.12, 0.1, 0.1], 4, 0.2, 1, MOSS);
};

/** A stone dial on a pedestal, half under moss. */
const sundial: Build = (s) => {
    s.trunk(0.5, 0.16, 0.12, 8, STONE_DARK);
    s.lobe([0, 0.54, 0], [0.3, 0.05, 0.3], 1, 0, 2, STONE_PALE);
    s.box([0, 0.66, 0.02], [0.03, 0.2, 0.22], "#b98a4a", 0, 0.1);
    s.lobe([-0.16, 0.56, 0.1], [0.14, 0.05, 0.12], 2, 0.2, 1, MOSS);
    s.lobe([0.12, 0.1, 0.14], [0.14, 0.09, 0.1], 3, 0.2, 1, MOSS);
};

/** A round stone well under a shingle roof, with a bucket. */
const well: Build = (s) => {
    s.trunk(0.36, 0.34, 0.32, 12, STONE);
    s.lobe([0, 0.3, 0], [0.31, 0.04, 0.31], 1, 0, 2, "#3f7684");
    for (const side of [-1, 1]) s.box([side * 0.3, 0.62, 0], [0.06, 0.9, 0.06], WOOD);
    s.box([0, 1.0, 0], [0.66, 0.05, 0.05], WOOD);
    s.box([0, 1.1, 0], [0.84, 0.06, 0.5], "#9a5a44", 0, 0.2);
    s.trunk(0.12, 0.07, 0.08, 8, WOOD_PALE, [0.06, 0.52, 0]);
};

/** Three dye vats on stepped stone, each a different color. */
const dyeVats: Build = (s) => {
    for (const [i, hex] of ["#b6567a", "#4f86b8", "#d6a53e"].entries()) {
        const x = (i - 1) * 0.3, y = i * 0.1;
        s.box([x, y / 2 + 0.05, 0], [0.3, y + 0.1, 0.5], STONE);
        s.trunk(0.2, 0.12, 0.13, 10, WOOD_PALE, [x, y + 0.1, 0]);
        s.lobe([x, y + 0.29, 0], [0.125, 0.03, 0.125], i, 0, 1, hex);
    }
    s.box([0, 0.8, -0.24], [0.9, 0.04, 0.04], WOOD);
    for (const [x, hex] of [[-0.25, "#b6567a"], [0.05, "#d6a53e"], [0.3, "#4f86b8"]] as const) s.box([x, 0.64, -0.24], [0.18, 0.3, 0.02], hex);
    for (const side of [-1, 1]) s.box([side * 0.44, 0.42, -0.24], [0.05, 0.84, 0.05], WOOD);
};

/** A wooden screw press over a tub, with apples beside it. */
const press: Build = (s) => {
    s.trunk(0.3, 0.3, 0.33, 12, WOOD_PALE);
    for (const side of [-1, 1]) s.box([side * 0.3, 0.5, 0], [0.08, 1.0, 0.08], WOOD);
    s.box([0, 0.98, 0], [0.72, 0.1, 0.12], WOOD);
    s.trunk(0.5, 0.04, 0.04, 6, "#8b8377", [0, 0.44, 0]);
    s.lobe([0, 0.36, 0], [0.31, 0.06, 0.31], 2, 0, 2, WOOD);
    for (const [x, z, hex] of [[0.42, 0.2, "#c9463d"], [0.5, 0.08, "#d9a441"], [0.38, 0.06, "#c9463d"]] as const) s.lobe([x, 0.06, z], [0.06, 0.06, 0.06], x * 50, 0, 1, hex);
};

/** A standing stone with a hollow, in a ring of clover. */
const hollowStone: Build = (s) => {
    s.lobe([0, 0.42, 0], [0.26, 0.46, 0.18], 7, 0.25, 2, STONE);
    s.lobe([0, 0.5, 0.15], [0.1, 0.12, 0.05], 8, 0, 1, "#4c4a43");
    for (let leaf = 0; leaf < 6; leaf++) {
        const a = (leaf / 6) * Math.PI * 2;
        s.lobe([Math.sin(a) * 0.36, 0.04, Math.cos(a) * 0.32], [0.1, 0.035, 0.1], leaf, 0.1, 1, leaf % 2 ? "#6fa857" : "#86bb62");
    }
};

/** A tall post with a crossbar of hanging chimes. */
const chime: Build = (s) => {
    s.box([0, 0.75, 0], [0.08, 1.5, 0.08], WOOD);
    s.box([0, 1.4, 0], [0.7, 0.06, 0.06], WOOD);
    for (const [i, x] of [-0.28, -0.14, 0, 0.14, 0.28].entries()) {
        const length = 0.2 + ((i * 3) % 4) * 0.06;
        s.box([x, 1.36 - length / 2, 0.02], [0.035, length, 0.035], i % 2 ? "#c9b36a" : "#a9c4c8");
    }
    for (const [y, r] of [[0.06, 0.2], [0.16, 0.14]] as const) s.lobe([0, y, 0], [r, 0.07, r], y * 90, 0.3, 1, STONE);
};

/** A lantern post at the head of a boardwalk, with a coil of rope. */
const lanternPost: Build = (s) => {
    s.box([0, 0.6, 0], [0.09, 1.2, 0.09], WOOD);
    s.box([0.14, 1.12, 0], [0.34, 0.05, 0.05], WOOD);
    s.box([0.26, 0.96, 0], [0.13, 0.18, 0.13], GLOW);
    s.box([0.26, 1.07, 0], [0.17, 0.03, 0.17], "#4f4038", 0, 0.06);
    s.lobe([-0.2, 0.05, 0.12], [0.15, 0.06, 0.15], 3, 0, 1, "#b59a6c");
    s.box([0, 0.05, -0.2], [0.7, 0.06, 0.2], WOOD_PALE);
};

/** Two leaning trunks that meet in an arch, wound with briar roses. */
const arch: Build = (s) => {
    for (const side of [-1, 1]) s.trunk(1.2, 0.1, 0.07, 7, "#5a4332", [side * 0.42, 0, 0], [-side * 0.26, 0]);
    s.box([0, 1.2, 0], [0.5, 0.09, 0.1], "#5a4332");
    for (let rose = 0; rose < 9; rose++) {
        const t = rose / 8, x = (t - 0.5) * 0.9, y = 0.35 + Math.sin(t * Math.PI) * 0.92;
        s.lobe([x, y, 0.05], [0.1, 0.09, 0.08], rose, 0.2, 1, rose % 3 === 0 ? "#d9728c" : MOSS);
    }
};

/** A bench behind a rail, where the view opens. */
const overlook: Build = (s) => {
    for (const side of [-1, 1]) {
        s.box([side * 0.42, 0.3, -0.3], [0.07, 0.6, 0.07], WOOD);
        s.box([side * 0.3, 0.14, 0.12], [0.06, 0.28, 0.3], WOOD);
    }
    s.box([0, 0.56, -0.3], [0.94, 0.06, 0.06], WOOD_PALE);
    s.box([0, 0.34, -0.3], [0.94, 0.05, 0.05], WOOD_PALE);
    s.box([0, 0.3, 0.12], [0.74, 0.05, 0.3], WOOD_PALE);
    s.box([0, 0.5, 0.26], [0.74, 0.3, 0.04], WOOD_PALE);
};

/** A tripod of driftwood that holds a fire basket. */
const beacon: Build = (s) => {
    for (let leg = 0; leg < 3; leg++) {
        const a = (leg / 3) * Math.PI * 2;
        s.trunk(1.2, 0.06, 0.04, 6, "#b9aa94", [Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], [-Math.sin(a) * 0.32, -Math.cos(a) * 0.32]);
    }
    s.trunk(0.16, 0.12, 0.17, 8, "#5b5048", [0, 1.14, 0]);
    s.lobe([0, 1.4, 0], [0.13, 0.17, 0.13], 5, 0.25, 1, "#f2a23c");
    s.lobe([0, 1.5, 0], [0.07, 0.11, 0.07], 6, 0.2, 1, GLOW);
};

/**
 * The shape of each landmark, in the order of `regionLandmarks`: Willowbank's flood marker, ferry
 * lookout and bellstone, then the lantern cairn, the shrine, the sundial, the market well, the dye
 * terraces, the juniper cairn, the cider press, the hollow stone, the wind chime, the Suncrest cairn,
 * the boardwalk, the arch, the Frostpeak overlook and the beacon. That list only grows, so an index
 * keeps its shape. A landmark past the end of this list draws as a cairn.
 */
export const landmarkForms: readonly Build[] = [
    floodMarker, overlook, hollowStone, cairn, shrine, sundial, well, dyeVats, cairn, press, hollowStone, chime, cairn, lanternPost, arch, overlook, beacon,
];

export const landmarkShape = (index: number): Build => landmarkForms[index] ?? cairn;
