import { districts } from "../../../domain/valley-map";
import { districtRock } from "./district-themes";
import { paintGroundPass } from "./ground-pass";
import { districtCanvasSize, type Projector } from "./projection";
import { clipTerrace, paintTerraceOverlay, terraceLevels } from "./terrace-pass";

export type TerrainBakeJob = { district: number };
/** Full district-sized rasters; flat ground does not need an overlay. */
export type TerraceBitmaps = { ground: ImageBitmap; overlay?: ImageBitmap };
export type TerrainBakeReply = { district: number; levels?: Map<number, TerraceBitmaps> };

const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<TerrainBakeJob>) => void): void;
    postMessage(result: TerrainBakeReply, transfer?: Transferable[]): void;
};

workerScope.addEventListener("message", ({ data: { district } }) => {
    const transfer: ImageBitmap[] = [];
    try {
        const { pad, width, height } = districtCanvasSize(districts[district]!.size);
        const surface = new OffscreenCanvas(width, height);
        const ctx = surface.getContext("2d");
        if (!ctx) throw new Error("Terrain worker needs a 2D context");
        ctx.translate(pad, 0);
        const state: Projector = { zone: district, localProjection: true };
        const rock = districtRock(district);
        const levels = new Map<number, TerraceBitmaps>();
        for (const tier of terraceLevels(district)) {
            const bake = (paint: () => void) => {
                ctx.save();
                clipTerrace(ctx, state, tier);
                state.groundLift = tier.lift;
                paint();
                ctx.restore();
                // This replaces the surface's backing image with a fresh transparent one.
                const bitmap = surface.transferToImageBitmap();
                transfer.push(bitmap);
                return bitmap;
            };
            const ground = bake(() => {
                for (const _ of paintGroundPass(state, ctx)) { /* No time slicing in the worker. */ }
            });
            const overlay = tier.columns && bake(() => paintTerraceOverlay(ctx, state, tier, rock));
            levels.set(tier.level, { ground, overlay });
        }
        workerScope.postMessage({ district, levels }, transfer);
    } catch {
        for (const bitmap of transfer) bitmap.close();
        workerScope.postMessage({ district });
    }
});
