import { expect, test } from "bun:test";
import { decodeHomestead, homesteadFields, homesteadIntent, saveHomestead } from "../../domain/homestead-save";
import { decodePersonal, encodePersonal, isPersonalProgress, personalBaseLength, personalFields } from "../../domain/personal-save";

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
    expect(decodePersonal(values)).toEqual(progress);
    const legacy = decodePersonal(values.slice(0, personalBaseLength));
    expect(legacy.caughtTotal).toBe(progress.caughtTotal);
    expect(legacy.notes).toBeUndefined();
    const withoutDishBag = values.slice(0, -1);
    expect(isPersonalProgress(withoutDishBag)).toBe(true);
    expect(decodePersonal(withoutDishBag).dishBag).toBeUndefined();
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
