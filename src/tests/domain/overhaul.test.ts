import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { decodeWardrobe, defaultWardrobe, encodeWardrobe, HOME_WARDROBE } from "../../domain/characters";
import { districtArena } from "../../domain/district-arenas";
import { farm, FarmSession } from "../../game/farm";
import { homesteadIntent, saveHomestead } from "../../domain/homestead-save";
import { FARM_GATE, forageNear, regionLandmarks, TRAIL_GATE, Zone } from "../../domain/map";
import { Result, TrainingAction } from "../../domain/progression";
import { Market, valleyAtmosphere } from "../../domain/valley-events";
import { districtTile, marketSquare, ridgeFarm, ridgeMistwood, routeTo, valleyAccess, worldTile, type ValleyPosition } from "../../domain/valley-map";
import { nightKeepers } from "../../domain/willowbank";

test("adjacent outdoor gates share a world tile step and rain reveals Raincap", () => {
    const [farmX, farmZ] = worldTile(Zone.Farm, ...FARM_GATE);
    const [trailX, trailZ] = worldTile(Zone.Willowbank, ...TRAIL_GATE);
    expect([trailX - farmX, trailZ - farmZ]).toEqual([0, 1]);
    expect(districtTile(trailX, trailZ)).toEqual({ zone: Zone.Willowbank, x: TRAIL_GATE[0], z: TRAIL_GATE[1] });
    expect(valleyAtmosphere(7_200)).toMatchObject({ time: "dusk", weather: "clear" });
    expect(valleyAtmosphere(14_400)).toMatchObject({ time: "day", weather: "rain" });
    expect(forageNear(Zone.LanternReach, 9, 17, 0)).toBe(-1);
    expect(forageNear(Zone.LanternReach, 9, 17, 0, true)).toBeGreaterThanOrEqual(0);
});

test("old wardrobes and homesteads load alongside versioned saves", () => {
    const oldWardrobe = [1, 3, 2, 1, 2, 0, 3, 1, 1, 6, 2, 5];
    const look = decodeWardrobe(oldWardrobe)!;
    expect(look).toMatchObject({ coat: 1, hairStyle: 2, trousers: 6, eyewear: 0, outerwear: 0 });
    expect(decodeWardrobe(encodeWardrobe({ ...look, eyewear: 1, earrings: 2 }))).toMatchObject({ eyewear: 1, earrings: 2 });
    const legacy = Array.from({ length: 15 }, () => 0);
    expect(homesteadIntent(legacy)).toEqual(legacy);
    expect(homesteadIntent({ version: 99 })).toBeUndefined();
});

// Four full client apps tick one room. Locally the test runs in about 1.5 s; CI runners took
// 5.5 s on 2026-12-15 (runs on 9ed6c35 and 0cfa982), past Bun's 5 s default. The timeout
// only stops a hung test. It is not a budget.
const FOUR_PLAYER_TIMEOUT_MS = 20_000;

