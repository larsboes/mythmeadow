import { expect, test } from "bun:test";
import { EGG_TICKS } from "../../domain/breeding";
import { activeCreature, creatureSlots, emptyRoster, packCreature, ROSTER_CAP } from "../../domain/creature-roster";
import { dishCount } from "../../domain/dishes";
import { decodeHomestead, homesteadFields, homesteadIntent, saveHomestead } from "../../domain/homestead-save";
import { decodePersonal, isPersonalProgress, personalBaseLength, personalFields, restoreDishBag } from "../../domain/personal-save";
import { legendaryVenues } from "../../domain/legendary";
import { decodeDecor, encodeDecor, STARBLOOM_SEED } from "../../domain/map";
import { species } from "../../domain/species";
import { addPacked, POUCH_CAP, seedCount } from "../../domain/valley-items";
import { legacyPersonal, personalFixture } from "../fixtures/personal";

test("personal fields keep their saved positions", () => {
    // Saves store these by index. A change here breaks every stored profile.
    expect(personalFields).toEqual([
        "crops", "dishes", "rankXp", "steward", "tactician", "explorer", "patron",
        "iona", "ellis", "vera", "coop", "partnerBond", "owned", "partner",
        "mossXp", "glowXp", "cinderXp", "dewXp", "foxXp", "owlXp", "caughtTotal",
        "notes", "wood", "seedBag", "charmBag", "dishBag",
        "rosterActive", ...creatureSlots, "eggTag", "eggFirst", "eggSecond", "eggTicksLeft",
        "legendaryTag", "legendaryDefeated", "legendaryCaught", "extraSeedsTag", "seedBagExtra",
    ]);
    expect(personalFields).toHaveLength(legacyPersonal.length + 1 + ROSTER_CAP + 4 + 3 + 2);
    expect(personalBaseLength).toBe(21);
});

test("the pre-roster profile migrates the owned species, their XP, and the active partner", () => {
    const mosskip = species.findIndex(({ key }) => key === "mosskip");
    const bramblefox = species.findIndex(({ key }) => key === "bramblefox");
    expect(isPersonalProgress(legacyPersonal)).toBe(true);
    const progress = decodePersonal(legacyPersonal);
    expect(progress.roster.entries).toEqual([
        { species: mosskip, xp: 24, shiny: false },
        { species: bramblefox, xp: 10, shiny: false },
    ]);
    expect(activeCreature(progress.roster)).toEqual({ species: bramblefox, xp: 10, shiny: false });
    const current = personalFixture(progress);
    expect(current.slice(0, legacyPersonal.length)).toEqual([...legacyPersonal]);
    expect(isPersonalProgress(current)).toBe(true);
    expect(decodePersonal(current)).toEqual(progress);
    const legacy = decodePersonal(current.slice(0, personalBaseLength));
    expect(legacy.caughtTotal).toBe(progress.caughtTotal);
    expect(legacy.notes).toBeUndefined();
    const withoutDishBag = current.slice(0, legacyPersonal.length - 1);
    expect(isPersonalProgress(withoutDishBag)).toBe(true);
    expect(decodePersonal(withoutDishBag).dishBag).toBeUndefined();
});

test("a compact roster round-trips duplicates and overrides the legacy projection", () => {
    const { roster } = decodePersonal(legacyPersonal);
    const active = { ...roster.entries[0]!, shiny: true, xp: 10 };
    const current = personalFixture({ roster: { entries: [...roster.entries, active], activeSlot: 2 } });
    expect(isPersonalProgress(current)).toBe(true);
    expect(current).toHaveLength(legacyPersonal.length + 1 + 3);
    expect(decodePersonal(current).roster).toEqual({ entries: [...roster.entries, active], activeSlot: 2 });
    expect(decodePersonal(current.slice(0, legacyPersonal.length))).toMatchObject({ owned: 17, partner: 0, mossXp: 10 });
    expect(decodePersonal([...legacyPersonal, 0]).roster).toEqual(emptyRoster);
    expect(isPersonalProgress([...legacyPersonal, 1])).toBe(false);
    expect(isPersonalProgress([...legacyPersonal, 1, packCreature(active)])).toBe(false);
    expect(isPersonalProgress([...legacyPersonal, 0, species.length])).toBe(false);
    expect(isPersonalProgress([...legacyPersonal, 0, ...Array<number>(ROSTER_CAP + 1).fill(0)])).toBe(false);
});

