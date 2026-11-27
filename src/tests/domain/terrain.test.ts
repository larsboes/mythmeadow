import { describe, expect, test } from "bun:test";
import { regions } from "../../domain/map";
import { Ground } from "../../domain/terrain/ground";
import { canClimb, parseTerrain, standingLevel } from "../../domain/terrain/grid";
import { neighborTile, valleyStep, worldTile } from "../../domain/valley-map";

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
});
