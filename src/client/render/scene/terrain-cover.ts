import type { Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { districts } from "../../../domain/valley-map";
import { farmArtRandom } from "./farm-scatter";
import { addPlant, type FoliageKind } from "./foliage";
import { ellipse, projectTile, shape, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

/** Art for impassable ground: thicket walls and crags. Both block movement in the domain grid. */

/** One faceted boulder: shaded body, a sunlit west facet, and an optional snow or moss cap. */
function paintBlock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
    random: () => number, snow: boolean) {
    const top: [number, number] = [x + (random() - .5) * w * .3, y - h];
    const left: [number, number] = [x - w, y - h * (.35 + random() * .2)];
    const right: [number, number] = [x + w * (.9 + random() * .2), y - h * (.3 + random() * .25)];
    shape(ctx, [[x - w * 1.05, y], left, [top[0] - w * .35, top[1] + h * .08], top, right, [x + w, y + 1], [x, y + w * .35]], "#696d66");
    shape(ctx, [[x - w * 1.05, y], left, [top[0] - w * .35, top[1] + h * .08], top, [x - w * .05, y + w * .3]], "#979a90");
    shape(ctx, [top, right, [x + w * .55, y - h * .1], [x + w * .1, y - h * .45]], "#5a5f5a");
    const cap = snow ? "#eef2ee" : "#6f8f5cd8";
    shape(ctx, [[top[0] - w * .45, top[1] + h * .2], [top[0] - w * .35, top[1] + h * .08], top,
        [top[0] + w * .4, top[1] + h * .16], [top[0], top[1] + h * .26]], cap);
}

function paintCrag(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number, snow: boolean) {
    const random = farmArtRandom(0xc4a6 + variant * 97);
    ellipse(ctx, x + 4, y + 3, 28, 10, "#26352c5c");
    // Back to front: a tall rear block, then two shorter ones that hide its foot.
    paintBlock(ctx, x + 2 + (random() - .5) * 8, y - 5, 15 + random() * 5, 34 + random() * 16, random, snow);
    paintBlock(ctx, x - 11, y + 1, 11 + random() * 4, 18 + random() * 10, random, snow);
    paintBlock(ctx, x + 12, y + 3, 10 + random() * 4, 14 + random() * 8, random, snow);
    for (let i = 0; i < 4; i++) ellipse(ctx, x - 20 + random() * 40, y + 5 + random() * 3, 2 + random() * 2, 1.2, "#7c7f76");
}

/** A tangle of thorns with a low, fox-sized gap at its heart: passable once a Bramblefox leads. */
function paintBriarGap(state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[],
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
        addPlant(state, ground, layers, [x + dx, z + dz], 17 + random() * 3, "bramble", x * 7 + z * 5 + dx * 10);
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
    const { terrain, size } = districts[state.zone]!;
    const random = farmArtRandom(seed ^ 0x7c1d);
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            const kind = terrain.kind(x, z);
            if (kind === Ground.Thicket) {
                const [cx, cy] = projectTile(state, x + .5, z + .5);
                ellipse(ground, cx, cy, 30, 15, "#2d4433a6");
                ellipse(ground, cx - 6, cy - 2, 18, 8, "#3a5a3f8c", .3);
                const crown = crowns[(x * 7 + z * 3) % crowns.length]!;
                addPlant(state, ground, layers, [x + .32 + random() * .36, z + .32 + random() * .36],
                    46 + random() * 14, crown, x * 31 + z * 17);
                const bush: FoliageKind = random() < .5 ? "bramble" : crowns[(x + z) % crowns.length]!;
                addPlant(state, ground, layers, [x + .1 + random() * .25, z + .65 + random() * .25],
                    bush === "bramble" ? 18 + random() * 4 : 30 + random() * 8, bush, x * 13 + z * 41);
            } else if (kind === Ground.Briar) {
                paintBriarGap(state, ground, layers, x, z, random);
            } else if (kind === Ground.Ford) {
                paintFord(state, ground, x, z, random);
            } else if (kind === Ground.Frost) {
                paintFrostDrift(state, ground, x, z, random);
            } else if (kind === Ground.Mist) {
                paintMistVeil(state, ground, x, z, random);
            } else if (kind === Ground.Rock) {
                const variant = (x * 5 + z * 11) % 6;
                const snow = terrain.level(x, z) >= snowline;
                addScenery(state, layers, [x + .5, z + .5], 32, 54, 32, 12,
                    (ctx, px, py) => paintCrag(ctx, px, py, variant, snow));
            }
        }
        if (z % 4 === 3) yield;
    }
}

/** Lantern posts at route junctions and stair landings, set off the walking line. */
export function routeLanterns(zone: number): Tile[] {
    const region = districts[zone]!;
    const { terrain, size } = region;
    const lanterns: Tile[] = [];
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!region.isPath(x, z) || terrain.is(x, z, "deck")) continue;
        const links = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dx, dz]) => region.isPath(x + dx, z + dz));
        const nearStairs = links.some(([dx, dz]) => terrain.kind(x + dx, z + dz) === Ground.Stairs);
        const junction = links.length >= 3;
        if (!junction && !(nearStairs && terrain.kind(x, z) !== Ground.Stairs)) continue;
        if (lanterns.some(([lx, lz]) => Math.abs(lx - x) + Math.abs(lz - z) < 4)) continue;
        lanterns.push([x + .9, z + .1]);
    }
    return lanterns;
}
