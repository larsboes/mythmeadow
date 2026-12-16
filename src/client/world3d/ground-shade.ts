import { COTTAGE, Zone } from "../../domain/map";
import { districts, worldTile } from "../../domain/valley-map";
import { willowParcels } from "../../domain/willowbank";
import { DetailKind, districtDetail } from "./detail";
import { WILLOW_HOUSE } from "./house-shapes";
import type { TileSampler } from "./terrain-mesh";

/**
 * A cheap stand-in for ambient occlusion on tiers without it: the ground darkens toward the walls of the
 * houses that always stand and toward every tree trunk, baked into the ground's vertex colors when a
 * district is meshed. It adds no buffer and no pass. The shade is only as fine as the ground grid, which
 * is coarse on uniform tiles.
 */

/** How far the shade reaches from a house wall, and its strength at the wall, 0–1. */
const HOUSE_REACH = 0.75, HOUSE_SHADE = 0.4;
/** How far the shade reaches from a trunk's center, and its strength there, 0–1. */
const TRUNK_REACH = 0.6, TRUNK_SHADE = 0.32;

/** A house footprint in world tiles, center and half sizes. */
type Footprint = readonly [x: number, z: number, halfX: number, halfZ: number];

/** The houses of a district that stand in every game state: the farm cottage and Willowbank's parcels. */
function footprints(zone: number): Footprint[] {
    const at = (x: number, z: number, width: number, depth: number): Footprint => {
        const [wx, wz] = worldTile(zone, x, z);
        return [wx, wz, width / 2, depth / 2];
    };
    if (zone === Zone.Farm) return [at(COTTAGE.x + COTTAGE.width / 2, COTTAGE.z + COTTAGE.depth / 2, COTTAGE.width, COTTAGE.depth)];
    if (zone !== Zone.Willowbank) return [];
    return Object.values(willowParcels).map(({ tile: [x, z], size: [width, depth], face }) => {
        const [wide, deep] = face === "court-x" ? [WILLOW_HOUSE[1], WILLOW_HOUSE[0]] : WILLOW_HOUSE;
        return at(x + width / 2, z + depth / 2, wide, deep);
    });
}

const falloff = (distance: number, reach: number) => distance >= reach ? 0 : (1 - distance / reach) ** 2;

/**
 * The ground shade of one district as a color multiplier at a world point. Trunks come from the district's
 * own detail, so the shade follows the trees that draw, within `detailBudget`.
 */
export function groundShade(zone: number, sample: TileSampler): (x: number, z: number) => number {
    const houses = footprints(zone);
    const trunks = new Map<string, [number, number][]>();
    for (const { kind, x, z } of districtDetail(districts[zone]!, sample)) {
        if (kind !== DetailKind.TreeTrunk) continue;
        const key = `${Math.floor(x)},${Math.floor(z)}`;
        trunks.set(key, [...(trunks.get(key) ?? []), [x, z]]);
    }
    return (x, z) => {
        let light = 1;
        for (const [cx, cz, hx, hz] of houses) {
            const distance = Math.hypot(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(z - cz) - hz));
            light *= 1 - HOUSE_SHADE * falloff(distance, HOUSE_REACH);
        }
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (const [tx, tz] of trunks.get(`${Math.floor(x) + dx},${Math.floor(z) + dz}`) ?? []) {
                    light *= 1 - TRUNK_SHADE * falloff(Math.hypot(x - tx, z - tz), TRUNK_REACH);
                }
            }
        }
        return light;
    };
}
