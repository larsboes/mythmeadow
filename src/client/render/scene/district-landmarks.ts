import {
    MISTWOOD_LANDMARKS, REACH_LANDMARKS, regionLandmarks, RIVER_DYE_TERRACES, TRAIL_LANDMARKS, type Tile,
} from "../../../domain/map";
import { ellipse, shape, tileCenter, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

type Painter = (ctx: CanvasRenderingContext2D, x: number, y: number) => void;

const floodMarker: Painter = (ctx, x, y) => {
    ellipse(ctx, x + 2, y + 1, 22, 9, "#425e4d70");
    shape(ctx, [[x - 9, y + 1], [x - 6, y - 36], [x + 2, y - 43], [x + 7, y - 37], [x + 8, y]], "#77634e");
    shape(ctx, [[x - 6, y + 1], [x - 4, y - 36], [x + 1, y - 40], [x + 2, y]], "#ae9873");
    for (const [i, h] of [17, 24, 33].entries()) {
        shape(ctx, [[x - 4, y - h], [x + 6, y - h - 1], [x + 5, y - h - 3], [x - 4, y - h - 2]], i === 2 ? "#edc180" : "#594c41");
    }
    for (const dx of [-12, -6, 8, 14]) ellipse(ctx, x + dx, y + 2 - Math.abs(dx) % 4, 4.6, 2.6, "#9b9879", .17);
};

const cairn: Painter = (ctx, x, y) => {
    ellipse(ctx, x + 4, y + 1, 23, 9, "#42524b7a");
    for (const [h, radius, tone] of [[0, 15, "#8e8572"], [6, 13, "#969184"], [12, 10, "#b1a995"], [18, 8, "#a9a38d"]] as const) {
        shape(ctx, [[x - radius, y - h + 1], [x - radius * .7, y - h - 5], [x + radius * .39, y - h - 8],
            [x + radius, y - h - 3], [x + radius * .79, y - h + 1.4]], tone);
        shape(ctx, [[x - radius, y - h + 1], [x + radius * .79, y - h + 1.4], [x + radius, y - h - 3],
            [x + radius * .45, y - h - 1], [x - radius * .65, y - h - 2]], "#514f48b3");
    }
    ctx.fillStyle = "#634f3e"; ctx.fillRect(x - 6, y - 39, 12, 15);
    ctx.fillStyle = "#e9b875"; ctx.fillRect(x - 3.5, y - 36, 7, 9);
    shape(ctx, [[x - 8, y - 38], [x, y - 45], [x + 8, y - 38]], "#74675d");
};

const well: Painter = (ctx, x, y) => {
    ellipse(ctx, x + 4, y + 1, 28, 10, "#3f534875");
    ellipse(ctx, x, y - 3, 20, 9, "#82796f");
    ctx.fillStyle = "#9b9182"; ctx.fillRect(x - 20, y - 13, 40, 10);
    ellipse(ctx, x, y - 13, 20, 8, "#b3a892");
    ellipse(ctx, x, y - 13, 15, 5.5, "#586661");
    ellipse(ctx, x + .8, y - 11.6, 12, 3.6, "#638689");
    ellipse(ctx, x - 3, y - 12.5, 6, .75, "#abc4b4");
    for (const dx of [-19, 15]) {
        ctx.fillStyle = "#63534b"; ctx.fillRect(x + dx, y - 37, 4, 26);
    }
    shape(ctx, [[x - 24, y - 34], [x - 8, y - 49], [x + 16, y - 45], [x + 25, y - 31], [x - 8, y - 31]], "#626c69");
    shape(ctx, [[x - 24, y - 34], [x - 8, y - 49], [x + 16, y - 45], [x - 4, y - 34]], "#8f8c77");
    ctx.fillStyle = "#826a51"; ctx.fillRect(x - 3, y - 33, 1, 21);
};

const sundial: Painter = (ctx, x, y) => {
    ellipse(ctx, x + 7, y + 1, 22, 8, "#3d514a75");
    ellipse(ctx, x, y - 2, 17, 7, "#797970");
    shape(ctx, [[x - 9, y - 2], [x - 6, y - 18], [x + 6, y - 18], [x + 9, y - 2]], "#9c9d8b");
    ellipse(ctx, x, y - 18, 15, 7, "#775d45", .08);
    ellipse(ctx, x, y - 20, 14, 6.1, "#b59a62", .08);
    ellipse(ctx, x, y - 20, 10, 4.6, "#ccbb80", .08);
    shape(ctx, [[x - 2, y - 19], [x + 3, y - 20], [x + 2, y - 29]], "#79634c");
    ellipse(ctx, x + 4, y - 19, 5, .8, "#725b4f70", .16);
};

const makers = new Map<Tile, Painter>([
    [TRAIL_LANDMARKS[0].tile, floodMarker],
    [REACH_LANDMARKS[0].tile, cairn],
    [MISTWOOD_LANDMARKS[0].tile, sundial],
    [MISTWOOD_LANDMARKS[1].tile, well],
    [RIVER_DYE_TERRACES.tile, (ctx, x, y) => {
        for (const [dx, dy, shade] of [[-13, -5, "#455f72"], [9, -4, "#617d81"], [0, 5, "#527d85"]] as const) {
            ellipse(ctx, x + dx + 2, y + dy, 13, 6.3, "#786e5f", .05);
            ellipse(ctx, x + dx, y + dy - 3, 12, 5.1, "#b0a087", .05);
            ellipse(ctx, x + dx, y + dy - 3, 9, 3.8, shade, .05);
            ellipse(ctx, x + dx - 3, y + dy - 4, 3.6, .74, "#adc3b78c", .08);
        }
    }],
]);

const standingStone: Painter = (ctx, x, y) => {
    ellipse(ctx, x + 3, y + 1, 23, 8, "#425e4d70");
    ellipse(ctx, x, y - 1, 18, 6.5, "#758176");
    shape(ctx, [[x - 14, y - 1], [x - 10, y - 26], [x + 3, y - 33], [x + 12, y - 18], [x + 13, y]], "#8b9c8b");
    shape(ctx, [[x - 14, y - 1], [x - 10, y - 26], [x + 3, y - 33], [x - 4, y - 19], [x - 5, y]], "#a9b094");
    shape(ctx, [[x - 6, y - 22], [x + 4, y - 24], [x + 4, y - 21], [x - 6, y - 19]], "#596b61");
    ellipse(ctx, x - 6, y - 4, 6, 2.3, "#5c7b59", .12);
};

/** The geometry never changes; discovery gets its own small overlay so it doesn't rerasterize the monument. */
export function addDistrictLandmarks(state: SceneState, layers: TerrainLayer[]) {
    for (const [index, landmark] of regionLandmarks.entries()) {
        if (landmark.zone !== state.zone) continue;
        const { tile: [x, z] } = landmark;
        addScenery(state, layers, [x + .5, z + .5], 29, 57, 33, 12, makers.get(landmark.tile) ?? standingStone);
        const [px, py] = tileCenter(state, landmark.tile);
        layers.push({ tile: [x + .5, z + .5], depth: x + z + 1.01,
            revision: () => state.discovered & (1 << index),
            paint: () => {
                if (!(state.discovered & (1 << index))) return;
                ellipse(state.context, px, py - 49, 6, 6, "#ffe49c20");
                ellipse(state.context, px, py - 49, 2.5, 2.5, "#f4db96");
            },
        });
    }
}
