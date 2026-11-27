import { districts } from "../../../domain/valley-map";
import { paintGroundPass } from "./ground-pass";
import { TERRAIN_HEIGHT, TERRAIN_PAD, WIDTH, type Projector } from "./projection";

export type TerrainBakeReply = { district: number; bitmap?: ImageBitmap };

const scope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<number>) => void): void;
    postMessage(reply: TerrainBakeReply, transfer?: Transferable[]): void;
};

scope.addEventListener("message", ({ data: district }) => {
    try {
        if (districts[district]) {
            const surface = new OffscreenCanvas(WIDTH + 2 * TERRAIN_PAD, TERRAIN_HEIGHT);
            const context = surface.getContext("2d");
            if (context) {
                context.translate(TERRAIN_PAD, 0);
                const projection: Projector = { zone: district, localProjection: true };
                // The paint pass uses only drawing operations shared by the two 2D contexts.
                const paint = paintGroundPass(projection, context as unknown as CanvasRenderingContext2D);
                while (!paint.next().done) { /* Off-thread baking can run to completion. */ }
                const bitmap = surface.transferToImageBitmap();
                scope.postMessage({ district, bitmap }, [bitmap]);
                return;
            }
        }
    } catch { /* The main thread can bake the same pass if the worker cannot. */ }
    scope.postMessage({ district });
});
