import { expect, test } from "bun:test";
import { createProgressSaver, type FarmEntry } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { Zone } from "../../domain/map";
import { districts, routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient } from "../../game/schema";
import { home, openRoom, openStoredRoom } from "./checkpoint-fixture";

// Written out, so that moving the crop or the Willowbank arrival fails here.
const besideCrop = { zone: Zone.Farm, x: 5, z: 5 };
const willowbank = { zone: Zone.Willowbank, x: 6, z: 0 };

type Room = Awaited<ReturnType<typeof openRoom>>;

/** One seat in the room, moved and acted for the way the browser would, confirming each step. */
function seat(room: Room, client: () => FarmClient) {
    const snap = () => client().snapshot()!;
    const own = () => snap().players.find(({ slot }) => slot === snap().ownSlot)!;
    const at = (): ValleyPosition => ({ zone: own().zone, x: own().x, z: own().z });
    const act = (send: (player: FarmClient) => void) => { send(client()); room.tick(); };
    return {
        snap, at, act,
        /** What the Harvest button shows. */
        offered: () => snap().canReachCrop && !snap().harvested,
        go(target: ValleyPosition) {
            const { story, market, ferry, training } = snap();
            const path = routeTo(at(), target, valleyAccess(story, market, ferry, training.roster));
            expect(path, `route to ${JSON.stringify(target)}`).toBeDefined();
            for (const [dx, dz] of path!) act((player) => player.move(dx, dz));
            expect(at()).toEqual(target);
        },
        save(profile: SavedProfile, mode: FarmEntry) {
            createProgressSaver(mode, profile, () => {}, () => {})(snap(), own());
        },
    };
}

test("Continue restores a new farm’s district and the harvested crop in the bag", async () => {
    const record: { saved: string | null } = { saved: null };
    const profile: SavedProfile = {};
    const first = await openStoredRoom(record, true);
    try {
        first.tick();
        const owner = seat(first, first.player);
        owner.act((player) => player.chooseAppearance(0));
        expect(owner.at()).toEqual(home);
        owner.act((player) => player.harvest());
        expect(owner.snap()).toMatchObject({ crops: 0, harvested: false });

        owner.go(besideCrop);
        expect(owner.offered()).toBe(true);
        owner.act((player) => player.harvest());
        expect(owner.snap()).toMatchObject({ crops: 1, harvested: true });
        expect(owner.offered()).toBe(false);

        // **Walk there** in the map ends on this tile.
        expect([willowbank.x, willowbank.z]).toEqual([...districts[Zone.Willowbank]!.arrival]);
        owner.go(willowbank);
        owner.save(profile, "homestead");
    } finally { first.close(); }

    // The restarted server knows the farm from its record. The bag comes from the owner's own profile.
    const later = await openStoredRoom(record, true);
    try {
        later.tick();
        const owner = seat(later, later.player);
        owner.act((player) => player.loadProfile(profile.personal!));
        owner.act((player) => player.chooseAppearance(0));
        expect(owner.at()).toEqual(willowbank);
        // Before the offering, the shared crop recovers when its carrier leaves (docs/room-architecture.md). The bag keeps its crop.
        expect(owner.snap()).toMatchObject({ crops: 1, harvested: false });
    } finally { later.close(); }
});

test("a guest sees the owner harvest the shared crop without receiving it", async () => {
    const room = await openRoom(undefined, true);
    try {
        const guestClient = await room.join();
        room.tick();
        const owner = seat(room, room.player), guest = seat(room, guestClient);
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        for (const farmer of [guest, owner]) {
            farmer.go(besideCrop);
            expect(farmer.offered()).toBe(true);
        }

        owner.act((player) => player.harvest());
        expect(owner.snap()).toMatchObject({ crops: 1, harvested: true });
        expect(guest.snap()).toMatchObject({ crops: 0, harvested: true });
        expect(guest.offered()).toBe(false);
        guest.act((player) => player.harvest());
        expect([owner.snap().crops, guest.snap().crops]).toEqual([1, 0]);
        expect(guest.snap().atmosphere).toEqual(owner.snap().atmosphere);

        // A friend who joins later finds the crop gone too.
        const lateClient = await room.join();
        room.tick();
        const late = seat(room, lateClient);
        late.act((player) => player.chooseAppearance(2));
        late.go(besideCrop);
        expect(late.offered()).toBe(false);
        expect(late.snap().crops).toBe(0);
    } finally { room.close(); }
});
