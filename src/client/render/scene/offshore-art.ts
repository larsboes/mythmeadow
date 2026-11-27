import { SHELLBANK_FORAGE } from "../../../domain/regions/shellbank";
import { districts } from "../../../domain/valley-map";
import { Ground } from "../../../domain/terrain/ground";
import { ellipse, shape, tileCenter, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

/** Chalky shells and a pale pearl distinguish the island's forage from inland herbs. */
export function paintPearlOyster(state: SceneState) {
    const ctx = state.context;
    const [x, y] = tileCenter(state, SHELLBANK_FORAGE);
    ellipse(ctx, x, y + 2, 12, 4, "#5b655a78");
    ellipse(ctx, x - 6, y - 1, 6, 3.2, "#9f8e81", -.36);
    ellipse(ctx, x + 3, y - 2, 9, 4.6, "#c5b09e", .3);
    ellipse(ctx, x + 2, y - 5, 7.8, 3.6, "#f2dac1", -.21);
    ellipse(ctx, x + 3, y - 5, 3.5, 2.7, "#fcf3e1");
    ellipse(ctx, x + 2, y - 6, 1.3, 1, "#fff");
}

/** Floats mark the navigable line without changing the shoreline or covering the entry. */
export function addChannelBuoys(state: SceneState, layers: TerrainLayer[]) {
    const { size, terrain } = districts[state.zone]!;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (terrain.kind(x, z) !== Ground.Wake) continue;
        addScenery(state, layers, [x + .74, z + .28], 12, 19, 12, 7, (ctx, px, py) => {
            ellipse(ctx, px, py + 2, 9, 3, "#ddf3e091");
            ellipse(ctx, px, py, 5.5, 3, "#364d57");
            shape(ctx, [[px - 4, py - 1], [px + 4, py - 1], [px + 2, py - 10], [px - 2, py - 10]], "#e9ab5e");
            ellipse(ctx, px, py - 11, 3, 2, "#fff0b3");
        });
    }
}
