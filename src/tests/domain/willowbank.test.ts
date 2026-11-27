import { expect, test } from "bun:test";
import { REACH_ENTRY, TRAIL_CROSSING, TRAIL_GATE, WILLOW_EXIT, willowbank, Zone, type Tile } from "../../domain/map";
import { Market } from "../../domain/valley-events";
import { nearMarket, routeTo, shopTile, valleyShopNear, valleyStep } from "../../domain/valley-map";
import { courtApproach, gardenWalls, marketSquare, nightKeepers, nightStalls, willowParcels } from "../../domain/willowbank";

const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false };
const willow = ([x, z]: Tile) => ({ zone: Zone.Willowbank, x, z });

test("Willowbank's road and crossing stay open and branch into a court from either approach", () => {
    for (let z = 0; z <= WILLOW_EXIT[1]; z++) expect(willowbank.isWalkable(6, z)).toBe(true);
    for (let x = 6; x <= TRAIL_CROSSING[0]; x++) expect(willowbank.isWalkable(x, 6)).toBe(true);
    expect(valleyStep(willow(WILLOW_EXIT), 0, 1, access)).toEqual({ zone: Zone.LanternReach, x: REACH_ENTRY[0], z: REACH_ENTRY[1] });
    expect(routeTo(willow([6, 6]), willow(marketSquare), access)).toEqual([[-1, 0], [-1, 0]]);
    for (const entry of [TRAIL_GATE, WILLOW_EXIT, TRAIL_CROSSING]) {
        for (const tile of [courtApproach, marketSquare, ...nightKeepers, ...Object.values(willowParcels).map(({ door }) => door)]) {
            expect(routeTo(willow(entry), willow(tile), access)).toBeDefined();
        }
    }
    expect(nearMarket(willow([6, 6]))).toBe(false);
    expect(nearMarket(willow(courtApproach))).toBe(true);
});

test("building interiors and stall frames are solid, but the actual thresholds aren't", () => {
    for (const { tile: [x, z], size: [w, d], door } of Object.values(willowParcels)) {
        expect(willowbank.isWalkable(door[0], door[1])).toBe(true);
        for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < d; dz++) expect(willowbank.isWalkable(x + dx, z + dz)).toBe(false);
    }
    for (const [x, z] of [...gardenWalls, ...nightStalls]) expect(willowbank.isWalkable(x, z)).toBe(false);
});

test("shopkeepers keep the same shop IDs but move out to the stalls only after the market opens at dusk", () => {
    for (const [index, { door }] of [willowParcels.tailor, willowParcels.salon].entries()) {
        expect(shopTile(index, Market.Open, 1)).toEqual(door);
        expect(shopTile(index, Market.Produce | Market.Dye, 2)).toEqual(door);
        expect(valleyShopNear(willow(door), Market.Open, 1)).toBe(index);
        const nightTile = nightKeepers[index]!;
        expect(shopTile(index, Market.Open, 2)).toEqual(nightTile);
        expect(shopTile(index, Market.Open, 3)).toEqual(nightTile);
        expect(valleyShopNear(willow(nightTile), Market.Open, 2)).toBe(index);
    }
    expect(valleyShopNear(willow([6, 5]), Market.Open, 2)).toBe(-1);
    expect(valleyShopNear(willow([6, 7]), Market.Open, 2)).toBe(-1);
});
