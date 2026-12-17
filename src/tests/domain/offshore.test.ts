import { expect, test } from "bun:test";
import { addCreature, emptyRoster } from "../../domain/creature-roster";
import { dewfinIndex, offshoreCheckpoint, onCompanionWater } from "../../domain/offshore";
import { SALTMARROW_JETTY } from "../../domain/regions/coast";
import { SHELLBANK_PIER } from "../../domain/regions/shellbank";
import { canTravel, connectedDistricts, gateAhead, routeTo, valleyAccess, valleyStep, type ValleyPosition } from "../../domain/valley-map";
import { Zone } from "../../domain/zone";

const [x, z] = SALTMARROW_JETTY;
const jetty = { zone: Zone.Coast, x, z };
const pier = { zone: Zone.Shellbank, x: SHELLBANK_PIER[0], z: SHELLBANK_PIER[1] };
const story = { stage: 0, channel: 0, form: 0, experience: 0, proposal: 0 };
const locked = valleyAccess(story, 0, 0, addCreature(emptyRoster, 0, false)!); // Mosskip is not a water mount.
const ready = valleyAccess(story, 0, 0, addCreature(emptyRoster, dewfinIndex, false)!);

test("the jetty carries only water companion owners along the marked route in both directions", () => {
    expect(gateAhead(jetty, 0, 1, locked)).toBe("wake");
    expect(valleyStep(jetty, 0, 1, locked)).toBeUndefined();
    expect(routeTo(jetty, pier, locked)).toBeUndefined();
    expect(connectedDistricts(jetty.zone)).toContain(pier.zone);
    expect(canTravel(pier.zone, 0xffffffff)).toBe(false);
    const outbound = routeTo(jetty, pier, ready)!;
    expect(outbound).toHaveLength(21);
    expect(outbound).toContainEqual([1, 0]);
    expect(routeTo(pier, jetty, ready)).toHaveLength(outbound.length);
    let tile: ValleyPosition = jetty;
    for (const [dx, dz] of outbound) {
        tile = valleyStep(tile, dx, dz, ready)!;
        if (onCompanionWater(tile)) expect(offshoreCheckpoint(tile)).toEqual(jetty);
    }
    expect(tile).toEqual(pier);
    expect(offshoreCheckpoint(pier)).toEqual(jetty);
    expect(offshoreCheckpoint({ ...jetty, z: z - 1 })).toEqual({ ...jetty, z: z - 1 });
    const firstWater = valleyStep(jetty, 0, 1, ready)!;
    expect(valleyStep(firstWater, -1, 0, ready)).toBeUndefined();
    expect(valleyStep(firstWater, 1, 0, ready)).toBeUndefined();
});
