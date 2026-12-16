import { expect, test } from "bun:test";
import { steppedFarm } from "./stepped-farm";
import { createRewardFeed } from "../../client/views/hud-rewards";
import { Zone } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { routeTo, valleyAccess } from "../../domain/valley-map";

test("only the opener earns Crowns when both clients see the shared lost purse disappear", async () => {
    const session = await steppedFarm(19);
    try {
        const { players, advance } = session;
        for (const player of players) player.chooseAppearance(0);
        await advance();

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
        await advance();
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
            await advance();
        }
        for (const player of players) expect(player.snapshot()!.nearPickup).toBe(index);
        render();

        players[1]!.openPickup(); // A guest can be the opener, not just the room owner.
        await advance();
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
        await advance();
        render();
        render();
        expect(wallets).toEqual([[], [reward.amount]]);
        expect(notices).toEqual([[], [`Found ${name}!`]]);
    } finally {
        await session.dispose();
    }
});
