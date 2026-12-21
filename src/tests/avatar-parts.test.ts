import { describe, expect, test } from "bun:test";
import { parseGlb, parseGltf } from "@dylanebert/shallot/gltf";
import { packParts, readGlb, readPacked, writeGlb, type PackedPart } from "../../scripts/avatar-parts/glb";
import { influence, jointNames, packInfluence, skeleton } from "../../scripts/avatar-parts/skeleton";
import { rigBands, standardJoints } from "../client/render/avatar/avatar-rig";

const { hip, knee, shoulder, elbow } = standardJoints;

function triangle(shift: number): PackedPart {
    return {
        positions: Int16Array.from([0, 0, 0, 8192, 0, 0, 0, 8192, 0], v => v + shift),
        normals: Int8Array.from([0, 0, 127, 0, 0, 127, 0, 0, 127]),
        colors: Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255]),
        dyes: Uint8Array.from([255, 0, 0, 255, 0, 0, 0, 0, 0]),
        faces: Uint16Array.from([0, 1, 2]),
        projection: new Uint8Array(3),
        uvs: Uint16Array.from([0, 0, 65535, 0, 0, 65535]),
    };
}

describe("modular skeleton", () => {
    test("places the knee and elbow joints at the formula rig's bend pivots", () => {
        const joints = skeleton(standardJoints);
        const head = (name: string) => joints.find(j => j.name === name)!.head[1];
        expect(joints.map(j => j.name)).toEqual([...jointNames]);
        expect(head("shin.L")).toBeCloseTo(rigBands(standardJoints).knees[2]);
        expect(head("forearm.R")).toBeCloseTo(rigBands(standardJoints).elbows[2]);
    });

    test("weights follow the rig bands by binding", () => {
        expect(influence([-.1, .2, 0], "boot", standardJoints)).toEqual({ root: 0, "thigh.L": 0, "shin.L": 1 });
        const calf = influence([.1, knee - .3, 0], "leg", standardJoints);
        expect(calf["shin.R"]).toBeCloseTo(1);
        const thigh = influence([.1, hip - .4, 0], "leg", standardJoints);
        expect(thigh["thigh.R"]! + thigh["shin.R"]!).toBeCloseTo(1);
        expect(thigh["thigh.R"]).toBeGreaterThan(thigh["shin.R"]!);
        expect(influence([-.4, shoulder + .2, 0], "arm", standardJoints)).toEqual({ root: 1, spine: 0 });
        expect(influence([.4, elbow - .5, 0], "arm", standardJoints)["forearm.R"]).toBeCloseTo(1);
        expect(influence([0, 3, 0], "body", standardJoints)).toEqual({ root: 1, spine: 0 });
        const lock = influence([0, shoulder - .4, 0], "waves", standardJoints);
        expect(lock["hair.L"]).toBeCloseTo(.5);
        expect(lock["hair.R"]).toBeCloseTo(.5);
    });

    test("packs at most four weights that sum to 255", () => {
        const packed = packInfluence({ root: .3333, spine: .3333, "thigh.L": .3334, "shin.L": 0 });
        expect(packed.weights.reduce((a, b) => a + b, 0)).toBe(255);
        expect(packed.joints.slice(0, 3)).toEqual([2, 0, 1]);
        expect(packed.weights[3]).toBe(0);
    });
});

describe("part files", () => {
    test("join parts in order like the exporter's pack", () => {
        const a = triangle(0), b = triangle(100);
        const joined = readPacked(packParts([a, b]));
        expect([...joined.faces]).toEqual([0, 1, 2, 3, 4, 5]);
        expect([...joined.positions.subarray(9)]).toEqual([...b.positions]);
        expect(packParts([readPacked(packParts([a]))])).toEqual(packParts([a]));
    });

    test("a glb round trip restores the packed streams and Shallot decodes its skin", () => {
        const part = { ...triangle(0), name: "probe", joints: new Uint8Array(12).fill(2), weights: Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]) };
        const file = writeGlb(part, skeleton(standardJoints), { piece: "body" });
        const back = readGlb(file);
        expect(packParts([back])).toEqual(packParts([part]));
        expect(back.joints).toEqual(part.joints);
        const { json, bin } = parseGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
        const scene = parseGltf(json, [bin!]);
        expect(scene.skins[0]!.joints).toHaveLength(jointNames.length);
        expect(scene.meshes[0]!.weights![0]).toBeCloseTo(1);
    });
});
