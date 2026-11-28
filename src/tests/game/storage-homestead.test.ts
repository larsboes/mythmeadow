import { describe, expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { defaultWardrobe, encodeWardrobe } from "../../domain/characters";
import { readStorage, writeStorage } from "../../client/storage/local";
import { applyAppearance, applyLoadProfile, readHomestead } from "../../game/homestead";
import { farm } from "../../game/farm";
import { Avatar, Inventory, Plot, PlayerStats } from "../../game/schema";

describe("client local storage wrapper", () => {
    test("readStorage and writeStorage safely handle missing global localStorage", () => {
        expect(readStorage("fablefurrow:missing")).toBeNull();
        expect(writeStorage("fablefurrow:missing", "value")).toBe(false);
    });
});

describe("homestead & profile room helpers", () => {
    test("applyAppearance sets wardrobe once and marks seat selected", async () => {
        const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
        try {
            const world = app.world;
            farm.onCreate?.(world);
            const [plot] = world.query([Plot]);
            expect(plot).toBeDefined();

            const seat = world.create();
            const transport: Connection = { send() {}, close() {}, receive: () => [] };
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
