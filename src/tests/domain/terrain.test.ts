import { describe, expect, test } from "bun:test";
import { addCreature, emptyRoster } from "../../domain/creature-roster";
import { FORAGE_SPOTS, regionLandmarks, regions, SPAWN_TILES, Zone } from "../../domain/map";
import { species } from "../../domain/progression";
import { Ground } from "../../domain/terrain/ground";
import { canClimb, parseTerrain, standingLevel } from "../../domain/terrain/grid";
import { districtGateTiles, gateHint, gateInfo, trailhead, trailheadHint } from "../../domain/valley-gates";
import { connectedDistricts, gateAhead, neighborTile, routeTo, valleyAccess, valleyStep, worldTile } from "../../domain/valley-map";
import { clumps, findFalls } from "../../domain/terrain/analysis";

const open = { reed: true, ridge: true, ferryCreek: true, ferryRidge: true, briar: true, ember: true, light: true, wake: true };
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const none = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false };

describe("terrain grid", () => {
    test("parses kinds and levels and rejects malformed maps", () => {
        const grid = parseTerrain({ rows: [".=", "~/"], levels: ["01", "00"] });
        expect(grid.kind(1, 0)).toBe(Ground.Path);
        expect(grid.level(1, 0)).toBe(1);
        expect(grid.maxLevel).toBe(1);
        expect(grid.is(0, 1, "water")).toBe(true);
        expect(grid.kind(2, 0)).toBeUndefined();
        expect(() => parseTerrain({ rows: ["..", "."] })).toThrow();
        expect(() => parseTerrain({ rows: ["..", ".?"] })).toThrow();
        expect(() => parseTerrain({ rows: ["..", ".."], levels: ["00", "0x"] })).toThrow();
    });

    test("climbing needs stairs at the lower tile and never skips a level", () => {
        const grass = (level: number) => ({ kind: Ground.Grass, level });
        const stairs = (level: number) => ({ kind: Ground.Stairs, level });
        expect(canClimb(grass(2), grass(2))).toBe(true);
        expect(canClimb(grass(0), grass(1))).toBe(false);
        expect(canClimb(stairs(0), grass(1))).toBe(true);
        expect(canClimb(grass(1), stairs(0))).toBe(true);
        expect(canClimb(stairs(0), stairs(1))).toBe(true);
        expect(canClimb(stairs(0), grass(2))).toBe(false);
        expect(standingLevel(stairs(1))).toBe(1.5);
    });
});

