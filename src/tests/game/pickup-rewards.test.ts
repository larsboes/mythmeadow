import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { createRewardFeed } from "../../client/views/hud-rewards";
import { Zone } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { routeTo, valleyAccess } from "../../domain/valley-map";
import { farm } from "../../game/farm";
import { FarmSession } from "../../game/schema";

test("only the opener earns Crowns when both clients see the shared lost purse disappear", async () => {
    const host = await local(farm, {
        rooms: true, seed: 19, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 },
    });
    const room = host.create()!;
    const owner = await host.join(room.code, room.creator);
    const visitor = await host.join(room.code);
    const apps = await Promise.all([owner, visitor].map(({ plugin }) => createApp({ defaults: false, plugins: [plugin] })));
    try {
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                for (const { world } of apps) {
                    world.step(Time.FIXED_DT);
                    world.resource(FarmSession).client?.update();
                }
            }
        };
        tick();
        const players = apps.map(({ world }) => world.resource(FarmSession).client!);
        for (const player of players) player.chooseAppearance(0);
        tick();

        const index = PICKUPS.findIndex((pickup) => pickup.zone === Zone.Mistwood && pickup.reward.kind === "crowns");
        const { reward, name, zone, tile: [x, z] } = PICKUPS[index]!;
        const bit = 1 << index;
        const wallets = players.map(() => [] as number[]);
        const notices = players.map(() => [] as string[]);
        const feeds = wallets.map((awards, i) => createRewardFeed({
            awardCrowns: (amount) => awards.push(amount),
            status: (text) => notices[i]!.push(text),
        }));
        const render = () => players.forEach((player, i) => feeds[i]!(player.snapshot()!));
        render();

        // Both players are still on Home Farm, far from the lost purse.
        for (const player of players) player.openPickup();
        tick();
        render();
        for (const player of players) {
            const snapshot = player.snapshot()!;
            expect(snapshot.openedPickups).toBe(0);
            expect(snapshot.pickups).toBe(0);
        }
        expect(wallets).toEqual([[], []]);
        expect(notices).toEqual([[], []]);

        const paths = players.map((player) => {
            const { players, ownSlot, story, market, ferry } = player.snapshot()!;
            return routeTo(players.find(({ slot }) => slot === ownSlot)!, { zone, x, z }, valleyAccess(story, market, ferry))!;
        });
        for (let i = 0; i < Math.max(...paths.map((path) => path.length)); i++) {
            players.forEach((player, idx) => {
                const delta = paths[idx]![i];
                if (delta) player.move(...delta);
            });
            tick();
        }
        for (const player of players) expect(player.snapshot()!.nearPickup).toBe(index);
        render();

        players[1]!.openPickup(); // A guest can be the opener, not just the room owner.
        tick();
        render();
        for (const player of players) {
            expect(player.snapshot()!.pickups & bit).toBe(bit);
            expect(player.snapshot()!.nearPickup).toBe(-1);
        }
        expect(players.map((player) => player.snapshot()!.openedPickups & bit)).toEqual([0, bit]);
        expect(wallets).toEqual([[], [reward.amount]]);
        expect(notices).toEqual([[], [`Found ${name}!`]]);

        // A duplicate click and repeated HUD renders don't award it again.
        for (const player of players) player.openPickup();
        tick();
        render();
        render();
        expect(wallets).toEqual([[], [reward.amount]]);
        expect(notices).toEqual([[], [`Found ${name}!`]]);
    } finally {
        for (const app of apps) app.dispose();
        host.dispose();
    }
});
