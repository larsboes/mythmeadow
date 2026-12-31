import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local, type Game } from "@dylanebert/shallot/multiplayer";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { saveHomestead } from "../../domain/homestead-save";
import { SPAWN_TILES, TRAIL_GATE, Zone } from "../../domain/map";
import { Stage } from "../../domain/story";
import { checkpointPayload, readStoredCheckpoint } from "../../game/checkpoint";
import { farm, FarmSession } from "../../game/farm";
import { withHomesteadPersistence } from "../../game/persistence";

export const worldSave = saveHomestead({ garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 1, collectedForage: 0,
    market: 0, ferry: 0, story: { stage: Stage.Waiting, channel: 0, form: 0, experience: 0, proposal: 0 }, harvested: true });
export const home = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
export const willow = { zone: Zone.Willowbank, x: TRAIL_GATE[0], z: TRAIL_GATE[1] };

export const graftCircle = { zone: 9, x: 21, z: 4 } as const; // Persisted Briarwood Vale zone ID.
export const legacyGarden = [13, 0, 0, 0, 0];
export const legacySave = [...legacyGarden, ...Array<number>(10).fill(0)];

/** Start a disposable room from a decoded save fixture, or from no record. */
export const openRoom = (saved: unknown, owner: boolean) =>
    openStoredRoom({ saved: JSON.stringify(saved) ?? null }, owner);

/** Start a disposable room with an optional owner and a shared in-memory record. */
export async function openStoredRoom(record: { saved: string | null }, owner: boolean, accept = () => true) {
    const writes: string[] = [];
    let claims = 0;
    const wrapper = withHomesteadPersistence(farm, () => {
        claims++;
        return { saved: record.saved, write: (data) => {
            writes.push(data);
            // `accept` returning false models a newer claim of the same homestead.
            if (!accept()) return false;
            record.saved = data;
            return true;
        } };
    }, () => 12345);
    let firstSeat = true;
    const game: Game = { ...wrapper, onAuth: undefined,
        // Exercise real room replication and persistence with a disposable identity, not credentials.
        onJoin(world, seat, connection, clientId) {
            wrapper.onJoin?.(world, seat, connection, clientId, owner && firstSeat ? "owner:fixture" : undefined);
            firstSeat = false;
        },
    };
    const host = await local(game, { rooms: true, seed: 31, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const apps: Awaited<ReturnType<typeof createApp>>[] = [];
    async function join(creator?: typeof room.creator) {
        const seat = await host.join(room.code, creator);
        const app = await createApp({ defaults: false, plugins: [seat.plugin] });
        apps.push(app);
        return Object.assign(() => app.world.resource(FarmSession).client!, { leave: () => seat.leave() });
    }
    const player = await join(room.creator).catch((error) => {
        host.dispose();
        throw error;
    });
    function tick() {
        for (let i = 0; i < 20; i++) {
            host.pump(Time.FIXED_DT);
            for (const app of apps) {
                app.world.step(Time.FIXED_DT);
                app.world.resource(FarmSession).client?.update();
            }
        }
    }
    const position = () => {
        const snapshot = player().snapshot()!;
        return snapshot.players.find(({ slot }) => slot === snapshot.ownSlot)!;
    };
    return { player, position, join, tick, writes, claims: () => claims,
        close() { for (const app of apps) app.dispose(); host.dispose(); } };
}

/** Hand a solo room to an empty server room with the intents, in the order, that **Go online** sends them. */
export async function goOnline(solo: Awaited<ReturnType<typeof openRoom>>) {
    const profile: SavedProfile = {};
    createProgressSaver("homestead", profile, () => {}, () => {})(solo.player().snapshot()!, solo.position());
    const checkpoint = checkpointPayload(readStoredCheckpoint(solo.writes.at(-1) ?? null)!)!;
    const room = await openRoom(undefined, true);
    room.tick();
    room.player().loadProfile(profile.personal!);
    room.player().loadHomestead(checkpoint);
    room.player().chooseAppearance(0);
    room.tick();
    return room;
}
