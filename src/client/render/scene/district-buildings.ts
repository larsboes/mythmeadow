import type { Tile } from "../../../domain/map";
import { ellipse, shape, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

export function addLanternPosts(state: SceneState, layers: TerrainLayer[], tiles: readonly Tile[]) {
    for (const [tx, tz] of tiles) {
        addScenery(state, layers, [tx, tz], 13, 44, 15, 10, (ctx, x, y) => {
            ellipse(ctx, x + 4, y, 10, 4, "#39433879", .16);
            shape(ctx, [[x - 3, y], [x + 3, y], [x + 1.3, y - 38], [x - 2, y - 37]], "#5e4a3d");
            shape(ctx, [[x - 2, y - 32], [x + 11, y - 31], [x + 11, y - 34], [x - 2, y - 34]], "#917555");
            ellipse(ctx, x + 6.2, y - 22.8, 8, 9, "#d19d574d");
            ctx.fillStyle = "#494742"; ctx.fillRect(x + 2, y - 29, 8, 12);
            ctx.fillStyle = "#f0cd85"; ctx.fillRect(x + 3.5, y - 27, 4, 8);
            shape(ctx, [[x, y - 28], [x + 6, y - 34], [x + 12, y - 28]], "#726658");
        });
    }
}
