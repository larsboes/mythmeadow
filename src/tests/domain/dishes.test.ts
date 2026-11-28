import { expect, test } from "bun:test";
import { activeBoost, applyDishBoost, boostedCatchOdds, boostedForageYield, boostedTrainingXp, DISHES } from "../../domain/dishes";
import { TRAINING_XP_CAP } from "../../domain/creature-roster";
import { applyTraining, Result, TrainingAction, trainingDefaults, xpFor } from "../../domain/progression";

const empty = { kind: 0, endTick: 0 };
const [tart, chowder, tea] = DISHES;

test("a newly served dish refreshes or replaces the boost, with an exclusive end tick", () => {
    expect(activeBoost(empty, 0)).toBeUndefined();
    const served = applyDishBoost(empty, 0, 10);
    expect(activeBoost(served, 10)).toEqual({ dish: tart, remainingTicks: tart.duration });
    expect(activeBoost(served, served.endTick - 1)?.remainingTicks).toBe(1);
    expect(activeBoost(served, served.endTick)).toBeUndefined();
    const refreshed = applyDishBoost(served, 0, 30);
    expect(refreshed.endTick).toBe(30 + tart.duration);
    const replaced = applyDishBoost(refreshed, 2, 40);
    expect(activeBoost(replaced, 40)).toEqual({ dish: tea, remainingTicks: tea.duration });
    expect(applyDishBoost(replaced, DISHES.length, 50)).toBe(replaced);
    expect(empty).toEqual({ kind: 0, endTick: 0 });
});

test("only the active boost's matching effect adds a bonus", () => {
    const catchBoost = activeBoost(applyDishBoost(empty, 0, 0), 0);
    const xpBoost = activeBoost(applyDishBoost(empty, 1, 0), 0);
    const forageBoost = activeBoost(applyDishBoost(empty, 2, 0), 0);
    expect(boostedCatchOdds(25, undefined, 10)).toBe(35);
    expect(boostedCatchOdds(25, catchBoost, 10)).toBe(35 + tart.strength);
    expect(boostedCatchOdds(95, catchBoost, 10)).toBe(100);
    expect(boostedCatchOdds(25, forageBoost)).toBe(25);
    expect(boostedTrainingXp(10, catchBoost)).toBe(10);
    expect(boostedTrainingXp(10, xpBoost)).toBe(10 + chowder.strength);
    expect(boostedForageYield(1, xpBoost)).toBe(1);
    expect(boostedForageYield(1, forageBoost)).toBe(1 + tea.strength);

    const nearCap = { ...trainingDefaults, result: Result.Active, rivalStamina: 1,
        roster: { activeSlot: 0, entries: [{ species: 0, xp: TRAINING_XP_CAP - 1, shiny: false }] } };
    const won = applyTraining(nearCap, TrainingAction.Strike, 0, undefined, 0, xpBoost)!;
    expect(won).toMatchObject({ result: Result.Won, rewardXp: 1 });
    expect(xpFor(won)).toBe(TRAINING_XP_CAP);
});
