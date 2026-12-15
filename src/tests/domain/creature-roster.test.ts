import { expect, test } from "bun:test";
import {
    activeCreature, addCreature, emptyRoster, grantCreatureXp, levelFor, levelProgress, nextLevelXp,
    packCreature, ROSTER_CAP, switchCreature, TRAINING_XP_CAP, unpackRoster,
} from "../../domain/creature-roster";
import { species } from "../../domain/species";

const mosskip = species.findIndex(({ key }) => key === "mosskip");

test("same-species roster slots switch and gain XP independently", () => {
    const starter = addCreature(emptyRoster, mosskip, false)!;
    const pair = addCreature(grantCreatureXp(starter, 24), mosskip, true)!;
    expect(activeCreature(pair)).toEqual({ species: mosskip, xp: 24, shiny: false });
    const switched = switchCreature(pair, 1)!;
    expect(activeCreature(switched)).toEqual({ species: mosskip, xp: 0, shiny: true });
    const trained = grantCreatureXp(switched, TRAINING_XP_CAP + 1);
    expect(trained.entries.map(({ xp }) => xp)).toEqual([24, TRAINING_XP_CAP]);
    expect(switched.entries[1]!.xp).toBe(0);
    expect(levelFor(24)).toBe(3);
    expect(nextLevelXp(TRAINING_XP_CAP)).toBeUndefined();
    expect(switchCreature(trained, 1)).toBeUndefined();
    expect(switchCreature(trained, 2)).toBeUndefined();
});

test("packed roster round-trips the full capacity and rejects invalid values", () => {
    let roster = emptyRoster;
    for (let i = 0; i < ROSTER_CAP; i++) roster = addCreature(roster, i % species.length, Boolean(i % 2))!;
    roster = grantCreatureXp(switchCreature(roster, ROSTER_CAP - 1)!, TRAINING_XP_CAP);
    expect(addCreature(roster, mosskip, false)).toBeUndefined();
    expect(addCreature(emptyRoster, species.length, false)).toBeUndefined();
    const words = roster.entries.map(packCreature);
    expect(unpackRoster(roster.activeSlot, words)).toEqual(roster);
    expect(unpackRoster(0, [])).toEqual(emptyRoster);
    expect(unpackRoster(1, [])).toBeUndefined();
    expect(unpackRoster(ROSTER_CAP, words)).toBeUndefined();
    expect(unpackRoster(0, [...words, 0])).toBeUndefined();
    expect(unpackRoster(0, [species.length])).toBeUndefined();
    expect(unpackRoster(0, [packCreature({ species: mosskip, xp: TRAINING_XP_CAP + 1, shiny: true })])).toBeUndefined();
    expect(unpackRoster(0, [-1])).toBeUndefined();
});

test("new wildlife can share packed saves with existing species", () => {
    const tidequorum = unpackRoster(0, [12])!;
    expect(species[activeCreature(tidequorum)!.species]!.key).toBe("tidequorum");
    for (const key of ["cobblecoil", "bellstilt"]) {
        const index = species.findIndex((entry) => entry.key === key);
        const roster = addCreature(tidequorum, index, true)!;
        const restored = unpackRoster(1, roster.entries.map(packCreature))!;
        expect(species[activeCreature(restored)!.species]!.key).toBe(key);
        expect(activeCreature(restored)!.shiny).toBe(true);
        expect(restored.entries[0]).toEqual(tidequorum.entries[0]!);
    }
});

test("level progress counts from the start of the current level and stops at the cap", () => {
    expect(levelProgress(0)).toEqual({ gained: 0, span: nextLevelXp(0) });
    const level = levelFor(30);
    const start = 30 - levelProgress(30).gained;
    expect(levelFor(start)).toBe(level);
    expect(levelFor(start - 1)).toBe(level - 1);
    expect(start + levelProgress(30).span!).toBe(nextLevelXp(30));
    expect(levelProgress(TRAINING_XP_CAP).span).toBeUndefined();
});
