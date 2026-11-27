import { expect, test } from "bun:test";
import { activeWorldEvents, VALLEY_WORLD_EVENTS, WORLD_EVENT_THRESHOLD, worldEventBonus } from "../../domain/valley-events";
import { activeWildSpawns, EXTRA_WILD_SPAWNS, wildNear } from "../../domain/progression";
import { Zone } from "../../domain/zone";

test("each path starts its own world event at the threshold, independent of the other paths", () => {
    const T = WORLD_EVENT_THRESHOLD;
    expect(activeWorldEvents({ steward: T - 1, tactician: 2, explorer: 1, patron: 0 })).toEqual([]);
    expect(activeWorldEvents({ steward: T, tactician: 0, explorer: 0, patron: 0 })).toEqual([VALLEY_WORLD_EVENTS.steward]);
    // A tie or a non-dominant path does not block an event.
    expect(activeWorldEvents({ steward: T, tactician: T, explorer: 0, patron: T + 9 }).map(({ path }) => path))
        .toEqual(["steward", "tactician", "patron"]);
    expect(worldEventBonus({ steward: 0, tactician: 0, explorer: T, patron: 0 }, "explorer")).toBe(VALLEY_WORLD_EVENTS.explorer.bonus);
    expect(worldEventBonus({ steward: 0, tactician: 0, explorer: T - 1, patron: 0 }, "explorer")).toBe(0);
});

test("weather- and time-driven wild spawns appear only under matching conditions", () => {
    expect(EXTRA_WILD_SPAWNS.length).toBeGreaterThanOrEqual(4);
    // Rain-only Dewfin in Clover Hollow
    expect(wildNear(Zone.CloverHollow, 11, 13, "clear", "day")).toBe(-1);
    expect(wildNear(Zone.CloverHollow, 11, 13, "rain", "day")).toBe(3);
    // Dusk/Starlight Glowmoth in Willowbank
    expect(activeWildSpawns(Zone.Willowbank, "clear", "day").some((s) => s.tile[0] === 18)).toBe(false);
    expect(activeWildSpawns(Zone.Willowbank, "clear", "dusk").some((s) => s.tile[0] === 18)).toBe(true);
});