test("an egg appends to the compact roster and a pre-breeding roster profile still loads", () => {
    const previous = [...legacyPersonal, 1, 201326592, 83886084];
    expect(isPersonalProgress(previous)).toBe(true);
    const restored = decodePersonal(previous);
    expect(restored.egg).toBeUndefined();
    expect(restored.roster).toEqual(decodePersonal(legacyPersonal).roster);
    expect(personalFixture(restored)).toEqual(previous);

    const egg = { parents: [0, 4] as const, ticksLeft: EGG_TICKS - 73 };
    const current = personalFixture({ ...restored, egg });
    expect(current.slice(0, previous.length)).toEqual(previous);
    expect(current.slice(previous.length)).toEqual([0xffffffff, ...egg.parents, egg.ticksLeft]);
    expect(isPersonalProgress(current)).toBe(true);
    expect(decodePersonal(current)).toEqual({ ...restored, egg });
    const badSuffix = (first: number, second: number, ticks: number) => [...previous, 0xffffffff, first, second, ticks];
    expect(isPersonalProgress(badSuffix(species.length, egg.parents[1], egg.ticksLeft))).toBe(false);
    expect(isPersonalProgress(badSuffix(egg.parents[0], species.length, egg.ticksLeft))).toBe(false);
    expect(isPersonalProgress(badSuffix(...egg.parents, EGG_TICKS + 1))).toBe(false);
    expect(isPersonalProgress(current.slice(0, -1))).toBe(false);
    expect(isPersonalProgress([...current, 0])).toBe(false);

    const full = { activeSlot: 0, entries: Array.from({ length: ROSTER_CAP }, () => restored.roster.entries[0]!) };
    const waiting = { ...egg, ticksLeft: 0 };
    const fullWithEgg = personalFixture({ roster: full, egg: waiting });
    expect(fullWithEgg).toHaveLength(personalFields.indexOf("legendaryTag"));
    expect(isPersonalProgress(fullWithEgg)).toBe(true);
    expect(decodePersonal(fullWithEgg)).toMatchObject({ roster: full, egg: waiting });
});

test("extra seeds append after the compact roster, egg, and legendary tags", () => {
    const old = decodePersonal(legacyPersonal);
    // The formerly unused Sunwheat byte is not Starbloom stock, even when an old save contained it.
    const seedBag = addPacked(old.seedBag!, 0, 7);
    const egg = { parents: [0, 4] as const, ticksLeft: EGG_TICKS };
    const legendary = { defeated: legendaryVenues[0]!.bit, caught: 0 };
    const full = { activeSlot: 0, entries: Array.from({ length: ROSTER_CAP }, () => old.roster.entries[0]!) };
    const prior = personalFixture({ ...old, roster: full, egg, legendary, seedBag });
    expect(isPersonalProgress(prior)).toBe(true);
    expect(seedCount({ seedBag, seedBagExtra: decodePersonal(prior).seedBagExtra }, STARBLOOM_SEED)).toBe(0);
    const current = personalFixture({ ...decodePersonal(prior), seedBagExtra: POUCH_CAP });
    expect(current).toHaveLength(personalFields.length);
    expect(current.slice(0, prior.length)).toEqual(prior);
    expect(current.slice(prior.length)).toEqual([0xfffffffd, POUCH_CAP]);
    expect(isPersonalProgress(current)).toBe(true);
    expect(decodePersonal(current)).toEqual({ ...decodePersonal(prior), seedBagExtra: POUCH_CAP });
    expect(isPersonalProgress(current.slice(0, -1))).toBe(false);
    expect(isPersonalProgress([...current, 0])).toBe(false);
    expect(isPersonalProgress([...prior, 0xfffffffd, POUCH_CAP + 1])).toBe(false);
    expect(isPersonalProgress([...prior, 0xfffffffd, 0x100])).toBe(false);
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

    const restocked = addPacked(dishBag, 2, 2);
    const resaved = personalFixture({ ...saved, dishBag: restocked });
    expect(isPersonalProgress(resaved)).toBe(true);
    expect(resaved[1]).toBe(0);
    expect(restoreDishBag(decodePersonal(resaved))).toBe(restocked);
});

