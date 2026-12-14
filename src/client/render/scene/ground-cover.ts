import type { RasterContext } from "../sprite-pixels";
import { FORAGE_SPOTS, regionLandmarks } from "../../../domain/map";
import { clumps, isNear, isRocky } from "../../../domain/terrain/analysis";
import { Ground } from "../../../domain/terrain/ground";
import type { DistrictTheme } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { createMarkBatch, type MarkBatch } from "./mark-batch";
import { projectTile, type Projector } from "./projection";

/**
 * Low ground cover baked into the terrain image: no sprites, no collision. Biome plants grow in
 * cellular-automaton clumps; context wins over biome, so reeds line water, ferns and mushrooms
 * gather at forest edges, scree sits at the foot of cliffs, and dune grass holds the sand.
 */
export type CoverKind = "clover" | "tallgrass" | "fern" | "moss" | "mushrooms" | "heather" | "alpine" | "reeds"
    | "dunegrass" | "shells" | "scree" | "wildflowers" | "leaf_litter";

/** Small marks go to `marks`; strokes and stems paint on `ctx` immediately, under that batch. */
type Painter = (ctx: RasterContext, marks: MarkBatch, x: number, y: number, random: () => number) => void;

const blades = (marks: MarkBatch, x: number, y: number, random: () => number, colors: readonly string[], height: number) => {
    for (let i = 0; i < 5; i++) {
        const dx = (i - 2) * 1.6 + (random() - .5), h = height * (.6 + random() * .5), lean = (random() - .5) * 4;
        marks.shape([[x + dx - .9, y], [x + dx + lean, y - h], [x + dx + .9, y]], colors[i % colors.length]!);
    }
};

const painters: Readonly<Record<CoverKind, Painter>> = {
    clover(ctx, marks, x, y, random) {
        for (let i = 0; i < 4; i++) {
            const px = x + (random() - .5) * 10, py = y + (random() - .5) * 4;
            for (const [dx, dy] of [[-1.3, 0], [1.3, 0], [0, -1.2]] as const) marks.ellipse(px + dx, py + dy, 1.5, 1.1, "#5f8f4f");
            if (random() < .3) marks.ellipse(px, py - 2.6, 1.2, 1.2, random() < .5 ? "#f4eedd" : "#e7b6c8");
        }
    },
    tallgrass(ctx, marks, x, y, random) {
        // Lush, darker-emerald wild grass bed (clear visual contrast against short meadow lawn).
        marks.ellipse(x, y + 1.5, 13 + random() * 4, 5.2 + random() * 1.4, "#385a3a66");
        blades(marks, x - 4, y + 1, random, ["#3e6943", "#52824c", "#74a159"], 13);
        blades(marks, x + 4, y + 2, random, ["#477547", "#679654", "#8bb567"], 15);
        blades(marks, x, y - 1, random, ["#54844e", "#7aa65d", "#9ec173"], 12);
    },
    fern(ctx, marks, x, y, random) {
        for (const [rot, color] of [[-.7, "#3f6b45"], [.7, "#4f7d4c"], [-.25, "#5f8f55"], [.25, "#6e9d5c"]] as const) {
            marks.ellipse(x + rot * 7, y - 3 - random(), 6, 2, color, rot);
        }
    },
    moss(ctx, marks, x, y, random) {
        marks.ellipse(x, y, 7 + random() * 4, 2.6, "#4f7448a8");
        for (let i = 0; i < 4; i++) marks.ellipse(x + (random() - .5) * 10, y + (random() - .5) * 3, 1, .8, "#a9c784");
    },
    mushrooms(ctx, marks, x, y, random) {
        for (let i = 0; i < 2 + Math.floor(random() * 2); i++) {
            const px = x + (random() - .5) * 9, py = y + (random() - .5) * 3, cap = random() < .5 ? "#c9674f" : "#d8b48a";
            ctx.fillStyle = "#efe4cf";
            ctx.fillRect(px - .6, py - 3.5, 1.2, 3.5);
            marks.ellipse(px, py - 3.8, 2.6, 1.5, cap);
            if (cap === "#c9674f") marks.ellipse(px - .7, py - 4.2, .5, .4, "#f7efe2");
        }
    },
    heather(ctx, marks, x, y, random) {
        marks.ellipse(x, y - 1.5, 7, 3.4, "#6f6a4c");
        for (let i = 0; i < 9; i++) marks.ellipse(x + (random() - .5) * 12, y - 2 - random() * 3, 1.1, 1.1, random() < .5 ? "#b07ab0" : "#9a6aa6");
    },
    alpine(ctx, marks, x, y, random) {
        for (let i = 0; i < 4; i++) {
            const px = x + (random() - .5) * 12, py = y + (random() - .5) * 4;
            ctx.fillStyle = "#5d7a55";
            ctx.fillRect(px - .4, py - 3, .8, 3);
            marks.ellipse(px, py - 3.4, 1.4, 1.3, random() < .5 ? "#f3f5f6" : "#8fa9d8");
        }
    },
    reeds(ctx, marks, x, y, random) {
        for (let i = 0; i < 4; i++) {
            const px = x + (i - 1.5) * 2.4 + (random() - .5), h = 9 + random() * 6;
            ctx.strokeStyle = i % 2 ? "#6f8a4f" : "#88a35e";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(px, y);
            ctx.lineTo(px + (random() - .5) * 2, y - h);
            ctx.stroke();
            if (random() < .6) marks.ellipse(px, y - h + 1.5, .9, 2.2, "#7a5537");
        }
    },
    dunegrass(ctx, marks, x, y, random) {
        blades(marks, x, y, random, ["#a6a66a", "#c2bd80", "#8c9258"], 8);
    },
    shells(ctx, marks, x, y, random) {
        for (let i = 0; i < 3; i++) {
            marks.ellipse(x + (random() - .5) * 12, y + (random() - .5) * 4, 1.4, 1, random() < .5 ? "#f7efe0" : "#e8c6b6", random());
        }
    },
    scree(ctx, marks, x, y, random) {
        for (let i = 0; i < 5; i++) {
            const px = x + (random() - .5) * 14, py = y + (random() - .5) * 5, r = 1 + random() * 2.2;
            marks.ellipse(px + .6, py + .6, r, r * .6, "#3f463f55");
            marks.ellipse(px, py, r, r * .65, random() < .5 ? "#9a9b90" : "#7f8279");
        }
    },
    wildflowers(ctx, marks, x, y, random) {
        blades(marks, x, y, random, ["#6b8e53", "#88a764", "#5a7c48"], 7);
        const petals = ["#f6e28e", "#f7f1de", "#e7b2c6", "#c6b5e2"];
        for (let i = 0; i < 5; i++) {
            const px = x + (random() - .5) * 13, py = y - 2 - random() * 5;
            marks.ellipse(px, py, 1.5, 1.3, petals[Math.floor(random() * petals.length)]!);
        }
    },
    leaf_litter(ctx, marks, x, y, random) {
        const colors = ["#b87c4b99", "#cfa15c99", "#8c5f3f88", "#6d845288"];
        for (let i = 0; i < 5; i++) {
            const px = x + (random() - .5) * 14, py = y + (random() - .5) * 5;
            marks.ellipse(px, py, 1.8 + random(), .9 + random() * .5, colors[i % colors.length]!, random() * 2);
        }
    },
};