test("four players share crossing, market contributions, a waypoint and the return route", async () => {
    const host = await local(farm, { rooms: true, seed: 31, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const apps: Awaited<ReturnType<typeof createApp>>[] = [];
    try {
        for (let index = 0; index < 4; index++) {
            const seat = await host.join(room.code, index === 0 ? room.creator : undefined);
            apps.push(await createApp({ defaults: false, plugins: [seat.plugin] }));
        }
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                for (const app of apps) {
                    app.world.step(Time.FIXED_DT);
                    app.world.resource(FarmSession).client?.update();
                }
            }
        };
        tick();
        const players = apps.map((app) => app.world.resource(FarmSession).client!);
        const [farmer, explorer, trainer, witness] = players as [typeof players[number], typeof players[number], typeof players[number], typeof players[number]];
        for (const [index, player] of players.entries()) player.chooseAppearance(index);
        tick();
        const snapshot = (player: typeof farmer) => player.snapshot()!;
        const position = (player: typeof farmer) => snapshot(player).players.find(({ slot }) => slot === snapshot(player).ownSlot)!;
        const go = (player: typeof farmer, target: ValleyPosition) => {
            const { story, market } = snapshot(player);
            const path = routeTo(position(player), target, valleyAccess(story, market));
            expect(path).toBeDefined();
            for (const [dx, dz] of path!) {
                player.move(dx, dz);
                tick();
            }
            expect(position(player)).toMatchObject(target);
        };

        const personal = Array.from({ length: 21 }, (_, index) => index === 0 ? 2 : 0);
        farmer.loadProfile(personal);
        tick();
        farmer.donate();
        explorer.travel(Zone.LanternReach);
        tick();
        expect(position(explorer).zone).toBe(Zone.Farm);
        expect(snapshot(farmer).crops).toBe(2);

        const style = { ...defaultWardrobe, eyewear: 1, earrings: 2, outerwear: 1, hairStyle: 10 };
        farmer.restyle(HOME_WARDROBE, style);
        explorer.ping(Zone.LanternReach);
        tick();
        expect(snapshot(witness).waypoints).toContainEqual({ slot: snapshot(explorer).ownSlot, zone: Zone.LanternReach });
        expect(snapshot(witness).players.find(({ slot }) => slot === snapshot(farmer).ownSlot)).toMatchObject(style);

        go(farmer, { zone: Zone.Willowbank, x: marketSquare[0], z: marketSquare[1] });
        farmer.donate();
        tick();
        farmer.loadProfile(personal);
        farmer.donate();
        tick();
        expect(snapshot(farmer).crops).toBe(0);
        expect(snapshot(witness).market).toBe(Market.Produce);

        go(trainer, { zone: Zone.Willowbank, x: 5, z: 2 });
        for (const action of [TrainingAction.Befriend, TrainingAction.Challenge,
            TrainingAction.Strike, TrainingAction.Strike, TrainingAction.Strike]) {
            trainer.train(action);
            tick();
        }
        expect(snapshot(trainer).training.result).toBe(Result.Won);
        expect(snapshot(witness).market).toBe(Market.Produce | Market.Trial);
        trainer.train(TrainingAction.Leave);
        tick();
        trainer.train(TrainingAction.DistrictArena);
        tick();
        expect(snapshot(trainer).training.result).toBe(Result.Idle);
        const reedRing = districtArena(Zone.Willowbank)!;
        go(trainer, { zone: reedRing.zone, x: reedRing.tile[0], z: reedRing.tile[1] });
        trainer.train(TrainingAction.DistrictArena);
        tick();
        expect(snapshot(trainer).training).toMatchObject({ result: Result.Active, arenaMode: reedRing.mode });
        expect(snapshot(witness).training.result).toBe(Result.Idle);
        trainer.train(TrainingAction.Leave);
        tick();

        const dye = regionLandmarks.find(({ name }) => name === "River-dye terraces")!;
        go(explorer, { zone: dye.zone, x: dye.tile[0], z: dye.tile[1] });
        explorer.explore();
        tick();
        expect(snapshot(witness).market).toBe(Market.Open);
        expect(snapshot(witness).atmosphere).toEqual(snapshot(explorer).atmosphere);

        const mossCourt = districtArena(Zone.Mistwood)!;
        go(trainer, { zone: mossCourt.zone, x: mossCourt.tile[0], z: mossCourt.tile[1] });
        trainer.train(TrainingAction.DistrictArena);
        tick();
        expect(snapshot(trainer).training.result).toBe(Result.Idle);
        witness.buildTown(3); // Shared Battle Pavilion.
        tick();
        trainer.train(TrainingAction.DistrictArena);
        tick();
        expect(snapshot(trainer).training).toMatchObject({ result: Result.Active, arenaMode: mossCourt.mode });
        trainer.train(TrainingAction.Leave);
        tick();

        go(explorer, { zone: Zone.Mistwood, x: ridgeMistwood[0], z: ridgeMistwood[1] });
        explorer.move(-1, 0);
        tick();
        expect(position(explorer)).toMatchObject({ zone: Zone.Farm, x: ridgeFarm[0], z: ridgeFarm[1] });
        explorer.travel(Zone.LanternReach);
        tick();
        expect(position(explorer).zone).toBe(Zone.LanternReach);

        for (let i = 0; i < 450 && snapshot(farmer).atmosphere.phase < 2; i++) tick();
        expect(snapshot(farmer).atmosphere.time).toBe("dusk");
        go(farmer, { zone: Zone.Willowbank, x: 5, z: 4 }); // Within the daytime tailor range.
        farmer.restyle(0, defaultWardrobe);
        tick();
        expect(position(farmer).eyewear).toBe(style.eyewear);
        const [x, z] = nightKeepers[0];
        go(farmer, { zone: Zone.Willowbank, x, z });
        farmer.restyle(0, defaultWardrobe);
        tick();
        expect(position(farmer).eyewear).toBe(defaultWardrobe.eyewear);

        const previous = saveHomestead(snapshot(witness));
        const restoredRoom = host.create()!;
        const otherSeat = await host.join(restoredRoom.code, restoredRoom.creator);
        const otherApp = await createApp({ defaults: false, plugins: [otherSeat.plugin] });
        apps.push(otherApp);
        tick();
        const returning = otherApp.world.resource(FarmSession).client!;
        returning.chooseAppearance(0);
        returning.loadHomestead(homesteadIntent(previous)!);
        tick();
        expect(snapshot(returning)).toMatchObject({ market: Market.Open, discovered: previous.discovered, story: previous.story });
    } finally {
        for (const app of apps) app.dispose();
        host.dispose();
    }
}, FOUR_PLAYER_TIMEOUT_MS);
