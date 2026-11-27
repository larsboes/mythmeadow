import { Zone } from "../../../domain/map";
import { districts } from "../../../domain/valley-map";
import { paintDistrictGround } from "./district-ground";
import { districtRock, districtTheme } from "./district-themes";
import { paintFarmCreek, paintFarmMeadow, paintFarmTracks } from "./farm-ground";
import { paintGroundCover } from "./ground-cover";
import { paintMeadowSeams } from "./landscape-verge";
import { districtCanvasSize, type SceneState } from "./projection";
import { paintTerraces } from "./terraces";

export type TerrainBakeJob = { district: number };
export type TerrainBakeReply = { district: number; bitmap?: ImageBitmap };

function drain(gen: Generator<unknown, void>) {
    while (!gen.next().done) { /* Off-thread bake runs to completion without yielding. */ }
}

function bakeDistrictGround(district: number): ImageBitmap | undefined {
    const region = districts[district];
    if (!region) return undefined;
    const { pad, width, height } = districtCanvasSize(region.size);
    const surface = new OffscreenCanvas(width, height);
    const context = surface.getContext("2d");
    if (!context) return undefined;
    context.translate(pad, 0);

    const state = {
        zone: district,
        localProjection: true,
        groundLift: 0,
        context: context as unknown as CanvasRenderingContext2D,
    } as SceneState;

    const groundOnly = function* (s: SceneState, ctx: CanvasRenderingContext2D) {
        if (district === Zone.Farm) {
            yield* paintFarmMeadow(s, ctx);
            paintMeadowSeams(ctx, s, "#779364");
            paintFarmTracks(s, ctx);
            paintFarmCreek(s, ctx);
        } else {
            const theme = districtTheme(district);
            yield* paintDistrictGround(ctx, s, theme);
            yield* paintGroundCover(s, ctx, theme);
        }
    };

    drain(paintTerraces(state, state.context, [], groundOnly, districtRock(district)));
    return surface.transferToImageBitmap();
}

const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<TerrainBakeJob>) => void): void;
    postMessage(result: TerrainBakeReply, transfer?: Transferable[]): void;
};

workerScope.addEventListener("message", ({ data }) => {
    try {
        const bitmap = bakeDistrictGround(data.district);
        if (!bitmap) {
            workerScope.postMessage({ district: data.district });
            return;
        }
        workerScope.postMessage({ district: data.district, bitmap }, [bitmap]);
    } catch {
        workerScope.postMessage({ district: data.district });
    }
});
