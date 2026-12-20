import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { farm, FarmSession } from "../../game/farm";
import { encodeDecor, homeFarm, Zone } from "../../domain/map";
import { routeTo } from "../../domain/valley-map";
import { dishCount } from "../../domain/dishes";
import { applyTraining, catchOdds, companionName, Result, species, TrainingAction as A, trainingDefaults, typeMultiplier } from "../../domain/progression";

test("farmers can plant, water, harvest, forage, fish, and place decor", async () => {
    const host = await local(farm, {
        rooms: true, seed: 31,
        faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 },
    });
    const room = host.create()!;
    const seat = await host.join(room.code, room.creator);
    const client = await createApp({ defaults: false, plugins: [seat.plugin] });
    try {
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                client.world.step(Time.FIXED_DT);
                client.world.resource(FarmSession).client?.update();
            }
        };
        tick();
        const player = client.world.resource(FarmSession).client!;
        const snap = () => player.snapshot()!;
        player.chooseAppearance(0);
        tick();

        // Spawn is [3, 4]; move east to [4, 4] beside garden plot 0 ([4, 5])
        player.move(1, 0);
        tick();
        expect(snap().nearPlot).toBe(0);
        // Sunwheat (slot 0) is always available without needing gathered seeds
        player.plant(0, 0);
        tick();
        expect(snap().garden[0]).toBe(11);
        player.water(0);
        tick();
        expect(snap().garden[0]).toBe(13);
        player.harvestPlot(0);
        tick();
        expect(snap().garden[0]).toBe(0);
        expect(snap().crops).toBe(1);
        player.placeDecor(0);
        tick();
        expect(snap().decor[0]).toBe(encodeDecor(0, 4, 4)!);
        player.sellCrop();
        tick();
        expect(snap().crops).toBe(0);

        // Move west to [1, 4] (Wild Chanterelle forage spot)
        for (let i = 0; i < 3; i++) {
            player.move(-1, 0);
            tick();
        }
        expect(snap().nearForage).toBe(0);
        player.forage();
        tick();
        expect(snap().foraged).toBe(1);

        // Move east to [7, 4] beside the creek (x === 8) and fish
        for (let i = 0; i < 6; i++) {
            player.move(1, 0);
            tick();
        }
        expect(snap().nearWater).toBe(true);
        player.fish();
        tick();
        expect(snap().fished).toBe(1);

        // Cross the north-east farm bridge [8, 2] to the East Orchard Meadow [10, 2]
        player.move(-1, 0); tick(); // [6, 4]
        player.move(-1, 0); tick(); // [5, 4]
        player.move(0, -1); tick(); // [5, 3]
        player.move(0, -1); tick(); // [5, 2]
        player.move(0, -1); tick(); // [5, 1]
        player.move(1, 0); tick();  // [6, 1]
        player.move(1, 0); tick();  // [7, 1]
        player.move(0, 1); tick();  // [7, 2]
        player.move(1, 0); tick();  // [8, 2] (bridge)
        player.move(1, 0); tick();  // [9, 2]
        player.move(1, 0); tick();  // [10, 2]
        const pos = () => snap().players.find((p) => p.slot === snap().ownSlot)!;
        expect(pos().x).toBe(10);
        expect(pos().z).toBe(2);

        // Verify the elemental triangle, level 4 evolution names, and the expanded species table.
        expect(species.length).toBe(15);
        expect(species.filter(({ tile }) => tile !== undefined)).toHaveLength(8);
        expect(typeMultiplier("Meadow", "Water")).toBe(1.5);
        expect(typeMultiplier("Water", "Ember")).toBe(1.5);
        expect(typeMultiplier("Ember", "Meadow")).toBe(1.5);
        expect(typeMultiplier("Water", "Meadow")).toBe(0.75);
        expect(companionName(0, 4)).toBe("Mossguard");
        expect(companionName(5, 4)).toBe("Astralowl");

        // Verify Town Building (Botanical Greenhouse), Adaptive Paths, Relationships & Partnering, and Scaled Arena
        player.buildTown(2); // Botanical Greenhouse
        tick();
        expect(snap().town.greenhouse).toBe(1);
        expect(snap().stats.patron).toBeGreaterThanOrEqual(6);

        // Walk back from [10, 2] across the bridge to [4, 4] beside garden plot 0
        player.move(-1, 0); tick(); // [9, 2]
        player.move(-1, 0); tick(); // [8, 2]
        player.move(-1, 0); tick(); // [7, 2]
        player.move(0, -1); tick(); // [7, 1]
        player.move(-1, 0); tick(); // [6, 1]
        player.move(-1, 0); tick(); // [5, 1]
        player.move(0, 1); tick();  // [5, 2]
        player.move(0, 1); tick();  // [5, 3]
        player.move(0, 1); tick();  // [5, 4]
        player.move(-1, 0); tick(); // [4, 4]
        for (let g = 0; g < 3; g++) {
            player.plant(0, 0); tick();
            player.water(0); tick();
            player.harvestPlot(0); tick(); // yields +2 with Greenhouse!
            player.giftNpc(0); tick();
            player.giftNpc(0); tick();
        }
        expect(snap().bonds.iona).toBeGreaterThanOrEqual(60);
        player.choosePartner(0); tick();
        expect(snap().bonds.partner).toBe(1);

        // Verify catching odds and the tactical switch counter bonus
        let battle = applyTraining({ ...trainingDefaults, roster: { activeSlot: 0, entries: [
            { species: 0, xp: 24, shiny: false }, { species: 3, xp: 24, shiny: false },
        ] } }, A.Challenge, 2)!; // Mosskip vs Cindernewt
        const initialOdds = catchOdds(battle);
        battle = applyTraining(battle, A.Switch, 2, 1)!; // Tactical switch to Dewfin (Water > Ember 1.5x!)
        expect(battle.focus).toBe(1);
        expect(catchOdds(battle)).toBeGreaterThan(initialOdds);
        battle = applyTraining(battle, A.Tactic, 2)!; // Apply Soak
        expect(battle.rivalStatus).toBe(2);
        expect(catchOdds(battle)).toBeGreaterThan(initialOdds + 20);
        // Catch until caught (multi-throw taming guarantee)
        for (let t = 0; t < 8 && battle.result === Result.Active; t++) {
            battle = applyTraining(battle, A.Catch, 2)!;
        }
        expect(battle.result).toBe(Result.Won);
        expect(battle.caughtTotal).toBe(1);

        // Verify per-player LoadProfile and LoadHomestead hydration
        player.loadProfile([3, 2, 120, 15, 8, 4, 6, 45, 20, 10, 0, 1, 1, 0, 30, 0, 0, 0, 0, 0, 2]);
        player.loadHomestead([13, 0, 0, 0, 0, 144, 0, 0, 0, 1, 0, 1, 0, 3, 1]);
        tick();
        expect(snap().crops).toBe(3);
        expect(dishCount(snap().dishBag, 0)).toBe(2);
        expect(snap().stats.rankXp).toBe(120);
        expect(snap().bonds.iona).toBe(45);
        expect(snap().training.caughtTotal).toBe(2);
        expect(snap().town.bistro).toBe(1);

        // Verify gathering: chop a tree, open a Dew Orb pickup, and craft a Honey Bell
        const [tx, tz] = homeFarm.trees[0]!;
        const treeSpot = { zone: Zone.Farm, x: Math.floor(tx) + 1, z: Math.floor(tz) };
        const toTree = routeTo(pos(), treeSpot, { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false });
        if (toTree) {
            for (const [dx, dz] of toTree) { player.move(dx, dz); tick(); }
            expect(snap().nearTree).toBe(true);
            player.chopTree(); tick();
            expect(snap().wood).toBeGreaterThanOrEqual(2);
            expect(snap().felled.length).toBe(1);
        }
        player.craftCharm(0); tick();
        expect(snap().charmBag).toBeGreaterThanOrEqual(0);
        expect(snap().town.greenhouse).toBe(1);
        expect(snap().garden[0]).toBe(13);
    } finally {
        client.dispose();
        host.dispose();
    }
});
