import { expect, test } from "bun:test";
import { FARM_GATE, Zone } from "../../domain/map";
import { CROSSING } from "../../domain/story";
import { nearbyCrossingDistricts } from "../../domain/valley-map";
import type { Draw } from "../../client/render/scene/projection";
import { mergeVisibleLayers } from "../../client/render/scene/visible-layers";

test("terrain warming follows nearby unlocked crossings", () => {
    const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false };
    const reedBank = { zone: Zone.Farm, x: CROSSING[0], z: CROSSING[1] };
    expect(nearbyCrossingDistricts(reedBank, access, 3)).toEqual([]);
    expect(nearbyCrossingDistricts(reedBank, { ...access, reed: true }, 3)).toEqual([Zone.Willowbank]);
    expect(nearbyCrossingDistricts({ zone: Zone.Farm, x: FARM_GATE[0], z: FARM_GATE[1] - 2 }, access, 3))
        .toEqual([Zone.Willowbank]);
});

test("visible layer merge preserves equal-depth district and avatar order", () => {
    const draw = (order: number, visible = true): Draw => ({ anchor: [visible ? 0 : 9, 0], depth: 10, order, paint() {} });
    const actorHere = draw(0), sceneryHere = draw(1), hiddenScenery = draw(1, false);
    const actorNext = draw(2), sceneryNext = draw(3), avatar = draw(8);
    expect(mergeVisibleLayers(
        [sceneryHere, hiddenScenery, sceneryNext],
        [avatar, actorHere, actorNext],
        ([x]) => x === 0,
    )).toEqual([actorHere, sceneryHere, actorNext, sceneryNext, avatar]);
});
