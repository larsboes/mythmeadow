import { expect, test } from "bun:test";
import { addCreature, emptyRoster } from "../../domain/creature-roster";
import { FORAGE_SPOTS, Zone } from "../../domain/map";
import { offshoreCheckpoint, onCompanionWater } from "../../domain/offshore";
import { SALTMARROW_JETTY } from "../../domain/regions/coast";
import { SHELLBANK_PIER } from "../../domain/regions/shellbank";
import { gateHint } from "../../domain/valley-gates";
import { gateAhead, routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { speciesId } from "../fixtures/breeding";
import { personalFixture } from "../fixtures/personal";
import { openRoom, worldSave } from "./checkpoint-fixture";

const jetty = { zone: Zone.Coast, x: SALTMARROW_JETTY[0], z: SALTMARROW_JETTY[1] };
const pier = { zone: Zone.Shellbank, x: SHELLBANK_PIER[0], z: SHELLBANK_PIER[1] };
const oyster = FORAGE_SPOTS.find(({ name }) => name === "Pearl Oyster")!;
// Mosskip stays the active companion. The crossing reads the whole roster.
const mosskipOnly = addCreature(emptyRoster, speciesId("mosskip"), false)!;
const withDewfin = addCreature(mosskipOnly, speciesId("dewfin"), false)!;

/** Continue a saved farm with a personal roster, the way the browser hydrates its owner. */
async function continueFarm(saved: unknown, roster: typeof mosskipOnly) {
    const room = await openRoom(saved, true);
    const act = (send: (client: ReturnType<typeof room.player>) => void) => { send(room.player()); room.tick(); };
    const snap = () => room.player().snapshot()!;
    const at = (): ValleyPosition => { const { zone, x, z } = room.position(); return { zone, x, z }; };
    const access = () => valleyAccess(snap().story, snap().market, snap().ferry, snap().training.roster);
    room.tick();
    act((client) => client.loadProfile(personalFixture({ roster })));
    act((client) => client.chooseAppearance(0));
    return {
        act, snap, at, access, close: room.close,
        checkpoint: () => JSON.parse(room.writes.at(-1)!) as { resume: ValleyPosition },
        /** Walk the map's route and return each tile that the room confirmed. */
        go(target: ValleyPosition) {
            const route = routeTo(at(), target, access());
            expect(route, `route to ${target.zone}:${target.x}:${target.z}`).toBeDefined();
            const tiles = route!.map(([dx, dz]) => { act((client) => client.move(dx, dz)); return at(); });
            expect(at()).toEqual(target);
            return tiles;
        },
    };
}

test("Shellbank opens to a water companion, and Continue returns to the jetty", async () => {
    let saved: unknown;
    const landlocked = await continueFarm(worldSave, mosskipOnly);
    try {
        landlocked.go(jetty);
        expect(routeTo(jetty, pier, landlocked.access())).toBeUndefined();
        expect(gateHint(gateAhead(jetty, 0, 1, landlocked.access())!)).toContain("Requires Dewfin or Tidefin");
        landlocked.act((client) => client.move(0, 1));
        expect(landlocked.at()).toEqual(jetty);
        saved = landlocked.checkpoint();
    } finally { landlocked.close(); }

    const sailor = await continueFarm(saved, withDewfin);
    try {
        expect(sailor.at()).toEqual(jetty);
        expect(sailor.snap().training.roster.activeSlot).toBe(0);
        const outbound = sailor.go(pier);
        expect(outbound.some(onCompanionWater)).toBe(true);

        const [x, z] = oyster.tile;
        sailor.go({ zone: oyster.zone, x, z });
        expect(sailor.snap().nearForage).toBeGreaterThanOrEqual(0);
        sailor.act((client) => client.forage());
        expect(sailor.snap().foraged).toBeGreaterThan(0);
        expect(sailor.snap().nearForage).toBe(-1);

        // The way back works too, and a second trip ends the session on the island.
        expect(sailor.go(jetty).some(onCompanionWater)).toBe(true);
        sailor.go(pier);
        saved = sailor.checkpoint();
        expect((saved as { resume: ValleyPosition }).resume).toEqual(offshoreCheckpoint(pier));
    } finally { sailor.close(); }

    // Without its water companion the owner must not be stranded, so the save holds the mainland dock.
    for (const roster of [withDewfin, mosskipOnly]) {
        const returned = await continueFarm(saved, roster);
        try { expect(returned.at()).toEqual(jetty); } finally { returned.close(); }
    }
});
