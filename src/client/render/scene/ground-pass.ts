import { Zone } from "../../../domain/zone";
import { paintDistrictGround } from "./district-ground";
import { districtRock, districtTheme } from "./district-themes";
import { paintFarmCreek, paintFarmMeadow, paintFarmTracks } from "./farm-ground";
import { paintGroundCover } from "./ground-cover";
import { paintMeadowSeams } from "./landscape-verge";
import type { Projector } from "./projection";
import { paintTerraces } from "./terraces";
import { paintWorldEdge } from "./world-edge";

const farmWater = ["#2f6a6b", "#4a8f87", "#8fbea3"] as const;

/** Identical static pixels on the worker and the synchronous fallback. Does not allocate DOM sprites. */
export function paintGroundPass(state: Projector, context: CanvasRenderingContext2D) {
    return paintTerraces(state, context, [], function* (s, ctx) {
        if (s.zone === Zone.Farm) {
            paintWorldEdge(ctx, s, farmWater);
            yield* paintFarmMeadow(s, ctx);
            paintMeadowSeams(ctx, s, "#779364");
            paintFarmTracks(s, ctx);
            paintFarmCreek(s, ctx);
        } else {
            const theme = districtTheme(s.zone);
            paintWorldEdge(ctx, s, theme.waterColors);
            yield* paintDistrictGround(ctx, s, theme);
            yield* paintGroundCover(s, ctx, theme);
        }
    }, districtRock(state.zone));
}
