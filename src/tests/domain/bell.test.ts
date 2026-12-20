import { expect, test } from "bun:test";
import { atBellSite, BellAction as A, bellJournal, bellLead, bellSites, Clue, homeEcho, type BellState } from "../../domain/bell";
import { homesteadIntent, isHomesteadProgress } from "../../domain/homestead-save";
import { Zone } from "../../domain/map";
import { Channel, DRY_BED, FARM_CHANNEL, Form, REED_BANK, Stage } from "../../domain/story";
import { routeTo, valleyAccess } from "../../domain/valley-map";

const story = { stage: Stage.Complete, channel: Channel.Farm, form: Form.Reedwake, proposal: 0, experience: 1 };
const start = { bellClues: 0, bellSite: 0, callPending: 0, bellSender: 0, missedReply: 0, bellProposal: 0 };
const lead = (bell: BellState, slot = 0) => bellLead(story, bell, slot)!;
const choose = (bell: BellState, id: number, slot = 0) => {
    const option = lead(bell, slot).options.find(option => option.id === id)!;
    return { ...bell, ...option.next };
};

test("the knock follows the channel, not the gift, and waits for chapter one", () => {
    expect(bellLead({ ...story, stage: Stage.Evolved }, start, 0)).toBeUndefined();
    expect(lead(start).options[0]!.site!.tile).toEqual(FARM_CHANNEL);
    expect(bellLead({ ...story, channel: Channel.Clearing }, start, 0)!.options[0]!.site!.tile).toEqual(REED_BANK);
});

test.each([[A.Watch, A.Listen], [A.Listen, A.Watch]] as const)("pair post %i with %i across seats or visits", (first, second) => {
    const knock = choose(start, A.Follow);
    for (const { site } of lead(knock).options) {
        if (!site) throw new Error("Missing listening post");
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

const paired = choose(choose(choose(start, A.Follow), A.Listen), A.Watch, 1);
const mapped = choose(choose(paired, A.Trace), A.Read, 1);

test("the worn key takes both notes and a tracing at the shrine", () => {
    expect(lead(paired).options.map(option => option.id)).toEqual([A.Trace]);
    const traced = choose(paired, A.Trace);
    const read = lead(traced, 1).options[0]!;
    expect(read.site).toMatchObject({ zone: Zone.LanternReach, name: "The shuttered shrine" });
    expect(choose(traced, A.Read)).toEqual(mapped);
    expect(lead(mapped).text).toContain("shut the gates so the creatures could cross");
    expect(lead(mapped).text).toContain("In the flood, the answer never came");
    expect(isHomesteadProgress([...Array<number>(16).fill(0), Stage.Complete, ...Array<number>(8).fill(0),
        paired.bellClues | Clue.Map, 0, 0])).toBe(false);
});

test.each([
    { form: Form.Reedwake, tile: REED_BANK, verb: "Tap" },
    { form: Form.Rainmantle, tile: DRY_BED, verb: "Drip" },
])("$verb the reply at the gift, not the channel, and retry freely", ({ form, tile, verb }) => {
    const play = (state: BellState) => bellLead({ ...story, form }, state, 0)!;
    const attempt = play(mapped).options.find(option => option.id === A.Long)!;
    expect(attempt.site!.tile).toEqual(tile);
    expect(attempt.label).toContain(verb);
    const missed = { ...mapped, ...attempt.next };
    expect(missed.bellClues).toBe(mapped.bellClues);
    expect(play(missed).text).toContain("Bellstilt stays still");
    const retry = play(missed).options.find(option => option.id === A.Quick)!;
    expect(play({ ...missed, ...retry.next }).text).toContain("Bellstilt echoes");
});

const reply = choose(mapped, A.Quick);

test.each(bellSites)("show the consequence of $name before an irreversible confirmation", site => {
    expect(lead(reply).text).toContain(site.warning);
    const proposed = choose(reply, site.propose, 1);
    expect(lead(proposed).text).toContain(site.warning);
    expect(proposed.bellSite).toBe(0);
    const other = bellSites.find(alternative => alternative.id !== site.id)!;
    const changed = choose(proposed, other.propose);
    expect(lead(changed).options.map(option => option.id)).not.toContain(site.confirm);
    const hung = choose(proposed, site.confirm);
    expect(hung).toMatchObject({ bellSite: site.id, bellProposal: 0 });
    expect(lead(hung).options.some(option => option.id === other.propose)).toBe(false);
});

test.each(bellSites)("one open call by $name waits for another player or visit", site => {
    const hung = choose(choose(reply, site.propose), site.confirm);
    expect(homeEcho(story, hung)).toBeUndefined();
    const waiting = choose(hung, A.Call);
    expect(lead(waiting).options).toEqual([]);
    const answer = lead(waiting, 1);
    expect(answer.options.map(option => option.id)).toEqual([A.Answer]);
    expect(answer.options[0]?.site).toEqual(site.reply);
    expect(answer.text).toContain(site.reply.name);
    const done = choose(waiting, A.Answer, 1);
    expect(done).toEqual(choose({ ...waiting, bellSender: 0 }, A.Answer));
    expect(homeEcho(story, done)).toBe("Tap, tap!");
    expect(homeEcho({ ...story, form: Form.Rainmantle }, done)).toBe("Drip, drip!");
    expect(homeEcho(story, choose(done, A.Call))).toBeUndefined();
});

test("the journal records both sounds, the flood and every unfinished job without recording a proposal", () => {
    const journal = (state: BellState) => bellJournal(story, state).join(" ");
    expect(bellJournal({ ...story, stage: Stage.Evolved }, start)).toEqual([]);
    expect(journal(start)).toContain("Follow the knock");
    expect(journal(choose(choose(start, A.Follow), A.Watch))).toMatch(/Listen at Willowbank.*Two quick taps/);
    expect(journal(paired)).toContain("trace the creek map");
    expect(journal(choose(paired, A.Trace))).toContain("worn key still waits");
    expect(journal(mapped)).toMatch(/In the flood.*Try a reply with Reedwake/);
    const proposed = choose(reply, A.Gate);
    expect(journal(proposed)).toBe(journal(reply));
    const hung = choose(proposed, A.HangGate);
    expect(journal(hung)).toContain("Leave a call");
    const waiting = choose(hung, A.Call);
    expect(journal(waiting)).toMatch(/farm gate.*Answer Nessa from Willowbank’s Ferry lookout/);
    const done = choose(waiting, A.Answer, 1);
    expect(journal(done)).toMatch(/One long knock as the water rises.*Two quick taps.*Nessa heard the answer/);
    expect(journal(done)).not.toContain("still waits");
    expect(journal(choose(done, A.Call))).toMatch(/Nessa heard the answer.*still waits/);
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
