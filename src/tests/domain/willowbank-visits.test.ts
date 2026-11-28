import { expect, test } from "bun:test";
import { ionaWelcome } from "../../domain/iona";
import { isPersonalProgress, personalBaseLength } from "../../domain/personal-save";
import { Form, Stage } from "../../domain/story";
import { addPacked } from "../../domain/valley-items";
import { Market } from "../../domain/valley-events";
import { bondOptions, willowbankGreeting, willowVisitBits, willowVisits } from "../../domain/willowbank-visits";

const facts = { market: Market.Open, phase: 3, dishBag: addPacked(0, willowVisits[0].favorite.dish, 1), bonds: { ellis: 95, vera: 60, partner: 2, notes: 0 } };
const ids = (shop: number, options = facts) => bondOptions(shop, options).map(({ id }) => id);

test("the town, clock, bond, chosen partner and current keeper gate their own visits", () => {
    expect(ids(-1)).toEqual([]);
    expect(ids(0)).toEqual([0, 1, 2]);
    expect(ids(1)).toEqual([3, 4]);
    expect(ids(0, { ...facts, phase: 1 })).toEqual([0]);
    expect(ids(0, { ...facts, phase: 2 })).toEqual([0, 1]);
    expect(bondOptions(0, { ...facts, market: Market.Produce }).map(({ id }) => id)).toEqual([0]);
    const otherDish = addPacked(0, 1, 1);
    expect(ids(0, { ...facts, dishBag: otherDish, phase: 1 })).toEqual([]);
    expect(ids(0, { ...facts, dishBag: 0, bonds: { ...facts.bonds, partner: 3, notes: 1 << 1 } })).toEqual([]);
});

test("authored visits remember the market, buildings and player's chosen branch", () => {
    const town = { atelier: 1, bistro: 1 };
    expect(willowbankGreeting(0, { ...facts, form: Form.Reedwake, town })).toBe(willowVisits[0].market);
    expect(willowbankGreeting(0, { ...facts, phase: 1, form: Form.Reedwake, town })).toContain("reeds you woke");
    expect(willowbankGreeting(1, { ...facts, phase: 1, form: Form.Rainmantle, town })).toContain("beds you watered");
    expect(willowbankGreeting(1, { ...facts, phase: 1, form: Form.Rillkin, town })).toBe(willowVisits[1].workshop);
});

test("Iona's authored welcome responds to local town, path and relationship facts", () => {
    const story = { stage: Stage.Complete, form: Form.Reedwake, channel: 1, proposal: 1, experience: 1 };
    const facts = { bistro: false, marketOpen: false, bond: 10, path: "Explorer" };
    expect(ionaWelcome(story, facts)).toContain("old map");
    expect(ionaWelcome(story, { ...facts, marketOpen: true })).toContain("lamplight");
    expect(ionaWelcome(story, { ...facts, bistro: true, bond: 70 })).toContain("corner table");
    expect(ionaWelcome({ ...story, stage: Stage.Waiting }, facts)).toBeUndefined();
});

test("personal saves accept legacy widths and a bounded scene mask", () => {
    const legacy = Array<number>(personalBaseLength).fill(0);
    expect(isPersonalProgress(legacy)).toBe(true);
    expect(isPersonalProgress([...legacy, willowVisitBits])).toBe(true);
    expect(isPersonalProgress([...legacy, willowVisitBits + 1])).toBe(false);
    expect(isPersonalProgress([...legacy, -1])).toBe(false);
    expect(isPersonalProgress([...legacy, 1, 2])).toBe(false);
});
