import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { characters, collectionClothes, collectionHair, styleCollections } from "./characters";
import { farm, FarmSession } from "./farm";
import { Zone } from "./map";
import { levelFor, Result, TrainingAction as A, xpFor } from "./progression";

test("an explorer reaches Lantern Reach, earns levels, and recruits a second companion", async () => {
    const host = await local(farm, {
        rooms: true, seed: 31,
        faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 },
    });
    const room = host.create()!;
    const firstSeat = await host.join(room.code, room.creator);
    const secondSeat = await host.join(room.code);
    const first = await createApp({ defaults: false, plugins: [firstSeat.plugin] });
    const second = await createApp({ defaults: false, plugins: [secondSeat.plugin] });
    try {
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                for (const app of [first, second]) {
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

        const style = {
            coat: 2, hair: 4, skin: 3, headwear: 5, hairStyle: 3, face: 2,
            eyes: 1, marks: 2, top: 2, trousers: 3, footwear: 2, accessory: 4,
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

        const autumn = styleCollections[0];
        const autumnLook = { ...style, ...autumn.clothes, ...autumn.hair };
        player.restyle(0, autumnLook);
        tick();
        expect(position()).toMatchObject(style);

        train(A.Befriend);
        expect(own().training.owned).toBe(0);
        move(0, 1, 5);
        expect(position()).toMatchObject({ x: 6, z: 0, zone: Zone.Willowbank });
        move(0, 1, 2);
        player.restyle(1, autumnLook);
        tick();
        expect(position()).toMatchObject(style);
        player.restyle(0, { ...autumnLook, top: 99 });
        tick();
        expect(position()).toMatchObject(style);
        player.restyle(0, autumnLook);
        tick();
        expect(position()).toMatchObject({ ...style, ...autumn.clothes });
        move(0, 1, 3);
        player.restyle(1, { ...autumnLook, top: 7 });
        tick();
        expect(position()).toMatchObject(autumnLook);
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, appearance: 2, ...autumnLook }),
        ]));
        const personal = styleCollections[3];
        const personalLook = { ...autumnLook, ...collectionClothes(personal, 2), ...collectionHair(personal, 2) };
        player.restyle(1, personalLook);
        tick();
        expect(position()).toMatchObject({ top: autumn.clothes.top, hairStyle: personalLook.hairStyle });
        move(0, -1, 3);
        player.restyle(0, personalLook);
        tick();
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, appearance: 2, ...personalLook }),
        ]));
        move(0, -1);
        train(A.Befriend);
        expect(own().training.owned).toBe(1);
        expect(friend.snapshot()!.training.owned).toBe(0);
        expect(friend.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: own().ownSlot, activeCompanion: 1 }),
        ]));

        train(A.Challenge);
        expect(own().training.result).toBe(Result.Active);
        move(0, 1);
        expect(position()).toMatchObject({ x: 6, z: 1 });
        train(A.Signature);
        expect(own().training.turn).toBe(0);
        for (let i = 0; i < 3; i++) train(A.Strike);
        expect(own().training.result).toBe(Result.Won);
        expect(own().training.rewardXp).toBe(10);
        expect(levelFor(xpFor(own().training))).toBe(2);
        train(A.Strike);
        expect(xpFor(own().training)).toBe(10);
        train(A.Leave);

        move(0, 1, 12);
        expect(position()).toMatchObject({ x: 8, z: 0, zone: Zone.LanternReach });
        move(0, 1, 2);
        train(A.Befriend);
        expect(own().training.owned).toBe(1);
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
        expect(own().training).toMatchObject({ owned: 3, partner: 1, glowXp: 0, mossXp: 24 });
        train(A.Switch, 0);
        expect(own().training.partner).toBe(0);

        move(0, 1, 8);
        move(1, 0, 5);
        expect(position()).toMatchObject({ x: 13, z: 10, zone: Zone.LanternReach });
        player.explore();
        tick();
        expect(friend.snapshot()!.discovered & (1 << 4)).toBe(1 << 4);
    } finally {
        first.dispose();
        second.dispose();
        host.dispose();
    }
});
