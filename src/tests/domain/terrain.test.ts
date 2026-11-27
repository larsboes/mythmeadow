import { describe, expect, test } from "bun:test";
import { FORAGE_SPOTS, regionLandmarks, regions, SPAWN_TILES, Zone } from "../../domain/map";
import { species } from "../../domain/progression";
import { Ground } from "../../domain/terrain/ground";
import { canClimb, parseTerrain, standingLevel } from "../../domain/terrain/grid";
import { connectedDistricts, neighborTile, routeTo, valleyStep, worldTile } from "../../domain/valley-map";

const open = { reed: true, ridge: true, ferryCreek: true, ferryRidge: true };
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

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

    test("every seam step can be walked back", () => {
        regions.forEach((region, zone) => {
            for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) {
                if (x > 0 && z > 0 && x < region.size - 1 && z < region.size - 1) continue;
                if (!region.isWalkable(x, z)) continue;
                for (const [dx, dz] of steps) {
                    const to = neighborTile({ zone, x, z }, dx, dz);
                    if (!to || to.zone === zone) continue;
                    expect(worldTile(to.zone, to.x, to.z)).toEqual(worldTile(zone, x + dx, z + dz));
                    if (!valleyStep({ zone, x, z }, dx, dz, open)) continue;
                    expect(valleyStep(to, -dx, -dz, open)).toEqual({ zone, x, z });
                }
            }
        });
    });

    test("every landmark, forage spot, and creature can be reached on foot from the farm", () => {
        const none = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false };
        const start = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
        const pins = [...regionLandmarks, ...FORAGE_SPOTS, ...species];
        for (const { zone, tile: [x, z] } of pins) {
            const reached = steps.some(([dx, dz]) => routeTo(start, { zone, x: x + dx, z: z + dz }, none));
            expect(reached || Boolean(routeTo(start, { zone, x, z }, none))).toBe(true);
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
});
