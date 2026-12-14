import { FORAGE_SPOTS, meadowFeatures, regionLandmarks, Zone } from "../../../domain/map";
import { isWillowCourt, isWillowParcel } from "../../../domain/willowbank";
import { type TerrainLayer } from "./scenery";
import type { DistrictTheme } from "./district-themes";
import { addPlant } from "./foliage";
import { farmArtRandom } from "./farm-scatter";
import { paintGladeFeatures } from "./glade-props";
import { createMarkBatch } from "./mark-batch";
import { projectTile, type SceneState } from "./projection";

/** Keep the readable low foliage along banks and routes, never in their center or on interactions. */
export function* addDistrictPlanting(state: SceneState, ctx: CanvasRenderingContext2D, layers: TerrainLayer[], theme: DistrictTheme) {
    const random = farmArtRandom(theme.seed ^ 7177);
    const occupied = new Set([
        ...FORAGE_SPOTS.filter(({ zone }) => zone === state.zone).map(({ tile }) => tile),
        ...regionLandmarks.filter(({ zone }) => zone === state.zone).map(({ tile }) => tile),
    ].map(([x, z]) => x + z * theme.size));
    const marks = createMarkBatch(ctx);
    for (const [i, [x, z, height]] of theme.trees.entries()) {
        occupied.add(Math.floor(x) + Math.floor(z) * theme.size);
        const kind = theme.crowns[i % theme.crowns.length]!;
        addPlant(state, marks, layers, [x, z], height * (kind === "pine" ? 1.05 : .91), kind, theme.seed + i, i);
        if (i % 3 !== 2) continue;
        marks.flush();
        yield;
    }
    marks.flush();
    paintGladeFeatures(state, ctx, layers, meadowFeatures(state.zone));
    for (let z = 0; z < theme.size; z++) {
        for (let x = 0; x < theme.size; x++) {
            if (theme.water(x, z) || theme.path(x, z) || theme.bridge(x, z) || occupied.has(x + z * theme.size)) continue;
            if (state.zone === Zone.Willowbank && (isWillowCourt(x, z) || isWillowParcel(x, z))) continue;
            const [u, v, chance] = [random(), random(), random()];
            const bank = (x > 0 && theme.water(x - 1, z)) || (x < theme.size - 1 && theme.water(x + 1, z)) ||
                (z > 0 && theme.water(x, z - 1)) || (z < theme.size - 1 && theme.water(x, z + 1));
            const patch = .5 + .5 * Math.sin(x * .76 + z * .92) * Math.cos(z * .54);
            if (chance > (bank ? .63 : .23 + patch * .21)) continue;
            const [px, py] = projectTile(state, x + .19 + u * .62, z + .19 + v * .62);
            const height = (bank ? 7 : 4) + patch * 5;
            marks.ellipse(px + 2, py + 1, 4 + patch * 4, 1.8 + patch * 1.5, "#39574870", .22);
            for (const [dx, lean, power] of [[-4, -4, .63], [-2, -2, .83], [0, 1, 1], [2, 3, .70], [4, 5, .48]] as const) {
                const dy = height * power * (.86 + random() * .28);
                marks.shape([[px + dx - 1, py], [px + dx - .5, py - dy * .55], [px + lean, py - dy],
                    [px + dx + 1.3, py - dy * .49], [px + dx + 1, py + .4]],
                dx < 0 ? "#506e4c" : dx > 1 ? "#adc080" : "#77935d");
                if (bank && dx === 0 && patch > .6) marks.ellipse(px + lean, py - dy * .88, 1.65, 3.05, "#8a694f", .12);
            }
            if (chance < (patch > .52 && !bank ? .28 : .17) && (!bank || patch < .42)) {
                for (let i = 0; i < 5; i++) {
                    const dx = i * 2.3 - 4.6, dy = random() * 5;
                    const color = theme.flowers[i % theme.flowers.length]!;
                    marks.ellipse(px + dx - 1, py - 3 - dy, 1.45, 1.5, color);
                    marks.ellipse(px + dx + .7, py - 3.7 - dy, 1.25, 1.2, color);
                    marks.ellipse(px + dx, py - 3.25 - dy, .78, .55, "#8d6d57");
                }
            }
        }
        if (z % 3 !== 2) continue;
        marks.flush();
        yield;
    }
    marks.flush();
}
