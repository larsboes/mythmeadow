import type { RasterContext } from "../sprite-pixels";
import { districtRock } from "./district-themes";
import { paintGroundPass } from "./ground-pass";
import type { Projector } from "./projection";
import { clipTerrace, paintTerraceOverlay, terraceLevels } from "./terrace-pass";
import { terraceRasterBounds } from "./terrace-raster";

export type TerrainBakeJob = { district: number };
/** Worker rasters with their offsets in district-local projection; flat ground has no overlay. */
type TerrainBitmap = { bitmap: ImageBitmap; x: number; y: number };
export type TerraceBitmaps = { ground: TerrainBitmap; overlay?: TerrainBitmap };
export type TerrainBakeReply = { district: number; levels?: Map<number, TerraceBitmaps> };

const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<TerrainBakeJob>) => void): void;
    postMessage(result: TerrainBakeReply, transfer?: Transferable[]): void;
};

workerScope.addEventListener("message", ({ data: { district } }) => {
    const transfer: ImageBitmap[] = [];
    try {
        const state: Projector = { zone: district, localProjection: true };
        const rock = districtRock(district);
        const levels = new Map<number, TerraceBitmaps>();
        for (const tier of terraceLevels(district)) {
            const bounds = terraceRasterBounds(district, tier);
            const bake = ({ x, y, width, height }: typeof bounds.ground, paint: (ctx: RasterContext) => void): TerrainBitmap => {
                const surface = new OffscreenCanvas(width, height);
                const ctx = surface.getContext("2d");
                if (!ctx) throw new Error("Terrain worker needs a 2D context");
                ctx.translate(-x, -y);
                clipTerrace(ctx, state, tier);
                state.groundLift = tier.lift;
                paint(ctx);
                const bitmap = surface.transferToImageBitmap();
                transfer.push(bitmap);
                return { bitmap, x, y };
            };
            const ground = bake(bounds.ground, (ctx) => {
                for (const _ of paintGroundPass(state, ctx)) { /* No time slicing in the worker. */ }
            });
            const overlay = bounds.overlay && bake(bounds.overlay, (ctx) => {
                for (const _ of paintTerraceOverlay(ctx, state, tier, rock)) { /* No time slicing in the worker. */ }
            });
            levels.set(tier.level, { ground, overlay });
        }
        workerScope.postMessage({ district, levels }, transfer);
    } catch {
        for (const bitmap of transfer) bitmap.close();
        workerScope.postMessage({ district });
    }
});
