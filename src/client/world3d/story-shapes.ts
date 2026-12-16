import type { ShapeBuilder } from "./shape-builder";

/**
 * The farm chapter's offering stone and story marks, as the 2D view paints them in `props.ts` and `farm-details.ts`.
 * Each draws in world units with its origin on the ground at the tile center; `prop-shapes.ts` builds
 * them. A mark that runs along a channel lies along x, and `live.ts` turns it for a channel along z.
 */
type Build = (shape: ShapeBuilder) => void;

/** A flat patch on the ground: a squashed lobe barely above it. */
function patch(s: ShapeBuilder, x: number, z: number, rx: number, rz: number, hex: string, y = 0.012, seed = 1) {
    s.lobe([x, y, z], [rx, 0.012, rz], seed, 0.12, 1, hex);
}

/** Three blades of new growth. */
function shoot(s: ShapeBuilder, x: number, z: number, height: number, base = 0) {
    for (const [dx, lean] of [[-0.025, -0.02], [0, 0.01], [0.025, 0.025]] as const) s.trunk(height * (1 - Math.abs(dx) * 6), 0.014, 0.003, 4, "#a6c871", [x + dx, base, z], [lean, 0]);
}

/** A rounded stone, wet when it sits by water. */
function stone(s: ShapeBuilder, x: number, z: number, size: number, wet: boolean, seed: number, base = 0) {
    s.lobe([x, base + size * 0.3, z], [size, size * 0.55, size * 0.8], seed, 0.3, 1, wet ? "#4a6662" : "#9e8d70");
}

/** One small footprint with three toes, pointing along +x. */
function print(s: ShapeBuilder, x: number, z: number, hex: string) {
    patch(s, x, z, 0.06, 0.04, hex, 0.014);
    for (const dz of [-0.035, 0, 0.035]) patch(s, x + 0.07, z + dz, 0.018, 0.014, hex, 0.016, 2);
}

/** The top of a garden bed's furrows (`soil` in `prop-shapes.ts`). A mark on a bed lies on it. */
const BED_TOP = 0.11;

/**
 * A fed channel `base` above the ground: a thin run of water across the tile with a glint on it, and wet
 * stones and fresh shoots on both banks. On a garden bed it lies over the furrows and darkens the
 * watered soil along its north side, as the 2D view paints the farm channel.
 */
const fedChannel = (base: number, headland: boolean): Build => (s) => {
    s.box([0, base + 0.01, 0], [1, 0.02, 0.42], "#5e5a44");
    s.box([0, base + 0.02, 0], [1, 0.02, 0.32], "#5f98a6");
    s.box([-0.08, base + 0.031, -0.04], [0.5, 0.002, 0.025], "#a9d2cf");
    for (const [side, x] of [[-1, -0.24], [1, 0.18]] as const) {
        stone(s, x, side * 0.27, 0.07, true, 5 + side, base);
        shoot(s, x + 0.14, side * 0.27, 0.14, base);
    }
    if (!headland) return;
    patch(s, 0.1, -0.36, 0.36, 0.08, "#664f3b", base + 0.005);
    for (const x of [-0.2, 0.05, 0.3]) shoot(s, x, -0.4, 0.1, base);
};

/** Iona's delivery sign beside the fed beds: a post under a pale board. */
const deliverySign: Build = (s) => {
    s.box([0, 0.3, 0], [0.06, 0.6, 0.06], "#635239");
    s.box([0, 0.62, 0.03], [0.5, 0.2, 0.04], "#e9bd72");
    s.box([0, 0.69, 0.052], [0.42, 0.02, 0.005], "#f6dca2");
};

/** Three wet prints across the tile, as the creature left them. */
const tracks: Build = (s) => {
    for (const [x, z] of [[-0.3, -0.16], [0, 0], [0.26, 0.16]] as const) print(s, x, z, "#466f69");
};

/** The trodden bank where Reedwake made a way across. */
const crossingBank: Build = (s) => {
    patch(s, 0, 0, 0.46, 0.2, "#9b8657");
    patch(s, 0.05, 0, 0.34, 0.07, "#cab377", 0.02, 3);
};

/** Stepping stones through the creek from the trodden bank. Their tops stand just out of the water. */
const crossingStones: Build = (s) => {
    for (const [i, x] of [-0.32, 0, 0.3].entries()) s.lobe([x, 0.24, (i - 1) * 0.06], [0.16, 0.13, 0.14], 30 + i, 0.2, 1, i % 2 ? "#a39777" : "#b8ab8a");
};

/** The dry bed after Rainmantle watered it: damp soil over the furrows and three sprouts. */
const wateredBed: Build = (s) => {
    patch(s, 0, 0, 0.4, 0.32, "#568887", BED_TOP);
    for (const x of [-0.22, 0, 0.22]) {
        s.trunk(0.12, 0.015, 0.01, 5, "#5f8f4f", [x, BED_TOP, 0]);
        s.lobe([x - 0.04, BED_TOP + 0.13, 0], [0.05, 0.02, 0.03], 1, 0, 1, "#abd17d");
        s.lobe([x + 0.04, BED_TOP + 0.14, 0], [0.05, 0.02, 0.03], 2, 0, 1, "#abd17d");
    }
};

/** The low offering stone by the sluice. */
const offeringStone: Build = (s) => {
    s.lobe([0, 0.1, 0], [0.3, 0.14, 0.24], 9, 0.25, 1, "#a7a59a");
    s.lobe([0.05, 0.22, 0], [0.16, 0.05, 0.14], 11, 0.2, 1, "#b9b6a8");
};

/** The offering stone with the golden crop on it, while the chapter waits for the creature. */
const offeringStoneFed: Build = (s) => {
    offeringStone(s);
    s.lobe([0.03, 0.33, 0], [0.08, 0.08, 0.08], 12, 0.1, 1, "#e5ad46");
    s.lobe([0.01, 0.37, 0.02], [0.03, 0.03, 0.03], 13, 0, 1, "#ffe6a0");
};

export const storyMarkBuilds = {
    "offering-stone": offeringStone,
    "fed-channel": fedChannel(0, false),
    "fed-bed": fedChannel(BED_TOP, true),
    "delivery-sign": deliverySign,
    tracks,
    "crossing-bank": crossingBank,
    "crossing-stones": crossingStones,
    "watered-bed": wateredBed,
    "offering-stone-fed": offeringStoneFed,
} as const satisfies Record<string, Build>;
