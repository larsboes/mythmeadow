import { Zone } from "../../../domain/map";
import type { RasterContext } from "../sprite-pixels";
import { paintDistrictGround } from "./district-ground";
import { districtTheme } from "./district-themes";
import { paintFarmCreek, paintFarmMeadow, paintFarmTracks } from "./farm-ground";
import { paintGroundCover } from "./ground-cover";
import { paintMeadowSeams } from "./landscape-verge";
import type { Projector } from "./projection";
import { paintGapFloor } from "./gap-forest";
import { paintWorldEdge } from "./world-edge";

const farmWater = ["#2f6a6b", "#4a8f87", "#8fbea3"] as const;
const farmGrass = "#779364";

/** Paint a level's static ground pixels, without emitting any scenery sprites. */
export function* paintGroundPass(state: Projector, ctx: RasterContext) {
    if (state.zone === Zone.Farm) {
        paintWorldEdge(ctx, state, farmWater);
        paintGapFloor(ctx, state, farmGrass);
        yield* paintFarmMeadow(state, ctx);
        paintMeadowSeams(ctx, state, farmGrass);
        paintFarmTracks(state, ctx);
        paintFarmCreek(state, ctx);
        yield;
    } else {
        const theme = districtTheme(state.zone);
        paintWorldEdge(ctx, state, theme.waterColors);
        paintGapFloor(ctx, state, theme.grass[1]);
        yield* paintDistrictGround(ctx, state, theme);
        yield* paintGroundCover(state, ctx, theme);
    }
}
