import { describe, expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { defaultWardrobe, encodeWardrobe } from "../../domain/characters";
import { TOWN_BUILDINGS } from "../../domain/map";
import { readStorage, writeStorage } from "../../client/storage/local";
import { applyAppearance, applyLoadProfile, readHomestead } from "../../game/homestead";
import { farm } from "../../game/farm";
import { applyFarmIntent } from "../../game/handlers";
import { Action, Avatar, Inventory, Plot, PlayerStats, TownState } from "../../game/schema";
import { personalFixture } from "../fixtures/personal";

const transport: Connection = { send() {}, close() {}, receive: () => [] };

describe("client local storage wrapper", () => {
    test("readStorage and writeStorage safely handle missing global localStorage", () => {
        expect(readStorage("fablefurrow:missing")).toBeNull();
        expect(writeStorage("fablefurrow:missing", "value")).toBe(false);
    });
});

describe("homestead & profile room helpers", () => {
    test("a guest can contribute to the farm after choosing a character", async () => {
        const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
        try {
            const { world } = app;
            farm.onCreate?.(world);
            const [plot] = world.query([Plot]);
            const owner = world.create();
            const guest = world.create();
            farm.onJoin?.(world, owner, transport, 1 as ClientId);
            farm.onJoin?.(world, guest, transport, 2 as ClientId);

            const tick = world.time.fixedTick;
            const style = Object.values(encodeWardrobe(defaultWardrobe).slots);
            const pavilion = TOWN_BUILDINGS.findIndex(({ id }) => id === "pavilion");
            const build = { tick, values: [Action.BuildTown, pavilion] };
            applyFarmIntent(world, owner, tick, [{ tick, values: [Action.Appearance, 0, ...style] }]);
            applyFarmIntent(world, guest, tick, [build]);
            expect(world.get(plot!, TownState)?.pavilion).toBe(0);

            applyFarmIntent(world, guest, tick, [{ tick, values: [Action.Appearance, 1, ...style] }, build]);
            expect(world.get(guest, Inventory)?.selected).toBe(1);
            expect(world.get(plot!, TownState)?.pavilion).toBe(1);
        } finally {
            app.dispose();
        }
    });

    test("leaving during the join preserves the shared crop", async () => {
        const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
        try {
            const { world } = app;
            farm.onCreate?.(world);
            const [plot] = world.query([Plot]);
            world.storage(Plot).harvested.set(plot!, 1);
            const tick = world.time.fixedTick;
            const seat = world.create();
            const id = 1 as ClientId;
            farm.onJoin?.(world, seat, transport, id);
            applyFarmIntent(world, seat, tick, [{ tick, values: [Action.LoadProfile, ...personalFixture({ crops: 1 })] }]);
            expect(world.get(seat, Inventory)).toMatchObject({ crops: 1, selected: 0 });
            farm.onLeave?.(world, seat, id);
            expect(world.get(plot!, Plot)?.harvested).toBe(1);
        } finally {
            app.dispose();
        }
    });

    test("applyAppearance sets wardrobe once and marks seat selected", async () => {
        const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
        try {
            const world = app.world;
            farm.onCreate?.(world);
            const [plot] = world.query([Plot]);
            expect(plot).toBeDefined();

            const seat = world.create();
            farm.onJoin?.(world, seat, transport, 1 as ClientId);
            const encoded = encodeWardrobe({ ...defaultWardrobe, coat: 2, hair: 3 });
            const values = [0, 1, ...Object.values(encoded.slots)];

            applyAppearance(world, seat, values);
            expect(world.get(seat, Inventory)!.selected).toBe(1);
            expect(world.get(seat, Avatar)!.appearance).toBe(1);

            // Subsequent applyAppearance should be ignored once selected
            applyAppearance(world, seat, [0, 4, ...Object.values(encoded.slots)]);
            expect(world.get(seat, Avatar)!.appearance).toBe(1);

            // applyLoadProfile restores crops, stats, and locks personal restore
            const profileValues = [0, 3, 2, 40, 5, 6, 7, 8, 120, 20, 30, 40, 1, 1, 0, 10, 0, 0, 0, 0, 0, 1];
            applyLoadProfile(world, seat, world.time.fixedTick, profileValues);
            expect(world.get(seat, Inventory)!.crops).toBe(3);
            expect(world.get(seat, PlayerStats)!.rankXp).toBe(40);

            const saved = readHomestead(world, plot!);
            expect(saved.version).toBeGreaterThan(0);
        } finally {
            app.dispose();
        }
    });
});