describe("valley seams", () => {
    test("no two districts claim the same world tile", () => {
        const claimed = new Map<string, number>();
        regions.forEach(({ origin: [ox, oz], size }, zone) => {
            for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
                const key = `${ox + x},${oz + z}`;
                expect(claimed.get(key)).toBeUndefined();
                claimed.set(key, zone);
            }
        });
    });

    test("every seam step, straight or diagonal, can be walked back", () => {
        let diagonal = 0;
        regions.forEach((region, zone) => {
            for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) {
                if (x > 0 && z > 0 && x < region.size - 1 && z < region.size - 1) continue;
                if (!region.isWalkable(x, z)) continue;
                for (const [dx, dz] of [...steps, ...diagonals]) {
                    const to = neighborTile({ zone, x, z }, dx, dz);
                    if (!to || to.zone === zone) continue;
                    expect(worldTile(to.zone, to.x, to.z)).toEqual(worldTile(zone, x + dx, z + dz));
                    if (!valleyStep({ zone, x, z }, dx, dz, open)) continue;
                    expect(valleyStep(to, -dx, -dz, open), `${region.name} ${x},${z} by ${dx},${dz}`).toEqual({ zone, x, z });
                    if (dx && dz) diagonal++;
                }
            }
        });
        // Diagonals cross open seams too, not only straight steps.
        expect(diagonal).toBeGreaterThan(100);
    });

    test("every fast-travel arrival and farm spawn connects to the farm both ways", () => {
        const home = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
        const arrivals = [
            ...regions.map(({ arrival: [x, z] }, zone) => ({ zone, x, z })),
            ...SPAWN_TILES.map(([x, z]) => ({ zone: Zone.Farm, x, z })),
        ];
        for (const arrival of arrivals) {
            const name = `${regions[arrival.zone]!.name} ${arrival.x},${arrival.z}`;
            expect(routeTo(home, arrival, open), name).toBeDefined();
            expect(routeTo(arrival, home, open), name).toBeDefined();
            // Without abilities, an arrival that stays out of reach opens with one ability alone.
            if (routeTo(home, arrival, none)) continue;
            const opens = Object.keys(none).filter((gate) => routeTo(home, arrival, { ...none, [gate]: true }));
            expect(opens.length, name).toBeGreaterThan(0);
        }
    });

    test("every landmark, forage spot, and wild spawn can be reached from the farm", () => {
        const start = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
        const reach = (zone: number, x: number, z: number, access: typeof none) =>
            [[0, 0], ...steps].some(([dx, dz]) => routeTo(start, { zone, x: x + dx, z: z + dz }, access));
        for (const pin of [...regionLandmarks, ...FORAGE_SPOTS, ...species.filter(({ tile }) => tile !== undefined)]) {
            if (!pin.tile) throw new Error("A mapped pin must have a tile");
            const { zone, tile: [x, z] } = pin;
            const gate = "gate" in pin ? pin.gate : undefined;
            // Gated spots stay closed without their ability and open with it alone.
            expect(reach(zone, x, z, none)).toBe(!gate);
            if (gate) expect(reach(zone, x, z, { ...none, [gate]: true })).toBe(true);
        }
    });

    test("borders open at more than one place between neighbors that share a long edge", () => {
        const crossings = new Map<string, number>();
        regions.forEach((region, zone) => {
            for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) {
                for (const [dx, dz] of steps) {
                    const to = neighborTile({ zone, x, z }, dx, dz);
                    if (!to || to.zone <= zone || !valleyStep({ zone, x, z }, dx, dz, open)) continue;
                    const key = `${zone}-${to.zone}`;
                    crossings.set(key, (crossings.get(key) ?? 0) + 1);
                }
            }
        });
        expect(crossings.get(`${Zone.Farm}-${Zone.Willowbank}`)).toBeGreaterThan(3);
        expect(crossings.get(`${Zone.Farm}-${Zone.HighlandPines}`)).toBeGreaterThan(3);
        expect(crossings.get(`${Zone.CloverHollow}-${Zone.Coast}`)).toBeGreaterThan(3);
        expect(connectedDistricts(Zone.Coast)).toContain(Zone.CloverHollow);
    });

    test("scenery never plugs a border gap the terrain leaves open", () => {
        regions.forEach((region, zone) => {
            for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) for (const [dx, dz] of steps) {
                const to = neighborTile({ zone, x, z }, dx, dz);
                if (!to || to.zone === zone || !region.terrain.is(x, z, "walk")) continue;
                const other = regions[to.zone]!;
                if (!other.terrain.is(to.x, to.z, "walk")) continue;
                if (!canClimb(region.tile(x, z)!, other.tile(to.x, to.z)!)) continue;
                expect([region.isWalkable(x, z), other.isWalkable(to.x, to.z)]).toEqual([true, true]);
            }
        });
    });

    test("the Clover Hollow sign checks the reader's whole roster before the Briarwood Vale gap", () => {
        const fork = { zone: Zone.CloverHollow, x: 14, z: 30 };
        const story = { stage: 0, channel: 0, form: 0, experience: 0, proposal: 0 };
        const mosskip = addCreature(emptyRoster, species.findIndex(({ key }) => key === "mosskip"), false)!;
        const both = addCreature(mosskip, species.findIndex(({ key }) => key === "bramblefox"), false)!;
        const locked = valleyAccess(story, 0, 0, mosskip);
        const ready = valleyAccess(story, 0, 0, both);
        expect(districtGateTiles[trailhead.destination]!.map(({ key }) => key)).toContain(trailhead.gate);
        expect(trailheadHint(fork, locked)).toBe("Briarwood Vale · Bramblefox opens the briar gap. You don’t have one.");
        expect(trailheadHint(fork, ready)).toBe("Briarwood Vale · Bramblefox opens the briar gap. You have one.");
        expect(trailheadHint({ ...fork, z: 12 }, ready)).toBe("");
        expect(trailheadHint({ ...fork, zone: Zone.Farm }, ready)).toBe("");
        expect(valleyStep({ ...fork, z: 31 }, 1, 0, locked)).toEqual({ ...fork, x: 15, z: 31 });
    });

    test("every mapped gate names its ability and opens with that ability alone", () => {
        expect(new Set<string>(districtGateTiles.flat().map(({ key }) => key))).toEqual(new Set(Object.keys(gateInfo)));
        districtGateTiles.forEach((gates, zone) => {
            for (const { key, tile: [x, z] } of gates) {
                const access = { ...none, [key]: true };
                const approach = steps.find(([dx, dz]) => regions[zone]!.isWalkable(x - dx, z - dz) &&
                    valleyStep({ zone, x: x - dx, z: z - dz }, dx, dz, access));
                expect(approach).toBeDefined();
                const [dx, dz] = approach!;
                const road = { zone, x: x - dx, z: z - dz };
                expect(gateAhead(road, dx, dz, none)).toBe(key);
                expect(gateHint(key)).toContain(gateInfo[key].ability);
                expect(gateAhead(road, dx, dz, access)).toBeUndefined();
                expect(valleyStep(road, dx, dz, access)).toEqual({ zone, x, z });
                expect(valleyStep(road, dx, dz, none)).toBeUndefined();
            }
        });
    });
});

describe("terrain analysis", () => {
    test("every waterfall lands in water, and cover clumps are stable", () => {
        for (const region of regions) {
            for (const { tile: [x, z], toward: [dx, dz] } of findFalls(region.terrain)) {
                expect(region.terrain.is(x + dx, z + dz, "water")).toBe(true);
            }
        }
        const a = clumps(24, 7), b = clumps(24, 7);
        expect(a).toEqual(b);
        const live = a.reduce((sum, cell) => sum + cell, 0);
        expect(live).toBeGreaterThan(24 * 24 * .15);
        expect(live).toBeLessThan(24 * 24 * .85);
    });
});
