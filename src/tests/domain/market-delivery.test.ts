import { expect, test } from "bun:test";
import { Zone } from "../../domain/map";
import { deliveryVolunteer } from "../../domain/market-delivery";
import { Market } from "../../domain/valley-events";
import { courtApproach } from "../../domain/willowbank";
import { marketChecklist } from "../../domain/willowbank-guidance";

const player = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1], slot: 0 };

test("the market checklist follows each shared bit, including the full two-crop delivery", () => {
    expect(marketChecklist(Market.Trial)).toEqual([
        { key: Market.Produce, label: "Crops donated: 0/2", done: false },
        { key: Market.Dye, label: "Inspect the River-dye terraces", done: false },
        { key: Market.Trial, label: "Win a Willowbank practice match", done: true },
    ]);
    const delivered = marketChecklist(Market.Produce | Market.Dye);
    expect(delivered[0]?.label).toBe("Crops donated: 2/2");
    expect(delivered.map(step => step.done)).toEqual([true, true, false]);
    expect(marketChecklist(Market.Open).every(step => step.done)).toBe(true);
});

test("players can take over at the court, but a stale withdrawal cannot cancel a friend's trip", () => {
    expect(deliveryVolunteer(0, -1, player, true)).toBe(0);
    expect(deliveryVolunteer(Market.Trial, 0, player, true)).toBe(0);
    expect(deliveryVolunteer(Market.Dye, 0, { ...player, slot: 1 }, true)).toBe(1);
    expect(deliveryVolunteer(0, 1, player, false)).toBe(1);
    expect(deliveryVolunteer(0, 0, player, false)).toBe(-1);
    expect(deliveryVolunteer(0, 1, { ...player, zone: Zone.Farm }, true)).toBe(1);
    expect(deliveryVolunteer(0, -1, { ...player, x: 10 }, true)).toBe(-1);
    expect(deliveryVolunteer(Market.Produce, -1, player, true)).toBe(-1);
});
