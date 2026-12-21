import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local, type ClientId, type Connection } from "@dylanebert/shallot/multiplayer";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { formatShinyOdds } from "../../client/views/shiny-odds-view";
import { SHINY_BOOSTS, SHINY_ODDS } from "../../domain/breeding";
import { GardenStage, gardenValue } from "../../domain/garden";
import { homesteadIntent } from "../../domain/homestead-save";
import { GARDEN_PLOTS, SEEDS, STARBLOOM_SEED } from "../../domain/map";
import { TrainingAction } from "../../domain/progression";
import { species } from "../../domain/species";
import { VALLEY_WORLD_EVENTS } from "../../domain/valley-events";
import { seedCount } from "../../domain/valley-items";
import { CreatureRandom, nextCreatureRoll } from "../../game/creature-random";
import { readTraining } from "../../game/creature-state";
import { farm, FarmSession } from "../../game/farm";
import { PLOT_KEYS } from "../../game/garden-state";
import { applyFarmIntent, validateFarmIntent } from "../../game/handlers";
import { Action, Avatar, GardenPlots, Incubation, Inventory, PlayerStats, Plot, type FarmClient } from "../../game/schema";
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

/** Open a farm as its owner with a real client. `restore` runs before the appearance, like Continue. */
async function openFarm(run: (farmer: { client: FarmClient; tick(): void; walk(dx: number, dz: number, steps: number): void }) => void,
    restore: (client: FarmClient) => void) {
    const host = await local(farm, { rooms: true, seed: 31, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const app = await createApp({ defaults: false, plugins: [(await host.join(room.code, room.creator)).plugin] });
    try {
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                app.world.step(Time.FIXED_DT);
                app.world.resource(FarmSession).client?.update();
            }
        };
        tick();
        const client = app.world.resource(FarmSession).client!;
        restore(client);
        tick();
        client.chooseAppearance(0);
        tick();
        const walk = (dx: number, dz: number, steps: number) => {
            for (let i = 0; i < steps; i++) { client.move(dx, dz); tick(); }
        };
        run({ client, tick, walk });
    } finally {
        app.dispose();
        host.dispose();
    }
}

test("forage and grow Starbloom for the shiny boost, then Continue and harvest it", async () => {
    const explorerOnly = "Catch 1 in 43 · Hatch 1 in 32";
    const explorerAndPlant = "Catch 1 in 32 · Hatch 1 in 26";
    const odds = (probabilities: string, ripe: number) => [probabilities, `Garden: ${ripe} ripe ${SEEDS[STARBLOOM_SEED]!.name}`,
        `Explorer bonus: unlocked at ${path.points} points`, "Boosts are capped"];
    const stock = 1 + VALLEY_WORLD_EVENTS[path.key].bonus;
    const profile: SavedProfile = {};
    let bed = -1;
    await openFarm(({ client, tick, walk }) => {
        const snap = () => client.snapshot()!;
        const save = () => createProgressSaver("homestead", profile, () => {}, () => {})(snap(), snap().players.find(({ slot }) => slot === snap().ownSlot)!);
        // From the spawn at (3, 4) to the Home Farm wild plant at (0, 6).
        walk(0, 1, 2);
        walk(-1, 0, 3);
        client.forage();
        tick();
        expect(seedCount(snap(), STARBLOOM_SEED)).toBe(stock);
        walk(1, 0, 3);
        walk(0, -1, 1);
        bed = snap().nearPlot;
        expect(bed).toBeGreaterThanOrEqual(0);
        client.plant(bed, STARBLOOM_SEED);
        tick();
        save();
        // The garden plots p0–p4 lead the saved homestead fields.
        expect(homesteadIntent(profile.homestead)?.[bed]).toBe(gardenValue(STARBLOOM_SEED, GardenStage.Planted));
        expect(seedCount(snap(), STARBLOOM_SEED)).toBe(stock - 1);
        expect([...formatShinyOdds(snap())]).toEqual(odds(explorerOnly, 0));
        client.water(bed);
        tick();
        expect(snap().garden[bed]).toBe(gardenValue(STARBLOOM_SEED, GardenStage.Ripe));
        expect([...formatShinyOdds(snap())]).toEqual(odds(explorerAndPlant, 1));
        save();
    }, (client) => client.loadProfile(personalFixture({ [path.key]: path.points })));

    await openFarm(({ client, tick, walk }) => {
        const snap = () => client.snapshot()!;
        expect([...formatShinyOdds(snap())]).toEqual(odds(explorerAndPlant, 1));
        expect(seedCount(snap(), STARBLOOM_SEED)).toBe(stock - 1);
        walk(0, 1, 1);
        expect(snap().nearPlot).toBe(bed);
        client.harvestPlot(bed);
        tick();
        expect(snap().garden[bed]).toBe(0);
        expect([...formatShinyOdds(snap())]).toEqual(odds(explorerOnly, 0));
    }, (client) => {
        client.loadProfile(profile.personal!);
        client.loadHomestead(homesteadIntent(profile.homestead)!);
    });
});
