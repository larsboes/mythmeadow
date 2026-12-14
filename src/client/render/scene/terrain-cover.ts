import type { Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { districts } from "../../../domain/valley-map";
import { paintCrag } from "./crags";
import { farmArtRandom } from "./farm-scatter";
import { addPlant, type FoliageKind } from "./foliage";
import { createMarkBatch, type MarkBatch } from "./mark-batch";
import { ellipse, projectTile, shape, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

/** Art for impassable ground: thicket walls and crags. Both block movement in the domain grid. */

/** A tangle of thorns with a low, fox-sized gap at its heart: passable once a Bramblefox leads. */
function paintBriarGap(state: SceneState, ground: CanvasRenderingContext2D, shadows: MarkBatch, layers: TerrainLayer[],
    x: number, z: number, random: () => number) {
    const [cx, cy] = projectTile(state, x + .5, z + .5);
    ellipse(ground, cx, cy, 26, 12, "#3b4a2fa0");
    ellipse(ground, cx, cy + 1, 9, 4, "#8a7a52b0");
    ground.lineCap = "round";
    for (let i = 0; i < 9; i++) {
        const a = random() * Math.PI * 2, r = 8 + random() * 14;
        ground.beginPath();
        ground.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .5);
        ground.quadraticCurveTo(cx + (random() - .5) * 10, cy - 8 - random() * 8, cx + Math.cos(a + 1.4) * r, cy + Math.sin(a + 1.4) * r * .5);
        ground.strokeStyle = i % 2 ? "#5b4632" : "#6e5a3b";
        ground.lineWidth = 1.4;
        ground.stroke();
    }
    for (const [dx, dz] of [[.18, .3], [.78, .6]] as const) {
        addPlant(state, shadows, layers, [x + dx, z + dz], 17 + random() * 3, "bramble", x * 7 + z * 5 + dx * 10);
    }
}

/** Flat stepping stones across shallow water, with reeds at the ends. */
function paintFord(state: SceneState, ground: CanvasRenderingContext2D, x: number, z: number, random: () => number) {
    for (const t of [.2, .5, .8]) {
        const [px, py] = projectTile(state, x + .5 + (random() - .5) * .2, z + t);
        ellipse(ground, px + 1, py + 1.5, 6, 2.8, "#28423f70");
        ellipse(ground, px, py, 6, 2.8, "#a6a596");
        ellipse(ground, px - 1, py - .6, 3.6, 1.4, "#c8c6b6");
    }
    for (const side of [-1, 1]) {
        const [px, py] = projectTile(state, x + .5 + side * .38, z + .5);
        for (let i = 0; i < 3; i++) {
            ground.beginPath();
            ground.moveTo(px + i * 1.6, py);
            ground.lineTo(px + i * 1.6 + (random() - .5) * 2, py - 9 - random() * 5);
            ground.strokeStyle = "#7d9658";
            ground.lineWidth = 1;
            ground.stroke();
        }
    }
}

/** Crystalline alpine ice drift: melted by a Cindernewt companion. */
function paintFrostDrift(state: SceneState, ground: CanvasRenderingContext2D, x: number, z: number, random: () => number) {
    const [cx, cy] = projectTile(state, x + .5, z + .5);
    ellipse(ground, cx, cy + 2, 26, 11, "#6b93a866");
    ellipse(ground, cx, cy, 22, 9, "#cce4efcc");
    for (let i = 0; i < 4; i++) {
        const dx = (i - 1.5) * 9 + (random() - .5) * 3;
        const h = 10 + random() * 12;
        shape(ground, [[cx + dx - 5, cy + 2], [cx + dx, cy - h], [cx + dx + 5, cy + 2]], i % 2 ? "#e4f4fa" : "#9ec6db");
        shape(ground, [[cx + dx, cy - h], [cx + dx + 5, cy + 2], [cx + dx + 1, cy + 2]], "#78a4bd");
    }
}

/** Swirling twilight mist veil: parted by a Glowmoth companion. */
function paintMistVeil(state: SceneState, ground: CanvasRenderingContext2D, x: number, z: number, random: () => number) {
    const [cx, cy] = projectTile(state, x + .5, z + .5);
    ellipse(ground, cx, cy + 1, 28, 13, "#49587058");
    for (let i = 0; i < 5; i++) {
        const dx = (random() - .5) * 26;
        const dy = -4 - random() * 12;
        ellipse(ground, cx + dx, cy + dy, 12 + random() * 8, 6 + random() * 4, i % 2 ? "#c7d4e855" : "#9eb3cc48");
    }
    ellipse(ground, cx, cy - 6, 4, 4, "#f4e6a8aa");
}

/**
 * Paint thickets as close-set trees over dark undergrowth, and crags as stone spires.
 * `snowline` caps crags at or above that level.
 */
export function* addTerrainCover(state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[],
    crowns: readonly FoliageKind[], seed: number, snowline = Infinity) {
    const zone = state.zone;
    const { terrain, size } = districts[zone]!;
    const random = farmArtRandom(seed ^ 0x7c1d);
    // Undergrowth and plant shadows of the same color fill together; one-off ground art paints at once.
    const marks = createMarkBatch(ground);
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            const kind = terrain.kind(x, z);
            if (kind === Ground.Thicket) {
                const [cx, cy] = projectTile(state, x + .5, z + .5);
                marks.ellipse(cx, cy, 30, 15, "#2d4433a6");
                marks.ellipse(cx - 6, cy - 2, 18, 8, "#3a5a3f8c", .3);
                const crown = crowns[(x * 7 + z * 3) % crowns.length]!;
                addPlant(state, marks, layers, [x + .32 + random() * .36, z + .32 + random() * .36],
                    46 + random() * 14, crown, x * 31 + z * 17);
                const bush: FoliageKind = random() < .5 ? "bramble" : crowns[(x + z) % crowns.length]!;
                addPlant(state, marks, layers, [x + .1 + random() * .25, z + .65 + random() * .25],
                    bush === "bramble" ? 18 + random() * 4 : 30 + random() * 8, bush, x * 13 + z * 41);
            } else if (kind === Ground.Briar) {
                paintBriarGap(state, ground, marks, layers, x, z, random);
            } else if (kind === Ground.Ford) {
                paintFord(state, ground, x, z, random);
            } else if (kind === Ground.Frost) {
                paintFrostDrift(state, ground, x, z, random);
            } else if (kind === Ground.Mist) {
                paintMistVeil(state, ground, x, z, random);
            } else if (kind === Ground.Rock) {
                const snow = terrain.level(x, z) >= snowline;
                const connected = terrain.kind(x - 1, z) === Ground.Rock || terrain.kind(x + 1, z) === Ground.Rock ||
                    terrain.kind(x, z - 1) === Ground.Rock || terrain.kind(x, z + 1) === Ground.Rock;
                const stoneSeed = seed + x * 733 + z * 1931;
                addScenery(state, layers, [x + .5, z + .5], 40, 60, 40, 16,
                    (ctx, px, py) => paintCrag(ctx, px, py, zone, stoneSeed, snow, connected));
            }
        }
        if (z % 4 !== 3) continue;
        marks.flush();
        yield;
    }
    marks.flush();
}

/** Lantern posts at route junctions and stair landings, set off the walking line and never on bridges. */
export function routeLanterns(zone: number): Tile[] {
    const region = districts[zone]!;
    const { terrain, size } = region;
    const lanterns: Tile[] = [];
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!region.isPath(x, z) || terrain.is(x, z, "deck")) continue;
        if (terrain.is(x + 1, z, "deck") || terrain.is(x, z - 1, "deck")) continue;
        const links = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dx, dz]) => region.isPath(x + dx, z + dz));
        const nearStairs = links.some(([dx, dz]) => terrain.kind(x + dx, z + dz) === Ground.Stairs);
        const junction = links.length >= 3;
        if (!junction && !(nearStairs && terrain.kind(x, z) !== Ground.Stairs)) continue;
        if (lanterns.some(([lx, lz]) => Math.abs(lx - x) + Math.abs(lz - z) < 4)) continue;
        lanterns.push([x + .9, z + .1]);
    }
    return lanterns;
}
