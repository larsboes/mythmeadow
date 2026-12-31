import { expect, test } from "bun:test";
import { addCreature, emptyRoster } from "../../domain/creature-roster";
import { Zone } from "../../domain/map";
import { trailheadHint } from "../../domain/valley-gates";
import { routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient } from "../../game/schema";
import { speciesId } from "../fixtures/breeding";
import { personalFixture } from "../fixtures/personal";
import { openRoom } from "./checkpoint-fixture";

// Mosskip stays the active companion. The sign reads the whole roster.
const mosskipOnly = addCreature(emptyRoster, speciesId("mosskip"), false)!;
const withBramblefox = addCreature(mosskipOnly, speciesId("bramblefox"), false)!;
const zone = Zone.CloverHollow;

test("the Clover Hollow sign names the briar gap to each reader beside the post, and only there", async () => {
    const room = await openRoom(undefined, true);
    try {
        const guestClient = await room.join();
        room.tick();
        const seat = (client: () => FarmClient, roster: typeof mosskipOnly, look: number) => {
            const snap = () => client().snapshot()!;
            const at = (): ValleyPosition => {
                const { zone, x, z } = snap().players.find(({ slot }) => slot === snap().ownSlot)!;
                return { zone, x, z };
            };
            const access = () => valleyAccess(snap().story, snap().market, snap().ferry, snap().training.roster);
            const act = (send: (player: FarmClient) => void) => { send(client()); room.tick(); };
            act((player) => player.loadProfile(personalFixture({ roster })));
            act((player) => player.chooseAppearance(look));
            return {
                /** The sign text that the HUD shows at the confirmed tile. */
                sign: () => trailheadHint(at(), access()),
                go(target: ValleyPosition) {
                    const path = routeTo(at(), target, access());
                    expect(path, `route to ${JSON.stringify(target)}`).toBeDefined();
                    for (const [dx, dz] of path!) act((player) => player.move(dx, dz));
                    expect(at()).toEqual(target);
                },
                /** Hold one direction until `target`, without a route. */
                hold(dx: number, dz: number, target: ValleyPosition) {
                    for (let i = Math.abs(at().x - target.x) + Math.abs(at().z - target.z); i > 0; i--) act((player) => player.move(dx, dz));
                    expect(at()).toEqual(target);
                },
            };
        };
        const readers = [
            { reader: seat(room.player, withBramblefox, 0), verdict: "You have one." },
            { reader: seat(guestClient, mosskipOnly, 1), verdict: "You don’t have one." },
        ];
        for (const { reader, verdict } of readers) {
            // The east entrance, then the lane west and straight down to the post.
            reader.go({ zone, x: 23, z: 12 });
            expect(reader.sign()).toBe("");
            reader.hold(-1, 0, { zone, x: 14, z: 12 });
            reader.hold(0, 1, { zone, x: 14, z: 26 });
            expect(reader.sign()).toBe("");
            reader.hold(0, 1, { zone, x: 14, z: 30 });
            expect(reader.sign()).toBe(`Briarwood Vale · Bramblefox opens the briar gap. ${verdict}`);
        }
        // Both stand at the post. Each still reads their own roster until they walk away.
        for (const { reader, verdict } of readers) {
            expect(reader.sign()).toContain(verdict);
            reader.hold(0, -1, { zone, x: 14, z: 25 });
            expect(reader.sign()).toBe("");
        }
    } finally { room.close(); }
});