test("version 2 preserves mixed decimal and byte-packed furnishings in the same slots", () => {
    const save = saveHomestead({
        garden: [0, 0, 0, 0, 0], decor: [134, 204, encodeDecor(0, 10, 4)!, encodeDecor(3, 5, 15)!],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 0, collectedForage: 0, market: 0,
        story: { stage: 0, channel: 0, form: 0, experience: 0, proposal: 0 }, harvested: false,
    });
    expect(save.version).toBe(2);
    const { d0, d1, d2, d3 } = decodeHomestead(homesteadIntent(save)!);
    expect([d0, d1, d2, d3]).toEqual([134, 204, 0x010a04, 0x04050f]);
    expect(decodeDecor(d1!)).toMatchObject({ name: "Garden Bench", tile: [0, 4] });
    expect(decodeDecor(d2!)).toMatchObject({ name: "Warm Lantern", tile: [10, 4] });
});

test("homestead fields match the order homesteadIntent emits", () => {
    const save = saveHomestead({
        garden: [1, 2, 3, 4, 5], decor: [6, 7, 8, 9],
        town: { bistro: 1, atelier: 0, greenhouse: 1, pavilion: 0, cottage: 1 },
        discovered: 10, collectedForage: 11, market: 12, ferry: 2, pickups: 1,
        story: { stage: 3, channel: 2, form: 1, experience: 40, proposal: 0 },
        harvested: true, bellClues: 3, bellSite: 0, callPending: 0, supper: 1, supperSpot: 0,
        lessons: 7, practiced: 2, pinnedLesson: 1,
    });
    const values = homesteadIntent(save)!;
    expect(values).toHaveLength(homesteadFields.length);
    expect(homesteadFields.slice(25)).toEqual(["bellClues", "bellSite", "callPending", "supper", "supperSpot", "lessons", "practiced", "pinnedLesson"]);
    expect(values.slice(25)).toEqual([3, 0, 0, 1, 0, 7, 2, 1]);
    expect(decodeHomestead(values)).toMatchObject({
        p0: 1, p4: 5, d3: 9, bistro: 1, cottage: 1, discovered: 10, collectedForage: 11,
        market: 12, stage: 3, experience: 40, harvested: 1, ferry: 2, pickups: 1,
    });
    expect(decodeHomestead(values.slice(0, 15)).market).toBeUndefined();
});

test("the homestead tail stops after the last started arc and pads earlier arcs", () => {
    const base = {
        garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0], town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
        discovered: 0, collectedForage: 0, market: 0,
        story: { stage: 0, channel: 0, form: 0, experience: 0, proposal: 0 }, harvested: false,
    };
    const tail = (extra: Partial<Parameters<typeof saveHomestead>[0]>) => homesteadIntent(saveHomestead({ ...base, ...extra }))?.slice(22);
    expect(tail({})).toEqual([]);
    expect(tail({ ferry: 0 })).toEqual([0]);
    expect(tail({ pickups: 1 })).toEqual([0, 1]);
    expect(tail({ town: { ...base.town, cottage: 1 } })).toEqual([0, 0, 1]);
    expect(tail({ bellClues: 1, bellSite: 0, callPending: 0 })).toEqual([0, 0, 0, 1, 0, 0]);
    expect(tail({ ferry: 2, bellClues: 0, bellSite: 0, callPending: 0 })).toEqual([2]);
    expect(tail({ supper: 1, supperSpot: 0 })).toEqual([0, 0, 0, 0, 0, 0, 1, 0]);
    expect(tail({ lessons: 1, practiced: 0, pinnedLesson: 0 })).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
    expect(tail({ pickups: 1, supper: 2, supperSpot: 1 })).toEqual([0, 1, 0, 0, 0, 0, 2, 1]);
    expect(tail({ bellClues: 1 })).toBeUndefined();
    expect(tail({ supper: 1, supperSpot: 0.5 })).toBeUndefined();
    expect(tail({ lessons: 1, practiced: 0 })).toBeUndefined();
});
