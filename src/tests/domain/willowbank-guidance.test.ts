import { expect, test } from "bun:test";
import { addCreature, emptyRoster } from "../../domain/creature-roster";
import { Zone } from "../../domain/map";
import { Result, species, trainingDefaults } from "../../domain/progression";
import { Channel, Form, Stage } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { willowbankGuidance } from "../../domain/willowbank-guidance";

const mosskip = species.findIndex(({ key }) => key === "mosskip");
const dewfin = species.findIndex(({ key }) => key === "dewfin");
const fresh = { story: { stage: Stage.Arrival }, zone: Zone.Farm, market: 0, atmosphere: { phase: 0 }, training: trainingDefaults };
const guide = (facts: Parameters<typeof willowbankGuidance>[0], wild = mosskip) => willowbankGuidance(facts, wild);

for (const [channel, form, ending] of [
    [Channel.Clearing, Form.Reedwake, "Reedwake"],
    [Channel.Farm, Form.Rainmantle, "Rainmantle"],
] as const) {
    test(`${ending} hands off from the completed chapter to the same south route and starter`, () => {
        const evolved = { ...fresh, story: { channel, form, stage: Stage.Evolved } };
        expect(guide(evolved, -1)).toBeUndefined();
        const complete = { ...evolved, story: { ...evolved.story, stage: Stage.Complete } };
        expect(guide(complete, -1)).toMatchObject({ text: expect.stringContaining("south farm path to Willowbank"), action: { kind: "map" } });
        const arrived = { ...complete, zone: Zone.Willowbank };
        const [x, z] = species[mosskip]!.tile!;
        expect(guide(arrived, -1)).toMatchObject({
            text: expect.stringContaining("Befriend Mosskip"),
            action: { kind: "walk", target: { zone: Zone.Willowbank, x, z } },
        });
        expect(guide(arrived)).toMatchObject({
            text: expect.stringContaining("Befriend Mosskip in Companions"), action: { kind: "companions" },
        });
    });
}

const atMosskip = { ...fresh, story: { stage: Stage.Complete }, zone: Zone.Willowbank };

test("companion guidance is personal and does not require replacing an existing starter", () => {
    const withDewfin = { ...trainingDefaults, roster: addCreature(emptyRoster, dewfin, false)! };
    expect(guide({ ...atMosskip, training: withDewfin })?.text).toContain("Choose Practice match");
    expect(guide(atMosskip)?.text).toContain("Befriend Mosskip");
    expect(guide({ ...atMosskip, training: { ...withDewfin, result: Result.Active } })?.text).toContain("Finish your current bout");
    expect(guide({ ...atMosskip, training: { ...withDewfin, result: Result.Lost } })?.text).toContain("Choose Continue");
});

test("room progress removes completed market tasks even for someone who never trained", () => {
    const steps = (produce: boolean, dye: boolean, trial: boolean) => [
        { text: "Donate two crops at the market court", done: produce },
        { text: "Inspect the River-dye terraces in southern Lantern Reach", done: dye },
        { text: "Win a Willowbank practice match", done: trial },
    ];
    expect(guide({ ...atMosskip, market: Market.Trial })).toEqual({
        text: "Reopen Willowbank market. If you need crops, plant, water, and harvest at Home Farm using Tools.",
        steps: steps(false, false, true),
    });
    expect(guide({ ...atMosskip, market: Market.Trial | Market.Produce })).toEqual({
        text: "Reopen Willowbank market.",
        steps: steps(true, false, true),
    });
    expect(guide({ ...atMosskip, market: Market.Trial | Market.Dye })?.steps?.filter(({ done }) => !done))
        .toEqual([{ text: "Donate two crops at the market court", done: false }]);
    expect(guide({ ...atMosskip, market: Market.Open })).toEqual({
        text: "Willowbank market restored. Visit at dusk for the lantern stalls.",
    });
    expect(guide({ ...atMosskip, market: Market.Open, atmosphere: { phase: 2 } })?.text).toContain("ridge trail is clear");
});

test("Willowbank still shows the market checklist before the chapter ends", () => {
    expect(guide({ ...fresh, zone: Zone.Willowbank, market: Market.Dye })).toEqual({
        text: "Reopen Willowbank market.",
        steps: [
            { text: "Donate two crops at the market court", done: false },
            { text: "Inspect the River-dye terraces in southern Lantern Reach", done: true },
            { text: "Win a Willowbank practice match", done: false },
        ],
    });
});
