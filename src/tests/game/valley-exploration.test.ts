import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { characters, defaultWardrobe, wardrobe, HOME_WARDROBE, collectionClothes, collectionHair, styleCollections } from "../../domain/characters";
import { farm, FarmSession } from "../../game/farm";
import { CreatureRandom } from "../../game/creature-random";
import { FARM_GATE, styleShops, Zone } from "../../domain/map";
import { routeTo, type ValleyPosition } from "../../domain/valley-map";
import { levelFor } from "../../domain/creature-roster";
import { Result, TrainingAction as A, xpFor } from "../../domain/progression";

test("an explorer reaches Lantern Reach, earns levels, and recruits a second companion", async () => {
    const host = await local({
        ...farm,
        onCreate(world) {
            farm.onCreate?.(world);
            // The seeded local transport does not control the room's creature rolls.
            world.resource(CreatureRandom).seed = 31;
        },
    }, {
        rooms: true, seed: 31,
        faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 },
    });
    const room = host.create()!;
    const firstSeat = await host.join(room.code, room.creator);
    const secondSeat = await host.join(room.code);
    const thirdSeat = await host.join(room.code);
    const third = await createApp({ defaults: false, plugins: [thirdSeat.plugin] });
    const first = await createApp({ defaults: false, plugins: [firstSeat.plugin] });
    const second = await createApp({ defaults: false, plugins: [secondSeat.plugin] });
    try {
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                for (const app of [first, second, third]) {
                    app.world.step(Time.FIXED_DT);
                    app.world.resource(FarmSession).client?.update();
                }
            }
        };
        tick();
        const player = first.world.resource(FarmSession).client!;
        const friend = second.world.resource(FarmSession).client!;
        const own = () => player.snapshot()!;
        const position = () => own().players.find(({ slot }) => slot === own().ownSlot)!;
        const train = (action: number, target?: number) => {
            player.train(action, target);
            tick();
        };
        const move = (x: number, z: number, count = 1) => {
            for (let i = 0; i < count; i++) {
                player.move(x, z);
                tick();
            }
        };

        const go = (target: ValleyPosition) => {
            const route = routeTo(position(), target, { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false })!;
            for (const [x, z] of route) move(x, z);
            expect(position()).toMatchObject(target);
        };
        const goShop = (index: 0 | 1) => {
            const [x, z] = styleShops[index].tile;
            go({ zone: Zone.Willowbank, x, z });
        };

        const style = { ...defaultWardrobe, stature: 4, hips: 7, ornament: 2,
            coat: 2, hair: 4, skin: 3, headwear: 1, hairStyle: 3, face: 2,
            eyes: 1, marks: 1, top: 2, trousers: 3, footwear: 2, accessory: 4,
        };
        player.chooseAppearance(2, { ...style, eyes: 99 });
        tick();
        expect(own().selected).toBe(false);
        player.chooseAppearance(2, style);
        tick();
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, appearance: 2, ...style }),
        ]));
        const mei = characters.findIndex(({ name }) => name === "Mei");
        friend.chooseAppearance(mei);
        tick();
        expect(own().players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: friend.snapshot()!.ownSlot, appearance: mei }),
        ]));

        const photographer = third.world.resource(FarmSession).client!;
        const linnea = characters.findIndex(row => row.name === "Linnea");
        photographer.chooseAppearance(linnea);
        tick();
        const slot = photographer.snapshot()!.ownSlot;
        expect(own().players).toContainEqual(expect.objectContaining({ slot, appearance: linnea, top: 0 }));
        for (const label of wardrobe.top.slice(28)) {
            const top = wardrobe.top.indexOf(label);
            photographer.restyle(HOME_WARDROBE, { ...defaultWardrobe, top });
            tick();
            expect(friend.snapshot()!.players).toContainEqual(expect.objectContaining({ slot, appearance: linnea, top }));
        }

        for (const label of ["Gallery Day", "Harbour Walk", "Coastal Express", "Sunday Social", "Cider Terrace"] as const) {
            const style = { ...defaultWardrobe, top: wardrobe.top.indexOf(label) };
            player.restyle(HOME_WARDROBE, style);
            tick();
            expect(friend.snapshot()!.players).toContainEqual(expect.objectContaining({ slot: own().ownSlot, ...style }));
        }
        const travel = { ...defaultWardrobe, top: wardrobe.top.indexOf("Wayfarer"),
            footwear: wardrobe.footwear.indexOf("Pumps"), waist: 3 };
        player.restyle(HOME_WARDROBE, travel);
        tick();
        expect(friend.snapshot()!.players).toContainEqual(expect.objectContaining({ slot: own().ownSlot, ...travel }));
        player.restyle(HOME_WARDROBE, { ...travel, top: wardrobe.top.length });
        tick();
        expect(position()).toMatchObject(travel);
        player.restyle(HOME_WARDROBE, { ...travel, footwear: wardrobe.footwear.length });
        tick();
        expect(position()).toMatchObject(travel);

        const adjusted = { ...style, stature: 2, ornament: 4, bootFinish: 1 };
        player.restyle(HOME_WARDROBE, adjusted);
        tick();
        expect(friend.snapshot()!.players).toContainEqual(expect.objectContaining({ slot: own().ownSlot, ...adjusted }));
        player.restyle(HOME_WARDROBE, style);
        tick();
        const autumn = styleCollections[0];
        const autumnLook = { ...style, ...autumn.clothes, ...autumn.hair };
        player.restyle(0, autumnLook);
        tick();
        expect(position()).toMatchObject(style);

        train(A.Befriend);
        expect(own().training.roster.entries).toHaveLength(0);
        move(0, 1, FARM_GATE[1] - 3);
        expect(position()).toMatchObject({ x: 6, z: 0, zone: Zone.Willowbank });
        move(0, 1, 2);
        player.restyle(1, autumnLook);
        tick();
        expect(position()).toMatchObject(style);
        goShop(0);
        player.restyle(0, { ...autumnLook, top: 99 });
        tick();
        expect(position()).toMatchObject(style);
        player.restyle(0, { ...autumnLook, stature: 1, hips: 1, ornament: 1, independentHair: 1 });
        tick();
        expect(position()).toMatchObject({ ...style, ...autumn.clothes });
        goShop(1);
        player.restyle(1, { ...autumnLook, top: 7 });
        tick();
        expect(position()).toMatchObject(autumnLook);
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, appearance: 2, ...autumnLook }),
        ]));
        const personal = styleCollections[3];
        const personalLook = { ...autumnLook, ...collectionClothes(personal, 2), ...collectionHair(personal, 2), independentHair: 1 };
        player.restyle(1, personalLook);
        tick();
        expect(position()).toMatchObject({ top: autumn.clothes.top, hairStyle: personalLook.hairStyle });
        goShop(0);
        player.restyle(0, { ...personalLook, independentHair: 0 });
        tick();
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, appearance: 2, ...personalLook }),
        ]));
        go({ zone: Zone.Willowbank, x: 5, z: 2 });
        train(A.Befriend);
        expect(own().training.roster.entries).toHaveLength(1);
        expect(friend.snapshot()!.training.roster.entries).toHaveLength(0);
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, activeCompanion: 1 }),
        ]));

        train(A.Challenge);
        expect(own().training.result).toBe(Result.Active);
        move(0, 1);
        expect(position()).toMatchObject({ x: 5, z: 2 });
        train(A.Signature);
        expect(own().training.turn).toBe(0);
        for (let i = 0; i < 3; i++) train(A.Strike);
        expect(own().training.result).toBe(Result.Won);
        expect(own().training.rewardXp).toBe(10);
        expect(levelFor(xpFor(own().training))).toBe(2);
        train(A.Strike);
        expect(xpFor(own().training)).toBe(10);
        train(A.Leave);

        go({ zone: Zone.LanternReach, x: 8, z: 0 });
        expect(position()).toMatchObject({ x: 8, z: 0, zone: Zone.LanternReach });
        go({ zone: Zone.LanternReach, x: 7, z: 3 });
        train(A.Befriend);
        expect(own().training.roster.entries).toHaveLength(1);
        train(A.Challenge);
        train(A.Signature);
        expect(own().training.signatureUsed).toBe(1);
        train(A.Strike);
        train(A.Brace);
        expect(own().training.focus).toBe(1);
        train(A.Strike);
        expect(own().training.result).toBe(Result.Won);
        expect(levelFor(xpFor(own().training))).toBe(3);
        train(A.Leave);
        train(A.Befriend);
        expect(own().training.roster).toEqual({ activeSlot: 1, entries: [
            { species: 0, xp: 24, shiny: false }, { species: 1, xp: 0, shiny: false },
        ] });
        train(A.Switch, 0);
        expect(own().training.roster.activeSlot).toBe(0);

        go({ zone: Zone.LanternReach, x: 13, z: 10 });
        expect(position()).toMatchObject({ x: 13, z: 10, zone: Zone.LanternReach });
        player.explore();
        tick();
        expect(friend.snapshot()!.discovered & (1 << 4)).toBe(1 << 4);
    } finally {
        first.dispose();
        second.dispose();
        third.dispose();
        host.dispose();
    }
});
