import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { SHINY_BOOSTS, SHINY_ODDS } from "../../domain/breeding";
import { GardenStage, gardenValue } from "../../domain/garden";
import { GARDEN_PLOTS } from "../../domain/map";
import { TrainingAction } from "../../domain/progression";
import { species } from "../../domain/species";
import { CreatureRandom, nextCreatureRoll } from "../../game/creature-random";
import { readTraining } from "../../game/creature-state";
import { farm } from "../../game/farm";
import { PLOT_KEYS } from "../../game/garden-state";
import { applyFarmIntent, validateFarmIntent } from "../../game/handlers";
import { Action, Avatar, GardenPlots, Incubation, Inventory, PlayerStats, Plot } from "../../game/schema";
import { speciesId } from "../fixtures/breeding";
import { personalFixture } from "../fixtures/personal";

const transport: Connection = { send() {}, close() {}, receive: () => [] };
const { garden, path, cap } = SHINY_BOOSTS;
const mosskip = speciesId("mosskip"), dewfin = speciesId("dewfin"), siltwhorl = speciesId("siltwhorl");

test.each([
    { source: "catch", flip: 7, stack: 45, overCap: 90 },
    { source: "hatch", flip: 220, stack: 90, overCap: 173 },
] as const)("$source: fixed rolls prove both boosts, stacking and the cap", async ({ source, flip, stack, overCap }) => {
    const base = SHINY_ODDS[source];
    const cases = [
        { ripe: 0, points: path.points - 1, seed: flip, shiny: false },
        { ripe: 1, points: path.points - 1, seed: flip, shiny: true },
        { ripe: 0, points: path.points, seed: flip, shiny: true },
        { ripe: 2, points: path.points, seed: stack, shiny: true },
        { ripe: GARDEN_PLOTS.length, points: path.points, seed: overCap, shiny: false },
    ];

    for (const row of cases) {
        const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
        const { world } = app;
        try {
            farm.onCreate!(world);
            const [plot] = world.query([Plot]);
            const owner = world.create(), seat = world.create();
            farm.onJoin!(world, owner, transport, 1 as ClientId);
            farm.onJoin!(world, seat, transport, 2 as ClientId);
            // In the shared garden the owner's skill must not count for the acquiring guest.
            world.storage(PlayerStats)[path.key].set(owner, row.points === path.points ? 0 : path.points);

            const rng = world.resource(CreatureRandom);
            rng.seed = row.seed;
            const roll = nextCreatureRoll(world);
            const nextSeed = rng.seed;
            rng.seed = row.seed;
            if (row.seed === flip) {
                expect(roll).toBeGreaterThanOrEqual(base);
                expect(roll).toBeLessThan(base + Math.min(garden.perPlant, path.bonus));
            } else if (row.seed === stack) {
                expect(roll).toBeGreaterThanOrEqual(base + Math.max(row.ripe * garden.perPlant, path.bonus));
                expect(roll).toBeLessThan(base + cap);
            } else {
                expect(roll).toBeGreaterThanOrEqual(base + cap);
                expect(roll).toBeLessThan(base + row.ripe * garden.perPlant + path.bonus);
            }

            const act = (...values: number[]) => {
                const tick = world.time.fixedTick;
                expect(validateFarmIntent({ kind: "operation", values })).toBe(true);
                applyFarmIntent(world, seat, tick, [{ tick, values }]);
            };
            const egg = source === "hatch" ? { parents: [mosskip, dewfin] as const, ticksLeft: 1 } : undefined;
            act(Action.LoadProfile, ...personalFixture({ [path.key]: row.points, egg }));
            world.storage(Inventory).selected.set(seat, 1);
            // Even the baseline has an unwatered Starbloom; its roll must not be boosted.
            PLOT_KEYS.forEach((key, idx) => world.storage(GardenPlots)[key].set(plot!,
                idx < row.ripe ? gardenValue(garden.seed, GardenStage.Ripe) : idx === row.ripe ? gardenValue(garden.seed, GardenStage.Planted) : 0));

            if (source === "catch") {
                const { tile, zone } = species[mosskip]!;
                const [x, z] = tile!;
                world.add(seat, Avatar, { x, z, zone });
                act(TrainingAction.Befriend);
            } else {
                expect(world.has(seat, Incubation)).toBe(true);
                world.step(Time.FIXED_DT);
                expect(world.has(seat, Incubation)).toBe(false);
            }
            const training = readTraining(world, seat);
            expect(training.caughtTotal).toBe(source === "catch" ? 1 : 0);
            expect(training.roster.entries).toEqual([{ species: source === "catch" ? mosskip : siltwhorl, xp: 0, shiny: row.shiny }]);
            expect(rng.seed).toBe(nextSeed);
        } finally {
            app.dispose();
        }
    }
});
