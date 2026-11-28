import { expect, test } from "bun:test";
import { rollShiny, shinyBoost, SHINY_BOOSTS, SHINY_ODDS } from "../../domain/breeding";
import { GardenStage, gardenValue } from "../../domain/garden";
import { GARDEN_PLOTS, SEEDS } from "../../domain/map";

const { garden, path, cap } = SHINY_BOOSTS;
const ripe = gardenValue(garden.seed, GardenStage.Ripe);
const planted = gardenValue(garden.seed, GardenStage.Planted);
const below = { steward: 100, tactician: 100, explorer: path.points - 1, patron: 100 };
const unlocked = { ...below, [path.key]: path.points };

test("only ripe Starbloom and the Explorer threshold contribute", () => {
    expect(SEEDS.map(({ name }) => name)).toEqual(["Sunwheat", "Moonberry", "Tea Leaf", "Lantern Pumpkin", "Starbloom"]);
    expect(shinyBoost([planted, gardenValue(0, GardenStage.Ripe), 0], below)).toEqual({
        mature: 0, gardenBonus: 0, pathBonus: 0, total: 0,
    });
    expect(shinyBoost([ripe], below)).toEqual({ mature: 1, gardenBonus: garden.perPlant, pathBonus: 0, total: garden.perPlant });
    expect(shinyBoost([], unlocked)).toEqual({ mature: 0, gardenBonus: 0, pathBonus: path.bonus, total: path.bonus });
    expect(shinyBoost([ripe], unlocked).total).toBe(garden.perPlant + path.bonus);
    expect(shinyBoost([0], unlocked).total).toBe(path.bonus);
});

test("stacked boosts cap the total, and catch and hatch still use strict, separate thresholds", () => {
    const boost = shinyBoost(GARDEN_PLOTS.map(() => ripe), unlocked);
    expect(boost.mature).toBe(GARDEN_PLOTS.length);
    expect(boost.gardenBonus + boost.pathBonus).toBeGreaterThan(cap);
    expect(boost.total).toBe(cap);
    for (const source of ["catch", "hatch"] as const) {
        const odds = SHINY_ODDS[source];
        expect(rollShiny(source, odds)).toBe(false);
        expect(rollShiny(source, odds, boost.total)).toBe(true);
        expect(rollShiny(source, odds + cap, boost.total)).toBe(false);
    }
});
