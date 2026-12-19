import { styleShops, TOWN_BUILDINGS } from "../../domain/map";
import { willowParcels } from "../../domain/willowbank";
import type { SceneState } from "./scene-state";

/** Blossom palettes for window boxes and door pots. */
const blooms = {
    rose: ["#d9607a", "#f2a0b4", "#fbe1a6"],
    lavender: ["#9a7ccd", "#c9b2ec", "#f4f0ff"],
    marigold: ["#e89a3c", "#f6cf5b", "#d9603f"],
    meadow: ["#f2f0e2", "#f6cf5b", "#8fb4e3"],
} as const;

/** Optional dressing for a finished house. A plot under construction has none. */
type Dressing = {
    /** Blossom colors for window boxes and door pots. */
    blooms: readonly string[];
    shutter: string;
};

type House = {
    wall: string; timber: string; roof: string; dark: string; door: string;
    /** Wall and ridge heights in authored units. `prop-shapes.ts` converts them to world units. */
    eaves: number; ridge: number; sign?: string; cloth?: string; dressing?: Dressing;
};

const willowHouses = {
    tailor: { wall: "#e0c39c", timber: "#664e3d", roof: "#8c5145", dark: "#623f38", door: "#476259", eaves: 61, ridge: 87, sign: styleShops[0].name,
        cloth: "#a95143",
        dressing: { blooms: blooms.rose, shutter: "#4f6b62" } },
    salon: { wall: "#ddd0b3", timber: "#64545a", roof: "#686078", dark: "#4e465a", door: "#675c7d", eaves: 55, ridge: 83, sign: styleShops[1].name,
        cloth: "#779485",
        dressing: { blooms: blooms.lavender, shutter: "#6e6488" } },
    cottage: { wall: "#d6bd8e", timber: "#65533f", roof: "#94734c", dark: "#694f36", door: "#805747", eaves: 47, ridge: 73,
        dressing: { blooms: blooms.meadow, shutter: "#7d5a47" } },
    bistro: { wall: "#e3c594", timber: "#664f42", roof: "#964d45", dark: "#673c37", door: "#7c4640", eaves: 47, ridge: 73, sign: TOWN_BUILDINGS[0].name,
        cloth: "#a45041",
        dressing: { blooms: blooms.marigold, shutter: "#7c4640" } },
    workshop: { wall: "#a68a64", timber: "#614d3d", roof: "#716e56", dark: "#524f3f", door: "#604738", eaves: 46, ridge: 67 },
    atelier: { wall: "#d7bda5", timber: "#5d4557", roof: "#675474", dark: "#4d405d", door: "#6b536d", eaves: 51, ridge: 77, sign: TOWN_BUILDINGS[1].name,
        cloth: "#7a5878",
        dressing: { blooms: blooms.lavender, shutter: "#6b536d" } },
    meadowPlot: { wall: "#b39d7b", timber: "#6a553f", roof: "#857a62", dark: "#635a47", door: "#5c4a38", eaves: 36, ridge: 56 },
    meadowCottage: { wall: "#e2cfb0", timber: "#5e4c3d", roof: "#4d7482", dark: "#375560", door: "#8a5a44", eaves: 49, ridge: 76, sign: "Meadow Cottage",
        cloth: "#5a8e94",
        dressing: { blooms: blooms.rose, shutter: "#4d7482" } },
} as const satisfies Record<string, House>;

/** Each Willowbank parcel with its house before and after construction, and the town flag that builds it. */
export const willowBuildings = [
    [willowParcels.bistro, willowHouses.cottage, willowHouses.bistro, "bistro"],
    [willowParcels.tailor, willowHouses.tailor, undefined, undefined],
    [willowParcels.salon, willowHouses.salon, undefined, undefined],
    [willowParcels.atelier, willowHouses.workshop, willowHouses.atelier, "atelier"],
    [willowParcels.cottage, willowHouses.meadowPlot, willowHouses.meadowCottage, "cottage"],
] as const;

/** Houses light their windows at dusk and in starlight. */
export function willowHouseAtNight(state: Pick<SceneState, "timeMode">) {
    return state.timeMode === "dusk" || state.timeMode === "starlight";
}
