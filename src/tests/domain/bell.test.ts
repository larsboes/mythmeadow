import { expect, test } from "bun:test";
import { atBellSite, BellAction as A, bellLead, Clue, type BellState } from "../../domain/bell";
import { homesteadIntent, isHomesteadProgress } from "../../domain/homestead-save";
import { Zone } from "../../domain/map";
import { Channel, FARM_CHANNEL, Form, REED_BANK, Stage } from "../../domain/story";
import { routeTo, valleyAccess } from "../../domain/valley-map";

const story = { stage: Stage.Complete, channel: Channel.Farm, form: Form.Reedwake, proposal: 0, experience: 1 };
const start = { bellClues: 0, bellSite: 0, callPending: 0, bellSender: 0 };
const lead = (bell: BellState, slot = 0) => bellLead(story, bell, slot)!;
const choose = (bell: BellState, id: number, slot = 0) => {
    const option = lead(bell, slot).options.find(option => option.id === id)!;
    return { ...bell, ...option.next };
};

test("the knock follows the channel, not the gift, and waits for chapter one", () => {
    expect(bellLead({ ...story, stage: Stage.Evolved }, start, 0)).toBeUndefined();
    expect(lead(start).options[0]!.site.tile).toEqual(FARM_CHANNEL);
    expect(bellLead({ ...story, channel: Channel.Clearing }, start, 0)!.options[0]!.site.tile).toEqual(REED_BANK);
});

test.each([[A.Watch, A.Listen], [A.Listen, A.Watch]] as const)("pair post %i with %i across seats or visits", (first, second) => {
    const knock = choose(start, A.Follow);
    for (const { site } of lead(knock).options) {
        const { zone, tile: [x, z] } = site;
        expect(atBellSite({ zone, x, z }, site)).toBe(true);
        expect(atBellSite({ zone: Zone.Farm, x, z }, site)).toBe(false);
        expect(atBellSite({ zone, x: x + 2, z }, site)).toBe(false);
        expect(routeTo({ zone: Zone.Farm, x: 3, z: 4 }, { zone, x, z }, valleyAccess(story))).toBeDefined();
    }
    const half = choose(knock, first);
    expect(lead(half).options).toEqual([]);
    expect(lead(half, 1).options.map(option => option.id)).toEqual([second]);
    expect(lead(half, 1).text).not.toContain("shrine");
    const paired = choose(half, second, 1);
    expect(choose({ ...half, bellSender: 0 }, second)).toEqual(paired);
    expect(lead(paired).text).toMatch(/One long knock.*Two quick taps.*shuttered shrine/);
});

test("bell progress has an atomic, bounded tail after the legacy fields", () => {
    const old = { version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0, cottage: 1 },
        discovered: 0, collectedForage: 0, market: 0, story, harvested: true };
    const previous = homesteadIntent(old)!;
    expect(previous).toHaveLength(25);
    expect(isHomesteadProgress(previous)).toBe(true);
    const clues = Clue.Knock | Clue.Stone;
    const saved = homesteadIntent({ ...old, ...start, bellClues: clues })!;
    expect(saved).toEqual([...previous, clues, 0, 0]);
    expect(isHomesteadProgress(saved)).toBe(true);
    expect(homesteadIntent({ ...old, bellClues: null })).toBeUndefined();
    for (const tail of [[1], [1, 0], [Clue.Stone, 0, 0], [256, 0, 0], [1, 3, 0], [1, 0, 1], [1, 0, 2]]) {
        expect(isHomesteadProgress([...previous, ...tail])).toBe(false);
    }
});
