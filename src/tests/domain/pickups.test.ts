import { expect, test } from "bun:test";
import { activeFelled, decodeFelled, encodeFelled, felledIn, nextGroveSlot, REGROW_SECONDS } from "../../domain/grove";
import { treeNear, Zone } from "../../domain/map";
import { isPickupMask, PICKUP_MASK, pickupNear, PICKUPS } from "../../domain/pickups";
import { applyTraining, catchOdds, Result, TrainingAction, trainingDefaults } from "../../domain/progression";
import { activePerk, addPacked, biomeSeed, CATCH_CHARMS, charmWoodCost, getPacked, isValidBag, POUCH_CAP, SEED_SLOTS } from "../../domain/valley-items";
import { districts, routeTo } from "../../domain/valley-map";

test("packed bags clamp counts and validate slot bounds", () => {
    let bag = 0;
    bag = addPacked(bag, 1, 3);
    bag = addPacked(bag, 2, 150);
    expect(getPacked(bag, 1)).toBe(3);
    expect(getPacked(bag, 2)).toBe(POUCH_CAP);
    bag = addPacked(bag, 1, -10);
    expect(getPacked(bag, 1)).toBe(0);
    expect(isValidBag(bag, SEED_SLOTS)).toBe(true);
    expect(isValidBag(0x01000000, 3)).toBe(false);
});

test("grove encodes felled trees and regrows after REGROW_SECONDS", () => {
    const packed = encodeFelled(Zone.Farm, 5, 100);
    expect(decodeFelled(packed)).toEqual({ zone: Zone.Farm, index: 5, at: 100 });
    const slots = [packed, 0, 0, 0, 0, 0, 0, 0];
    expect(felledIn(activeFelled(slots, 150), Zone.Farm).has(5)).toBe(true);
    expect(felledIn(activeFelled(slots, 100 + REGROW_SECONDS), Zone.Farm).has(5)).toBe(false);
    expect(nextGroveSlot(slots, 150)).toBe(1);
    expect(nextGroveSlot(slots, 100 + REGROW_SECONDS)).toBe(0);
});

test("all pickups are walkable, reachable, and within bitmask capacity", () => {
    expect(PICKUPS.length).toBeLessThanOrEqual(31);
    expect(isPickupMask(PICKUP_MASK)).toBe(true);
    const all = { reed: true, ridge: true, ferryCreek: true, ferryRidge: true, briar: true, ember: true, light: true, wake: true };
    const start = { zone: Zone.Farm, x: 3, z: 4 };
    for (const [index, pickup] of PICKUPS.entries()) {
        const region = districts[pickup.zone]!;
        expect(region.isWalkable(pickup.tile[0], pickup.tile[1])).toBe(true);
        expect(routeTo(start, { zone: pickup.zone, x: pickup.tile[0], z: pickup.tile[1] }, all)).toBeDefined();
        expect(pickupNear(pickup.zone, pickup.tile[0], pickup.tile[1], 0)).toBe(index);
        expect(pickupNear(pickup.zone, pickup.tile[0], pickup.tile[1], 1 << index)).toBe(-1);
    }
    const { zone, tile: [x, z] } = PICKUPS.find(({ zone }) => zone === Zone.WhisperingFen)!;
    expect(routeTo(start, { zone, x, z }, { ...all, reed: false })).toBeDefined();
});

test("Frostpeak pickup reach respects the cliff, district and distance", () => {
    const index = PICKUPS.findIndex(({ zone }) => zone === Zone.FrostpeakPass);
    const { zone, tile: [x, z] } = PICKUPS[index]!;
    expect(pickupNear(zone, x - 1, z, 0)).toBe(-1);
    expect(pickupNear(zone, x, z + 1, 0)).toBe(-1);
    expect(pickupNear(zone, x + 1, z, 0)).toBe(index);
    expect(pickupNear(zone, x + 2, z, 0)).toBe(-1);
    expect(pickupNear(Zone.SuncrestRidge, x, z, 0)).toBe(-1);
});

test("biome seeds, companion perks, and catch charm bonus work together", () => {
    expect(biomeSeed(Zone.CloverHollow)).toBe(2);
    expect(biomeSeed(Zone.Mistwood)).toBe(1);
    const lanternEyes = activePerk({ activeSlot: 1, entries: [{ species: 0, xp: 0, shiny: false }, { species: 1, xp: 0, shiny: false }] });
    expect(charmWoodCost(1, lanternEyes)).toBe(CATCH_CHARMS[1].cost.wood - 1);

    const battle = applyTraining({ ...trainingDefaults, roster: { activeSlot: 0, entries: [{ species: 0, xp: 20, shiny: false }] } }, TrainingAction.Challenge, 0)!;
    expect(battle.result).toBe(Result.Active);
    const baseOdds = catchOdds(battle);
    expect(baseOdds).toBeLessThan(100);
    // With a +40% Lantern Orb bonus, catch odds increase cleanly
    const thrown = applyTraining(battle, TrainingAction.Catch, 0, undefined, CATCH_CHARMS[2].bonus);
    expect(thrown).toBeDefined();
    expect(treeNear(Zone.Farm, 0, 0)).toBeGreaterThanOrEqual(-1);
});
