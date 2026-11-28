import { expect, test } from "bun:test";
import { dishCount } from "../../domain/dishes";
import { decodeHomestead, homesteadFields, homesteadIntent, saveHomestead } from "../../domain/homestead-save";
import { decodePersonal, encodePersonal, isPersonalProgress, personalBaseLength, personalFields, restoreDishBag } from "../../domain/personal-save";
import { addPacked, POUCH_CAP } from "../../domain/valley-items";

test("personal fields keep their saved positions", () => {
    // Saves store these by index. A change here breaks every stored profile.
    expect(personalFields).toEqual([
        "crops", "dishes", "rankXp", "steward", "tactician", "explorer", "patron",
        "iona", "ellis", "vera", "coop", "partnerBond", "owned", "partner",
        "mossXp", "glowXp", "cinderXp", "dewXp", "foxXp", "owlXp", "caughtTotal",
        "notes", "wood", "seedBag", "charmBag", "dishBag",
    ]);
    expect(personalBaseLength).toBe(21);
});

test("a profile round-trips by name, and old profiles decode without extras", () => {
    const progress = Object.fromEntries(personalFields.map((field, index) => [field, index % 3])) as
        Record<(typeof personalFields)[number], number>;
    const values = encodePersonal(progress);
    expect(isPersonalProgress(values)).toBe(true);
    expect(decodePersonal(values)).toEqual({ ...progress, dishes: 0 });
    const legacy = decodePersonal(values.slice(0, personalBaseLength));
    expect(legacy.caughtTotal).toBe(progress.caughtTotal);
    expect(legacy.notes).toBeUndefined();
    const withoutDishBag = values.slice(0, -1);
    expect(isPersonalProgress(withoutDishBag)).toBe(true);
    expect(decodePersonal(withoutDishBag).dishBag).toBeUndefined();
});

test("legacy tarts migrate to slot zero, and resaving zeroes the retired counter", () => {
    const legacy = Array<number>(personalBaseLength).fill(0);
    legacy[1] = 3;
    expect(isPersonalProgress(legacy)).toBe(true);
    const saved = decodePersonal(legacy);
    const dishBag = restoreDishBag(saved);
    expect(dishCount(dishBag, 0)).toBe(3);
    expect(dishCount(dishBag, 1)).toBe(0);
    expect(restoreDishBag({ dishes: POUCH_CAP + 1 })).toBe(addPacked(0, 0, POUCH_CAP));

    const current = Object.fromEntries(personalFields.map(field => [field, 0])) as Required<typeof saved>;
    const restocked = addPacked(dishBag, 2, 2);
    const profile = { ...current, dishes: saved.dishes!, dishBag: restocked };
    const resaved = encodePersonal(profile);
    expect(isPersonalProgress(resaved)).toBe(true);
    expect(resaved[1]).toBe(0);
    expect(restoreDishBag(decodePersonal(resaved))).toBe(restocked);
});

test("homestead fields match the order homesteadIntent emits", () => {
    const save = saveHomestead({
        garden: [1, 2, 3, 4, 5], decor: [6, 7, 8, 9],
        town: { bistro: 1, atelier: 0, greenhouse: 1, pavilion: 0, cottage: 1 },
        discovered: 10, collectedForage: 11, market: 12, ferry: 2, pickups: 1,
        story: { stage: 3, channel: 2, form: 1, experience: 40, proposal: 0 },
        harvested: true,
    });
    const values = homesteadIntent(save)!;
    expect(values).toHaveLength(homesteadFields.length);
    expect(decodeHomestead(values)).toMatchObject({
        p0: 1, p4: 5, d3: 9, bistro: 1, cottage: 1, discovered: 10, collectedForage: 11,
        market: 12, stage: 3, experience: 40, harvested: 1, ferry: 2, pickups: 1,
    });
    expect(decodeHomestead(values.slice(0, 15)).market).toBeUndefined();
});
