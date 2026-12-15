import { Zone } from "../../../domain/map";
import { districts } from "../../../domain/valley-map";
import { drawingCanvas } from "../canvas";
import { sceneMeasure, traceScene } from "../../scene-performance";
import { districtRock } from "./district-themes";
import { districtCanvasSize, OX, OY, projectWorld, type SceneState } from "./projection";
import type { TerrainLayer } from "./scenery";
import type { TerraceBitmaps } from "./terrain-bake.worker";
import { createSceneChunk } from "./terrain-chunk";
import { reducedTerrainScale } from "./terrain-residency";
import { paintFarmScenery, paintTrailScenery } from "./terrain";
import { addTerraceOccluders, paintTerraces } from "./terraces";

export type TerrainTier = "full" | "reduced";
export const terrainMetrics = districts.map(({ origin: [x, z], size }) => {
    const { pad, width, height } = districtCanvasSize(size);
    const [px, py] = projectWorld(x, z);
    return { x: px - OX - pad, y: py - OY, pad, width, height };
});

/** Prepare a resumable district bake in district-local projection, at either raster scale. */
export function prepareTerrain(state: SceneState, district: number, tier: TerrainTier, ground?: ReadonlyMap<number, TerraceBitmaps>) {
    const m = terrainMetrics[district]!;
    const scale = tier === "full" ? 1 : reducedTerrainScale;
    const { canvas, context } = drawingCanvas(Math.ceil(m.width * scale), Math.ceil(m.height * scale));
    context.scale(scale, scale);
    context.translate(m.pad, 0);
    const layers: TerrainLayer[] = [];
    const scenery = district === Zone.Farm ? paintFarmScenery : paintTrailScenery;
    const paint = paintTerraces(state, context, layers, scenery, districtRock(district), ground);
    const cuts = addTerraceOccluders(state, canvas, layers, m.pad, scale);
    let groundFinished = false;

    function inDistrict<T>(work: () => T) {
        const { zone, localProjection, groundLift } = state;
        state.zone = district;
        state.localProjection = true;
        try { return work(); }
        finally {
            state.zone = zone;
            state.localProjection = localProjection;
            state.groundLift = groundLift;
        }
    }

    return {
        district, canvas, fromWorker: Boolean(ground),
        discard() {
            inDistrict(() => paint.return(undefined));
            canvas.width = 0;
        },
        advance(releaseGround: () => void) {
            const start = performance.now();
            if (!groundFinished) {
                groundFinished = inDistrict(() => Boolean(paint.next().done));
                if (traceScene) sceneMeasure("terrain-unit", start, { district, tier, phase: "ground" });
                if (groundFinished && ground) releaseGround();
                return undefined;
            }
            // Only the ground raster is scaled. Keep the scenery already emitted by this pass.
            const result = inDistrict(() => cuts.next());
            if (traceScene) sceneMeasure("terrain-unit", start, { district, tier, phase: "cut" });
            if (!result.done) return undefined;
            const chunk = createSceneChunk(state, district, canvas, layers, m, scale);
            chunk.cutBytes = result.value;
            return chunk;
        },
    };
}
