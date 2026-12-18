import { expect, test } from "bun:test";
import { PointLight, Transform, World } from "@dylanebert/shallot";
import { createLamps, LAMP_COUNT } from "../../client/world3d/lamps";
import type { LivePiece } from "../../client/world3d/live";

const house = (x: number): { piece: LivePiece; y: number } => ({
    piece: { key: `house:${x}`, mesh: "prop:cottage", x, z: 0, yaw: 0, scale: 1, motion: "still", phase: 0 }, y: 0,
});

test("lamps hold no point light by day and light the nearest houses after dark", () => {
    const world = new World();
    const lamps = createLamps(world);
    // The pool holds the only entities in this world. Entity ids start at 1.
    const lit = () => Array.from({ length: LAMP_COUNT }, (_, i) => i + 1).filter((eid) => world.has(eid, PointLight));
    const houses = Array.from({ length: LAMP_COUNT + 2 }, (_, i) => house(i * 3));
    lamps.sync(houses, 0, 0, "day");
    expect(lit()).toEqual([]);
    lamps.sync(houses, 0, 0, "dusk");
    const dusk = lit();
    expect(dusk).toHaveLength(LAMP_COUNT);
    const x = world.storage(Transform).translation.x;
    expect(Math.max(...dusk.map((eid) => x.get(eid)))).toBeLessThan(LAMP_COUNT * 3);
    lamps.sync(houses, 0, 0, "starlight");
    expect(lit()).toEqual(dusk);
    expect(world.storage(PointLight).intensity.get(dusk[0]!)).toBeGreaterThan(0);
    lamps.sync(houses, 0, 0, "golden");
    expect(lit()).toEqual([]);
});
