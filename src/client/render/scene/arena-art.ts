import { districtArena } from "../../../domain/district-arenas";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, shape, tileCenter, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

const palette = {
    breather: { ground: "#b3a174", line: "#d9c8a0", stone: "#82886e", flag: "#648a79" },
    signal: { ground: "#9d978b", line: "#dec79b", stone: "#7d7c76", flag: "#bd9055" },
    bramble: { ground: "#8b9c83", line: "#c8c3a1", stone: "#6b7772", flag: "#8e7a92" },
    legendary: { ground: "#907d66", line: "#f4d495", stone: "#685957", flag: "#ab553c" },
    weather: { ground: "#8f9ea3", line: "#d6dfdc", stone: "#6f7d83", flag: "#5f7fa1" },
} as const;

/** Enclose the trial without adding obstacles, draw calls, or collision work at runtime. */
export function addArenaArt(state: SceneState, ctx: CanvasRenderingContext2D, layers: TerrainLayer[]) {
    const venue = districtArena(state.zone);
    if (!venue) return;
    const { tile, rule } = venue;
    const colors = palette[rule];
    const [x, y] = tileCenter(state, tile);
    ellipse(ctx, x, y, 51, 24, "#566b4d8c");
    ellipse(ctx, x, y, 46, 21, colors.stone);
    ellipse(ctx, x, y, 41, 18.8, colors.line);
    ellipse(ctx, x, y, 38, 17, colors.ground);
    const random = farmArtRandom(1039 + venue.mode);
    for (let i = 0; i < 26; i++) {
        const angle = Math.PI * 2 * i / 26, r = .72 + random() * .27;
        const px = x + r * Math.cos(angle) * 43, py = y + r * Math.sin(angle) * 19;
        ellipse(ctx, px, py, 1 + random() * 2.6, .55 + random(), colors.stone, -.29);
    }
    for (const a of [-1, 1]) {
        const [u, v] = projectTile(state, tile[0] + .5 + a * .4, tile[1] + .5 - a * .12);
        ellipse(ctx, u, v, 6, 3, colors.line, .26);
        ellipse(ctx, u, v, 3, 1.5, colors.ground, .26);
    }
    const [tx, tz] = tile;
    for (const [a, b] of [[-.23, .41], [.44, -.30]] as const) {
        addScenery(state, layers, [tx + a, tz + b], 19, 42, 22, 9, (sprite, px, py) => {
            ellipse(sprite, px + 2, py + 1, 7, 3, "#344a446c");
            shape(sprite, [[px - 2, py], [px + 2, py], [px + 1, py - 34], [px - 2, py - 35]], "#704f3d");
            shape(sprite, [[px, py - 32], [px + 17, py - 31], [px + 12, py - 24], [px, py - 21]], colors.flag);
            ellipse(sprite, px, py - 36, 2.7, 2.9, "#dcb57e");
        });
    }
}

/** Distinct solid colours for the corresponding Retro ring tiles. */
export const arenaGroundColor = (rule: keyof typeof palette) => palette[rule].line;