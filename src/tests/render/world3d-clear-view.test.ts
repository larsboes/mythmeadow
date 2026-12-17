import { describe, expect, test } from "bun:test";
import { Zone } from "../../domain/map";
import { districts } from "../../domain/valley-map";
import { arrivalFeet, inForeground, treeTops } from "../../client/world3d/clear-view";
import { DetailKind, districtDetail } from "../../client/world3d/detail";
import { districtSampler } from "../../client/world3d/district-meshes";
import { groundHeight } from "../../client/world3d/ground-mesh";
import { playerOrbit } from "../../client/world3d/quality";

const feet = arrivalFeet((x, z) => groundHeight(districtSampler, x, z));
const shows = (top: number, x: number, z: number) => feet.some((at) => inForeground(at, x, top, z));

describe("world3d arrival foreground", () => {
    test("the default camera looks from the southeast, as the 2D view does", () => {
        expect(Math.sin(playerOrbit.yaw)).toBeGreaterThan(0);
        expect(Math.cos(playerOrbit.yaw)).toBeGreaterThan(0);
    });

    test("only a crown between the player and the camera, tall enough to show, counts as foreground", () => {
        const at = [0, 0, 0] as const;
        const toward = (tiles: number) => tiles * Math.SQRT1_2;
        expect(inForeground(at, toward(3), 3, toward(3))).toBe(true);
        // Behind the player is the view ahead, not the foreground.
        expect(inForeground(at, -toward(3), 3, -toward(3))).toBe(false);
        // Far to the side of the view.
        expect(inForeground(at, toward(6), 3, -toward(6))).toBe(false);
        // A low crown next to the camera sits under the bottom of the screen.
        expect(inForeground(at, toward(6.5), 0.5, toward(6.5))).toBe(false);
    });

    test("every district and Home Farm spawn tile gives a foreground point", () => {
        expect(feet.length).toBeGreaterThan(districts.length);
        for (const [x, y, z] of feet) expect([x, y, z].every(Number.isFinite)).toBe(true);
    });

    test("no wild tree stands in the foreground where a player appears", () => {
        for (const region of districts) {
            const wild = districtDetail(region, districtSampler).filter(({ kind, tree }) => tree === undefined && treeTops.has(kind));
            const blocking = wild.filter(({ x, y, z, scale }) => shows(y + scale[1] / 2, x, z));
            expect(blocking.map(({ kind, x, z }) => `${kind}@${x.toFixed(1)},${z.toFixed(1)}`), region.name).toEqual([]);
        }
    });

    test("a cleared tree takes its trunk with it", () => {
        for (const region of districts) {
            const pieces = districtDetail(region, districtSampler).filter(({ tree }) => tree === undefined);
            const tops = new Set(pieces.filter(({ kind }) => treeTops.has(kind)).map(({ x, z }) => `${x},${z}`));
            const bare = pieces.filter(({ kind, x, z }) => kind === DetailKind.TreeTrunk && !tops.has(`${x},${z}`));
            expect(bare.length, region.name).toBe(0);
        }
    });

    test("the bank willow no longer hides the river at Willowbank arrival", () => {
        const region = districts[Zone.Willowbank]!;
        const [ax, az] = region.arrival, [ox, oz] = region.origin;
        const near = districtDetail(region, districtSampler).filter(({ kind, x, z }) =>
            kind === DetailKind.Willow && Math.hypot(x - (ox + ax + 0.5), z - (oz + az + 0.5)) < 4);
        expect(near.filter(({ x, y, z, scale }) => shows(y + scale[1] / 2, x, z))).toEqual([]);
    });
});
