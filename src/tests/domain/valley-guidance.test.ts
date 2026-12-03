import { expect, test } from "bun:test";
import { addCreature, emptyRoster, grantCreatureXp } from "../../domain/creature-roster";
import { Ferry, ferrySites } from "../../domain/ferry-quest";
import { Zone } from "../../domain/map";
import { Result, species, trainingDefaults } from "../../domain/progression";
import { Stage } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { hasFerryLead, valleyGuidance } from "../../domain/valley-guidance";

const mosskip = species.findIndex(({ key }) => key === "mosskip");
const roster = addCreature(emptyRoster, mosskip, false)!;
const state = {
    story: { stage: Stage.Complete }, zone: Zone.Farm, market: Market.Open, atmosphere: { phase: 0 },
    training: { ...trainingDefaults, roster }, ferry: Ferry.Waiting, nearPlot: -1, crops: 0, town: { pavilion: 0 },
};

test("the market handoff routes to Nessa and follows each shared ferry objective from other districts", () => {
    const site = (zone: number, [x, z]: readonly [number, number]) => ({ zone, x, z });
    for (const [ferry, target] of [
        [Ferry.Waiting, ferrySites.nessa], [Ferry.Search, ferrySites.lens],
        [Ferry.FoundLens, ferrySites.alder], [Ferry.Ready, ferrySites.nessa],
    ] as const) {
        const facts = { ...state, ferry };
        expect(hasFerryLead(facts)).toBe(true);
        const landing = site(target.zone, target.tile);
        expect(valleyGuidance(facts, -1)?.action).toMatchObject({ kind: "walk", target: landing });
        expect(valleyGuidance(facts, -1, landing)?.action).toBeUndefined();
    }
    const earlier = { ...state, story: { stage: Stage.Arrival }, market: 0 };
    expect(hasFerryLead(earlier)).toBe(false);
    expect(hasFerryLead({ ...earlier, ferry: Ferry.Search })).toBe(true);
});

test.each([Ferry.Creek, Ferry.Ridge])("either restored route connects the Pavilion, crops, companion XP, and Moss Court (%i)", (ferry) => {
    const lit = { ...state, ferry };
    expect(valleyGuidance(lit, -1)).toMatchObject({
        text: expect.stringContaining("Battle Pavilion"), action: { kind: "town" },
    });
    const court = { ...lit, town: { pavilion: 1 } };
    expect(valleyGuidance(court, -1)?.action).toMatchObject({ kind: "walk", target: { zone: Zone.Farm } });
    expect(valleyGuidance({ ...court, nearPlot: 0 }, -1)?.action).toEqual({ kind: "tools" });
    expect(valleyGuidance({ ...court, crops: 1 }, -1)).toMatchObject({
        text: expect.stringContaining("Herb & Fish Chowder"), action: { kind: "town" },
    });
    const trained = { ...court, training: { ...court.training, roster: grantCreatureXp(roster, 24) } };
    expect(valleyGuidance(trained, -1)?.action).toMatchObject({
        kind: "walk", label: "Walk to Moss Court", target: { zone: Zone.Mistwood },
    });
    expect(valleyGuidance(trained, -1, { zone: Zone.Mistwood, x: 9, z: 5 })?.action).toEqual({ kind: "companions" });
    expect(valleyGuidance({ ...trained, training: { ...trained.training, arenaMode: 4, result: Result.Won } }, -1)?.text)
        .toContain("You won at Moss Court");
});
