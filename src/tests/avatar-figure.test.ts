import { describe, expect, test } from "bun:test";
import { figureNormal, figureOf, figurePoint } from "../client/render/avatar/avatar-figure";
import { fitGarment } from "../client/render/avatar/avatar-garments";
import { partAttributes, positionScale, writeGlb } from "../client/render/avatar/avatar-glb";
import { skeleton } from "../client/render/avatar/avatar-skeleton";
import { standardJoints } from "../client/render/avatar/avatar-rig";
import mira from "../../art/characters/mira-wayfarer.json";
import jun from "../../art/characters/jun-scout.json";

const torso: [number, number, number] = [.12, 2.39, .1];

describe("figure field", () => {
    test("leaves a neutral figure, unshaped bindings and points beyond the torso column alone", () => {
        const neutral = figureOf({});
        expect(figurePoint(torso, "body", neutral)).toEqual(torso);
        expect(figurePoint(torso, "hat", figureOf(mira.shape))).toEqual(torso);
        expect(figurePoint([.4, 2.3, .1], "body", figureOf(mira.shape))).toEqual([.4, 2.3, .1]);
    });

    test("fills the chest at the front for Mira and Jun", () => {
        expect(figurePoint(torso, "body", figureOf(mira.shape))[2]).toBeGreaterThan(torso[2] + .03);
        expect(figurePoint(torso, "body", figureOf(jun.shape))[2]).toBeGreaterThan(torso[2] + .01);
    });

    test("turns a normal with the surface", () => {
        // A front-facing normal on the bust's lower slope tips downward as the cloth bulges out above it.
        const normal = figureNormal([.08, 2.33, .1], [0, 0, 1], "body", figureOf(mira.shape));
        expect(Math.hypot(...normal)).toBeCloseTo(1);
        expect(normal[1]).toBeLessThan(-.05);
    });
});

describe("garment fitting", () => {
    const vertices = 3;
    const positions = Int16Array.from([...torso, .14, 2.4, .1, .1, 2.42, .1], v => Math.round(v * positionScale));
    const part = {
        name: "probe", positions, normals: Int8Array.from([0, 0, 127, 0, 0, 127, 0, 0, 127]),
        colors: new Uint8Array(3 * vertices).fill(200), dyes: new Uint8Array(3 * vertices), faces: Uint16Array.from([0, 1, 2]),
        projection: new Uint8Array(vertices), uvs: new Uint16Array(2 * vertices),
        joints: new Uint8Array(4 * vertices), weights: Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]),
    };
    const file = (extra: Record<string, ReturnType<typeof partAttributes>[string]>) => writeGlb({
        name: "probe", indices: part.faces, attributes: { ...partAttributes(part), ...extra },
        extras: { piece: "blouse", field: "blouse", base: "neutral", owner: "mira" },
    }, skeleton(standardJoints));

    test("a finish rebuilds the wearer's bake exactly", () => {
        const offset = Int16Array.from([1, -2, 3, 0, 0, 0, -4, 5, 0]);
        const colors = new Uint8Array(9).fill(77);
        const fitted = fitGarment(file({
            _MIRA_OFFSET: { data: offset, type: "VEC3" }, _MIRA_NORMAL: { data: part.normals, type: "VEC3", normalized: true },
            _MIRA_COLOR: { data: colors, type: "VEC3", normalized: true },
        }), "mira", mira.shape, mira.shape);
        expect(fitted.fit).toBe("finish");
        const field = figurePoint([positions[0]! / positionScale, positions[1]! / positionScale, positions[2]! / positionScale], "blouse", figureOf(mira.shape));
        expect(fitted.positions[2]).toBe(Math.round(field[2] * positionScale) + 3);
        expect([...fitted.colors]).toEqual([...colors]);
    });

    test("without a finish the field fits the part and the neutral paint stays", () => {
        const fitted = fitGarment(file({}), "jun", jun.shape, mira.shape);
        expect(fitted.fit).toBe("field");
        expect(fitted.positions[2]).toBeGreaterThan(positions[2]!);
        expect([...fitted.colors]).toEqual([...part.colors]);
    });
});

describe("hidden zones", () => {
    test("boots hide leg skin below their shaft top and lift a crossing triangle to it", async () => {
        const { hideCovered } = await import("../client/render/avatar/avatar-garments");
        const at = (y: number) => [0, Math.round(y * positionScale), 0];
        // Three leg triangles: the ankle, one that crosses the boot top, the knee.
        const positions = Int16Array.from([...at(.1), ...at(.12), ...at(.14), ...at(.45), ...at(.47), ...at(.55), ...at(.9), ...at(.92), ...at(.94)]);
        const leg = { positions, normals: new Int8Array(27), colors: new Uint8Array(27), dyes: new Uint8Array(27),
            faces: Uint16Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8]), projection: new Uint8Array(9), uvs: new Uint16Array(18),
            joints: new Uint8Array(36), weights: new Uint8Array(36) };
        const boot = { ...leg, positions: Int16Array.from([...at(0), ...at(.25), ...at(.5)]), binding: "boot" };
        const hidden = hideCovered(leg, "leg", [boot]);
        expect(hidden.faces.length).toBe(6);
        expect(hidden.positions.length).toBe(18);
        expect(Math.min(...Array.from(hidden.positions).filter((_, i) => i % 3 === 1)) / positionScale).toBeCloseTo(.5, 3);
        expect(hideCovered(leg, "arm", [boot])).toBe(leg);
    });
});
