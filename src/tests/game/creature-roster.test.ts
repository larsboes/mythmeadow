import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time, type World } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { companionParts } from "../../client/views/companion-label";
import { emptyRoster, ROSTER_CAP } from "../../domain/creature-roster";
import { Result, TrainingAction as A } from "../../domain/progression";
import { species } from "../../domain/species";
import { addPacked, getPacked } from "../../domain/valley-items";
import { CreatureRandom } from "../../game/creature-random";
import { farm, FarmSession } from "../../game/farm";
import { Avatar, CreatureTraining, EncounterWins, Roster, type FarmClient } from "../../game/schema";
import { legacyPersonal, personalFixture } from "../fixtures/personal";
import { openRoom, worldSave } from "./checkpoint-fixture";

const mosskip = species.findIndex(({ key }) => key === "mosskip");
const [x, z] = species[mosskip]!.tile!;
const starter = { species: species.findIndex(({ key }) => key === "dewfin"), xp: 24, shiny: false };
const orb = 2; // Lantern Orb makes the first throw succeed in both fixtures.

async function withRoom(run: (owner: FarmClient, peer: FarmClient, peerWorld: World, tick: () => void) => void, shinySeed = 17) {
    const host = await local({ ...farm, onCreate(world) {
        farm.onCreate?.(world);
        world.resource(CreatureRandom).seed = shinySeed;
    }, onJoin(world, seat, ...args) {
        farm.onJoin?.(world, seat, ...args);
        if (world.get(seat, Avatar)!.slot === 0) world.add(seat, Avatar, { x, z, zone: species[mosskip]!.zone });
    } }, { rooms: true, seed: 17, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const owner = await host.join(room.code, room.creator);
    const peer = await host.join(room.code);
    const apps = await Promise.all([owner, peer].map(({ plugin }) => createApp({ defaults: false, plugins: [plugin] })));
    try {
        const tick = () => {
            for (let i = 0; i < 16; i++) {
                host.pump(Time.FIXED_DT);
                for (const app of apps) {
                    app.world.step(Time.FIXED_DT);
                    app.world.resource(FarmSession).client!.update();
                }
            }
        };
        tick();
        const [mine, theirs] = apps.map(({ world }) => world.resource(FarmSession).client!);
        mine!.chooseAppearance(0);
        theirs!.chooseAppearance(1);
        tick();
        run(mine!, theirs!, apps[1]!.world, tick);
    } finally {
        apps.forEach((app) => app.dispose());
        host.dispose();
    }
}

test("two charm catches of Mosskip append two individuals and XP goes to the active slot", async () => {
    await withRoom((owner, _peer, _peerWorld, tick) => {
        owner.loadProfile(personalFixture({ roster: { entries: [starter], activeSlot: 0 }, charmBag: addPacked(0, orb, 2) }));
        tick();
        const train = (action: number, target?: number) => { owner.train(action, target); tick(); };
        const state = () => owner.snapshot()!.training;
        for (const slot of [1, 2]) {
            train(A.Challenge);
            expect(state()).toMatchObject({ result: Result.Active, opponent: mosskip });
            train(A.CatchCharm, orb);
            expect(state()).toMatchObject({ result: Result.Won, caughtTotal: slot, rewardXp: 10 });
            expect(state().roster.entries[slot]).toEqual({ species: mosskip, xp: 0, shiny: false });
            train(A.Leave);
            if (slot === 1) train(A.Switch, slot);
        }
        expect(getPacked(owner.snapshot()!.charmBag, orb)).toBe(0);
        expect(state().roster).toEqual({ activeSlot: 1, entries: [
            { ...starter, xp: 34 }, { species: mosskip, xp: 10, shiny: false }, { species: mosskip, xp: 0, shiny: false },
        ] });
        train(A.Switch, 2);
        expect(state().roster.activeSlot).toBe(2);
        train(A.Arena, mosskip);
        expect(state()).toMatchObject({ result: Result.Active, stamina: 18, arenaMode: 1 });
    });
});

test("a successful basic throw uses the room's shiny roll; the next catch need not be shiny", async () => {
    await withRoom((owner, _peer, _peerWorld, tick) => {
        owner.loadProfile(personalFixture({ roster: { entries: [{ ...starter, xp: 10 }], activeSlot: 0 }, charmBag: addPacked(0, orb, 1) }));
        tick();
        for (const [i, action] of [A.Catch, A.CatchCharm].entries()) {
            owner.train(A.Challenge); tick();
            expect(owner.snapshot()!.training.result).toBe(Result.Active);
            owner.train(action, action === A.CatchCharm ? orb : undefined); tick();
            const { roster, result, caughtTotal } = owner.snapshot()!.training;
            expect(result).toBe(Result.Won);
            expect(caughtTotal).toBe(i + 1);
            expect(roster.entries.at(-1)).toEqual({ species: mosskip, xp: 0, shiny: i === 0 });
            owner.train(A.Leave); tick();
        }
    }, 35);
});

test.each([A.Befriend, A.CatchCharm])("wild acquisition action %i can also roll shiny", async (action) => {
    await withRoom((owner, _peer, _peerWorld, tick) => {
        if (action === A.CatchCharm) {
            owner.loadProfile(personalFixture({ roster: { entries: [starter], activeSlot: 0 }, charmBag: addPacked(0, orb, 1) }));
            tick();
            owner.train(A.Challenge); tick();
            expect(owner.snapshot()!.training.result).toBe(Result.Active);
        }
        owner.train(action, action === A.CatchCharm ? orb : undefined); tick();
        const { caughtTotal, roster } = owner.snapshot()!.training;
        expect(caughtTotal).toBe(1);
        expect(roster.entries.at(-1)).toEqual({ species: mosskip, xp: 0, shiny: true });
    }, 35);
});

test("replication exposes an active species and shiny flag, never the roster or its XP", async () => {
    await withRoom((owner, peer, peerWorld, tick) => {
        const entries = [{ species: mosskip, xp: 12, shiny: false }, { species: mosskip, xp: 55, shiny: true }, starter];
        owner.loadProfile([...legacyPersonal, 8, mosskip]); // Invalid active slot; do not consume the load.
        tick();
        expect(owner.snapshot()!.training.roster).toEqual(emptyRoster);
        owner.loadProfile(personalFixture({ roster: { entries, activeSlot: 1 } }));
        tick();
        expect(owner.snapshot()!.training.roster).toEqual({ entries, activeSlot: 1 });
        const slot = owner.snapshot()!.ownSlot;
        const seen = () => peer.snapshot()!.players.find((player) => player.slot === slot)!;
        const avatar = seen();
        expect(avatar).toMatchObject({ activeCompanion: mosskip + 1, companionShiny: 1 });
        const eid = [...peerWorld.query([Avatar])].find((id) => peerWorld.get(id, Avatar)!.slot === slot)!;
        expect(eid).toBeDefined();
        for (const component of [Roster, CreatureTraining, EncounterWins] as const) expect(peerWorld.get(eid, component)).toBeUndefined();
        expect(peer.snapshot()!.training.roster).toEqual(emptyRoster);
        owner.train(A.Switch, 0);
        tick();
        expect(owner.snapshot()!.training.roster).toEqual({ entries, activeSlot: 0 });
        expect(seen()).toEqual({ ...avatar, companionShiny: 0 });
    });
});

test("a full roster cannot consume a Catch Charm or append a creature", async () => {
    await withRoom((owner, _peer, _peerWorld, tick) => {
        const entries = Array.from({ length: ROSTER_CAP }, () => starter);
        const charmBag = addPacked(0, orb, 1);
        owner.loadProfile(personalFixture({ roster: { entries, activeSlot: 0 }, charmBag }));
        tick();
        owner.train(A.Switch, ROSTER_CAP - 1);
        tick();
        owner.train(A.Challenge);
        tick();
        const before = owner.snapshot()!;
        expect(before.training).toMatchObject({ roster: { entries, activeSlot: ROSTER_CAP - 1 }, result: Result.Active });
        owner.train(A.CatchCharm, orb);
        tick();
        expect(owner.snapshot()!.charmBag).toBe(charmBag);
        expect(owner.snapshot()!.training).toEqual(before.training);
    });
});

test("Continue restores two Mosskip with their own XP and the selected companion", async () => {
    const entries = [{ species: mosskip, xp: 24, shiny: false }, { species: mosskip, xp: 0, shiny: true }];
    const profile: SavedProfile = {};
    let saved: unknown;
    const room = await openRoom(worldSave, true);
    try {
        room.tick();
        room.player().loadProfile(personalFixture({ caughtTotal: 2, roster: { activeSlot: 0, entries } }));
        room.player().chooseAppearance(0);
        room.tick();
        room.player().train(A.Switch, 1);
        room.tick();
        createProgressSaver("homestead", profile, () => {}, () => {})(room.player().snapshot()!, room.position());
        saved = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    const later = await openRoom(saved, true);
    try {
        later.tick();
        later.player().loadProfile(profile.personal!);
        later.player().chooseAppearance(0);
        later.tick();
        const { roster, caughtTotal } = later.player().snapshot()!.training;
        expect({ roster, caughtTotal }).toEqual({ roster: { activeSlot: 1, entries }, caughtTotal: 2 });
        expect(roster.entries.map(companionParts)).toEqual([
            { name: "Mosskip #1", tags: ["Lv. 3", "24 XP"] }, { name: "Mosskip #2", tags: ["Lv. 1", "0 XP", "Shiny"] },
        ]);
        expect(later.position()).toMatchObject({ activeCompanion: mosskip + 1, companionShiny: 1 });
    } finally { later.close(); }
});
