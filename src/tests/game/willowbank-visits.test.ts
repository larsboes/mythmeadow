import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { dishCount } from "../../domain/dishes";
import { styleShops, Zone, type Tile } from "../../domain/map";
import { personalBaseLength } from "../../domain/personal-save";
import { Market } from "../../domain/valley-events";
import { routeTo, valleyAccess } from "../../domain/valley-map";
import { nightKeepers } from "../../domain/willowbank";
import { willowVisits } from "../../domain/willowbank-visits";
import { farm, FarmSession } from "../../game/farm";
import type { FarmClient } from "../../game/schema";

const legacyProfile = Array<number>(personalBaseLength).fill(0);
legacyProfile[1] = 2; // two cooked tarts
legacyProfile[8] = 65; // Ellis, a confidant who becomes Partner after receiving his favorite
const [ellis, vera] = willowVisits;

test("visits require the server's time and position, consume a favorite once, and save only for that player", async () => {
    const host = await local(farm, { rooms: true, seed: 12, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const apps: Awaited<ReturnType<typeof createApp>>[] = [];
    async function connect(code: typeof room.code, creator?: typeof room.creator) {
        const seat = await host.join(code, creator);
        const app = await createApp({ defaults: false, plugins: [seat.plugin] });
        apps.push(app);
        return () => app.world.resource(FarmSession).client!;
    }
    function tick(steps = 16) {
        for (let i = 0; i < steps; i++) {
            host.pump(Time.FIXED_DT);
            for (const app of apps) {
                app.world.step(Time.FIXED_DT);
                app.world.resource(FarmSession).client?.update();
            }
        }
    }
    function go(p: FarmClient, [x, z]: Tile) {
        const state = p.snapshot()!;
        const current = state.players.find(({ slot }) => slot === state.ownSlot)!;
        const to = { zone: Zone.Willowbank, x, z };
        const route = routeTo(current, to, valleyAccess(state.story, state.market));
        expect(route).toBeDefined();
        for (const [dx, dz] of route!) { p.move(dx, dz); tick(); }
        expect(p.snapshot()!.players.find(({ slot }) => slot === state.ownSlot)).toMatchObject(to);
    }
    try {
        const owner = await connect(room.code, room.creator), guest = await connect(room.code);
        tick();
        owner().chooseAppearance(0);
        guest().chooseAppearance(1);
        owner().loadProfile(legacyProfile);
        const homestead = Array<number>(22).fill(0);
        homestead[15] = Market.Open;
        owner().loadHomestead(homestead);
        tick();
        owner().bondMoment(ellis.favorite.id);
        tick();
        expect(dishCount(owner().snapshot()!.dishBag, ellis.favorite.dish)).toBe(2);
        expect(owner().snapshot()!.bonds).toMatchObject({ ellis: 65, notes: 0 });

        go(owner(), styleShops[0].tile);
        owner().bondMoment(ellis.dusk.id);
        owner().bondMoment(vera.favorite.id);
        tick();
        expect(dishCount(owner().snapshot()!.dishBag, ellis.favorite.dish)).toBe(2);
        expect(owner().snapshot()!.bonds).toMatchObject({ ellis: 65, notes: 0 });
        owner().bondMoment(ellis.favorite.id);
        owner().bondMoment(ellis.favorite.id);
        tick();
        expect(dishCount(owner().snapshot()!.dishBag, ellis.favorite.dish)).toBe(1);
        expect(owner().snapshot()!.bonds).toMatchObject({ ellis: 90, notes: 1 });
        expect(owner().snapshot()!.dishBoost).toBeUndefined();
        owner().choosePartner(ellis.npc);

        for (let i = 0; i < 120 && owner().snapshot()!.atmosphere.phase < 2; i++) tick(60);
        expect(owner().snapshot()!.atmosphere.time).toBe("dusk");
        go(owner(), nightKeepers[0]);
        owner().bondMoment(ellis.night.id);
        owner().bondMoment(ellis.dusk.id);
        tick();
        expect(owner().snapshot()!.bonds.notes).toBe(3);
        expect(guest().snapshot()!.bonds.notes).toBe(0);

        for (let i = 0; i < 60 && owner().snapshot()!.atmosphere.phase < 3; i++) tick(60);
        expect(owner().snapshot()!.atmosphere.time).toBe("starlight");
        owner().bondMoment(ellis.night.id);
        tick();
        expect(owner().snapshot()!.bonds.notes).toBe(7);
        expect(guest().snapshot()!.bonds.notes).toBe(0);

        const next = host.create()!;
        const returned = await connect(next.code, next.creator);
        tick();
        returned().chooseAppearance(0);
        returned().loadProfile([...legacyProfile, owner().snapshot()!.bonds.notes]);
        tick();
        expect(returned().snapshot()!.bonds.notes).toBe(7);
    } finally {
        for (const app of apps) app.dispose();
        host.dispose();
    }
});
