import { expect, test } from "bun:test";
import { Ferry, ferryCrossings } from "../../domain/ferry-quest";
import { Zone, type Tile } from "../../domain/map";
import { Channel, Form, OFFERING_STONE, Stage } from "../../domain/story";
import { districts, routeTo, valleyAccess, valleyStep, warps, type ValleyPosition } from "../../domain/valley-map";

const story = { stage: Stage.Arrival, channel: Channel.Dry, form: Form.Rillkin, experience: 0, proposal: 0 };
const position = (zone: number, [x, z]: Tile): ValleyPosition => ({ zone, x, z });
const farm = position(Zone.Farm, [3, 4]);

for (const [zone, length] of [[Zone.Mistwood, 119], [Zone.Coast, 52], [Zone.FrostpeakPass, 59]] as const) {
    test(`the guided search keeps the shortest known route to ${districts[zone]!.name}`, () => {
        const access = valleyAccess(story);
        const target = position(zone, districts[zone]!.arrival);
        const route = routeTo(farm, target, access)!;
        expect(route).toHaveLength(length);
        const arrived = route.reduce((at, [dx, dz]) => valleyStep(at, dx, dz, access)!, farm);
        expect(arrived).toEqual(target);
    });
}

test("the search does not bypass the offering stone or overestimate an unlocked ferry step", () => {
    expect(routeTo(farm, position(Zone.Farm, OFFERING_STONE), valleyAccess(story))).toBeUndefined();
    const from = position(Zone.LanternReach, ferryCrossings.creek.from);
    const to = position(Zone.Mistwood, ferryCrossings.creek.to);
    expect(routeTo(from, to, valleyAccess(story, 0, Ferry.Creek))).toEqual([[0, 1]]);
    expect(routeTo(to, from, valleyAccess(story, 0, Ferry.Creek))).toEqual([[-1, 0]]);
    expect(routeTo(from, to, valleyAccess(story, 0, Ferry.Ready))?.length).toBeGreaterThan(1);
});

test("holding the key that takes a story route never carries the walker straight back", () => {
    const open = valleyAccess(story);
    for (const [a, b, forward, reverse, gate] of warps) {
        const access = { ...open, [gate]: true };
        expect(valleyStep(a, ...forward, access)).toEqual(b);
        expect(valleyStep(b, ...reverse, access)).toEqual(a);
        // The arrival tile must not send the same held key back through the route.
        expect(valleyStep(b, ...forward, access)).not.toEqual(a);
        expect(valleyStep(a, ...reverse, access)).not.toEqual(b);
        // The neighbor the route key shadows stays reachable on foot.
        for (const [end, [dx, dz]] of [[a, forward], [b, reverse]] as const) {
            const shadowed = valleyStep(end, dx, dz, { ...access, [gate]: false });
            if (shadowed) expect(routeTo(end, shadowed, access)?.length).toBeGreaterThan(1);
        }
    }
});