/** The cover a tile gets, or undefined for bare ground. Context comes before the biome clumps. */
function coverFor(theme: DistrictTheme, x: number, z: number, primary: Uint8Array, secondary: Uint8Array): CoverKind | undefined {
    const { terrain, size, origin: [ox, oz] } = theme.region;
    const kind = terrain.kind(x, z);
    if (kind === Ground.Sand) {
        if (isNear(terrain, x, z, Ground.Water)) return (x * 3 + z) % 4 === 0 ? "shells" : undefined;
        return primary[x + z * size] ? "dunegrass" : undefined;
    }
    if (kind !== Ground.Grass) return;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => terrain.kind(x + dx!, z + dz!) === Ground.Water)) return "reeds";
    if (isRocky(terrain, x, z)) return "scree";
    if (isNear(terrain, x, z, Ground.Thicket)) return (x + z) % 3 === 0 ? "mushrooms" : (x + z) % 3 === 1 ? "fern" : "leaf_litter";
    const cover = theme.cover ?? ["tallgrass", "clover"];
    if (primary[x + z * size]) return cover[0];
    if (secondary[x + z * size]) return cover[1] ?? cover[0];
    // World-seeded wildflower & clover drifts so open meadows never look bare and seams blend naturally.
    const wx = ox + x, wz = oz + z;
    const hash = Math.abs(Math.imul(wx * 73856093 ^ wz * 19349663, 2654435761)) % 100;
    if (hash < 22) return "wildflowers";
    if (hash < 38) return cover[0];
}

/** Paint the district's ground cover, a few rows per slice. */
export function* paintGroundCover(state: Projector, ctx: RasterContext, theme: DistrictTheme) {
    const { size } = theme.region;
    const primary = clumps(size, theme.seed ^ 0xc07e2, .47);
    const secondary = clumps(size, theme.seed ^ 0x5ec0d, .44);
    const keep = new Set([...FORAGE_SPOTS, ...regionLandmarks].filter(({ zone }) => zone === state.zone)
        .map(({ tile: [x, z] }) => x + z * size));
    const random = farmArtRandom(theme.seed ^ 0xc0fe);
    const marks = createMarkBatch(ctx);
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            const kind = keep.has(x + z * size) ? undefined : coverFor(theme, x, z, primary, secondary);
            if (!kind) continue;
            const count = kind === "reeds" || kind === "scree" ? 2 : 1 + Math.floor(random() * 2);
            for (let i = 0; i < count; i++) {
                const [px, py] = projectTile(state, x + .2 + random() * .6, z + .2 + random() * .6);
                painters[kind](ctx, marks, px, py, random);
            }
        }
        if (z % 6 !== 5) continue;
        marks.flush();
        yield;
    }
    marks.flush();
}
