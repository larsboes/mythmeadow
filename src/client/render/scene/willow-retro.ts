import { Market } from "../../../domain/valley-events";
import { shopTile } from "../../../domain/valley-map";
import { gardenWalls, nightStalls } from "../../../domain/willowbank";
import { RETRO_TILE, type SceneState } from "./projection";
import { willowBuildings, willowHouseAtNight } from "./willow-buildings";
import { willowStallColors } from "./willow-court";

/** Keep Retro's roofs, stalls and shopkeepers on the same tiles as Storybook. */
export function paintRetroCourt(state: SceneState, ox: number, oy: number) {
    const { context } = state;
    const evening = willowHouseAtNight(state);
    const open = evening && state.market === Market.Open;
    const px = (x: number) => ox + x * RETRO_TILE;
    const py = (z: number) => oy + z * RETRO_TILE;
    const rect = (x: number, y: number, w: number, h: number, color: string) => {
        context.fillStyle = color;
        context.fillRect(x, y, w, h);
    };
    for (const [parcel, base, upgrade, flag] of willowBuildings) {
        const x = px(parcel.tile[0]), y = py(parcel.tile[1]);
        const w = parcel.size[0] * RETRO_TILE, h = parcel.size[1] * RETRO_TILE;
        const house = (flag && state.town[flag] ? upgrade : base) ?? base;
        rect(x + 3, y + 3, w - 5, h - 4, house.wall);
        rect(x + 2, y + 2, w - 5, h - 9, house.roof);
        if (parcel.face === "court-x") {
            rect(x + w / 2 - 1, y + 1, 2, h - 8, house.rim);
            rect(x + w - 7, py(parcel.door[1]) + 9, 5, 11, house.door);
            rect(x + w - 7, py(parcel.door[1]) - 9, 4, 6, open ? "#ffe6a0" : "#839491");
        } else {
            rect(x + 1, y + h / 2 - 1, w - 4, 2, house.rim);
            rect(px(parcel.door[0]) + 10, y + h - 7, 10, 6, house.door);
            rect(px(parcel.door[0]) - 15, y + h - 7, 8, 5, open ? "#ffe6a0" : "#839491");
        }
    }
    for (const [x, z] of gardenWalls) {
        rect(px(x) + 8, py(z) + 3, 13, 26, "#526d48");
        rect(px(x) + 19, py(z) + 3, 6, 26, "#a79c82");
    }
    for (const [i, [x, z]] of nightStalls.entries()) {
        const left = px(x), top = py(z);
        rect(left + 5, top + 12, 22, 13, "#826348");
        if (state.market & (i === 0 ? Market.Produce : Market.Dye)) {
            rect(left + 7, top + 15, 6, 5, i === 0 ? "#c7ad63" : "#799da3");
            rect(left + 15, top + 15, 8, 5, i === 0 ? "#b47058" : "#ba9db5");
        }
        if (open || state.market & Market.Trial) rect(left + 2, top + 6, 28, open ? 8 : 4, willowStallColors[i]!);
        if (open) rect(left + 4, top + 14, 3, 4, "#ffe2a0");
        const [tx, tz] = shopTile(i, state.market, evening ? 2 : 0)!;
        rect(px(tx) + 12, py(tz) + 14, 14, 10, i === 0 ? "#8a7654" : "#9e646e");
        rect(px(tx) + 14, py(tz) + 8, 10, 9, i === 0 ? "#cca58a" : "#a57252");
    }
}