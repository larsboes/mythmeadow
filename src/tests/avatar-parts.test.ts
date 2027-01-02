import { describe, expect, test } from "bun:test";
import { parseGlb, parseGltf } from "@dylanebert/shallot/gltf";
import { packParts, partAttributes, readPacked, readPartGlb, writeGlb, type PackedPart } from "../client/render/avatar/avatar-glb";
import { influence, influences, jointNames, packInfluence, skeleton, weigh } from "../client/render/avatar/avatar-weights";
import { gaitFrames, gaitPose } from "../client/render/avatar/avatar-gait";
import { poseAvatar, rigBands, standardJoints, type RigMesh, type RigPose } from "../client/render/avatar/avatar-rig";
import { skinParts } from "../client/render/avatar/avatar-skeleton";
import type { Vec3 } from "../client/render/mesh";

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
        expect(influence([.2, standardJoints.hip + .19, .1], "bag", standardJoints).bag).toBeCloseTo(.5);
        const lock = influence([0, shoulder - .4, 0], "waves", standardJoints);
        expect(lock["hair.L"]).toBeCloseTo(.5);
        expect(lock["hair.R"]).toBeCloseTo(.5);
    });

    test("a skirt that would lose a skirt term keeps the formula rig with root weights, as a coat does", () => {
        // Wayfarer's hem sits near hip - 0.3; a long hem at hip - 0.6 needs more skirt terms than four joints hold.
        const at = (y: number, z: number) => ({ ...triangle(0), positions: Int16Array.from([.2, y, z, -.2, y, z, 0, y, -z], v => Math.round(v * 8192)) });
        const short = weigh(at(hip - .28, .2), "skirt", standardJoints);
        expect(short.formula).toBe(false);
        expect(short.joints.some(j => j > 0)).toBe(true);
        const long = weigh(at(hip - .6, .2), "skirt", standardJoints);
        expect(long.formula).toBe(true);
        expect([...long.joints].every(j => j === 0)).toBe(true);
        expect(weigh(at(hip - .28, .2), "coat", standardJoints).formula).toBe(true);
        expect(weigh(at(hip - .6, .2), "leg", standardJoints).formula).toBe(false);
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
        const file = writeGlb({ name: part.name, attributes: partAttributes(part), indices: part.faces }, skeleton(standardJoints));
        const back = readPartGlb(file);
        expect(packParts([back])).toEqual(packParts([part]));
        expect(back.joints).toEqual(part.joints);
        const { json, bin } = parseGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
        const scene = parseGltf(json, [bin!]);
        expect(scene.skins[0]!.joints).toHaveLength(jointNames.length);
        expect(scene.meshes[0]!.weights![0]).toBeCloseTo(1);
    });
});

describe("skinning against the formula rig", () => {
    const joints = standardJoints;
    const influence = influences(joints);
    /** One vertex per binding where the formula rotates a whole limb or translates a garment. The skirt
     * probes stay at Wayfarer's hem height: a longer back hem needs more terms than four joints hold. */
    const probes: [RigMesh["binding"], Vec3][] = [
        ["boot", [-.1, .1, .05]], ["leg", [.1, knee - .4, 0]], ["leg", [-.12, hip - .1, .02]],
        ["arm", [.4, elbow - .6, 0]], ["arm", [-.45, shoulder - .3, .03]], ["body", [0, hip + .4, .1]],
        ["bag", [.2, hip, .1]], ["skirt", [.2, hip - .28, .2]], ["skirt", [-.18, hip - .25, -.2]],
    ];
    const part = (binding: RigMesh["binding"], point: Vec3) => {
        const packed = packInfluence(influence(point, binding));
        return { vertices: Float64Array.from(point), normals: Float64Array.from([0, 0, 1]), faces: new Uint16Array(0),
            color: "#fff", binding, joints: Uint8Array.from(packed.joints), weights: Uint8Array.from(packed.weights) };
    };

    test("rest is the identity", () => {
        const probe = part("leg", [.1, 1, 0]);
        expect(skinParts([probe], "rest", joints)[0]!.vertices).toEqual(probe.vertices);
    });

    test("every walk and run frame lands within a thousandth of the rest height", () => {
        for (const pose of ["poised", "heroic", ...gaitFrames.flatMap(f => [gaitPose("walk", f), gaitPose("run", f)])] as RigPose[]) {
            for (const [binding, point] of probes) {
                const probe = part(binding, point);
                const formula = poseAvatar([probe], pose, joints)[0]!.vertices;
                const skinned = skinParts([probe], pose, joints)[0]!.vertices;
                const gap = Math.hypot(...[0, 1, 2].map(a => formula[a]! - skinned[a]!));
                expect({ pose, binding, point, under: gap < .003 }).toEqual({ pose, binding, point, under: true });
            }
        }
    });
});

describe("the GPU clip", () => {
    test("Shallot's evaluation of the clip and inverse binds reproduces CPU skinning in every frame", async () => {
        const { gaitClip } = await import("../client/world3d/avatar-skinned");
        const { evaluateGltfAnimation } = await import("@dylanebert/shallot/gltf");
        const joints = standardJoints;
        const frames = ["rest", "poised", "heroic", ...gaitFrames.flatMap(f => [gaitPose("walk", f), gaitPose("run", f)])] as RigPose[];
        const probes: [RigMesh["binding"], Vec3][] = [["leg", [.12, knee - .2, .03]], ["arm", [-.42, elbow - .1, .02]],
            ["skirt", [.15, hip - .2, .15]], ["bag", [.2, hip + .19, .1]], ["waves", [.05, shoulder - .3, -.1]], ["body", [0, hip + .4, .1]]];
        for (const [binding, point] of probes) {
            const packed = packInfluence(influences(joints)(point, binding));
            const probe = { ...triangle(0), name: "probe", joints: Uint8Array.from([...packed.joints, ...packed.joints, ...packed.joints]),
                weights: Uint8Array.from([...packed.weights, ...packed.weights, ...packed.weights]) };
            probe.positions = Int16Array.from([...point, ...point, ...point], v => Math.round(v * 8192));
            const file = writeGlb({ name: "probe", attributes: partAttributes(probe), indices: probe.faces }, skeleton(joints));
            const { json, bin } = parseGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
            const scene = parseGltf(json, [bin!]);
            const clip = gaitClip(joints, frames);
            const [rx, ry, rz] = scene.meshes[0]!.vertices; const rest = [rx!, ry!, rz!];
            frames.forEach((pose, f) => {
                const poses = evaluateGltfAnimation(scene.nodes, clip, f);
                // Compose each node's global from its parent's, as the kernel does, then blend skin matrices.
                const globals = new Map<number, number[]>();
                const local = (i: number) => {
                    const { translation: [tx, ty, tz], rotation: [qx, qy, qz, qw], scale: [sx, sy, sz] } = poses[i]!;
                    const r = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw),
                        2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw),
                        2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)];
                    return [r[0]! * sx, r[1]! * sy, r[2]! * sz, tx, r[3]! * sx, r[4]! * sy, r[5]! * sz, ty, r[6]! * sx, r[7]! * sy, r[8]! * sz, tz];
                };
                const mul = (a: number[], b: number[]) => [0, 1, 2].flatMap(row => [0, 1, 2, 3].map(col =>
                    a[4 * row]! * b[col]! + a[4 * row + 1]! * b[4 + col]! + a[4 * row + 2]! * b[8 + col]! + (col === 3 ? a[4 * row + 3]! : 0)));
                scene.nodes.forEach((node, i) => globals.set(i, node.parent < 0 ? local(i) : mul(globals.get(node.parent)!, local(i))));
                const skin = scene.skins[0]!;
                const blended = new Array(12).fill(0);
                for (let k = 0; k < 4; k++) {
                    const w = packed.weights[k]! / 255;
                    if (!w) continue;
                    const ibm = skin.inverseBindMatrices.subarray(16 * packed.joints[k]!, 16 * packed.joints[k]! + 16);
                    const bind = [ibm[0]!, ibm[4]!, ibm[8]!, ibm[12]!, ibm[1]!, ibm[5]!, ibm[9]!, ibm[13]!, ibm[2]!, ibm[6]!, ibm[10]!, ibm[14]!];
                    const node = scene.nodes.findIndex(n => n.index === skin.joints[packed.joints[k]!]);
                    mul(globals.get(node)!, bind).forEach((v, e) => { blended[e] += w * v; });
                }
                const gpu = [0, 1, 2].map(r => blended[4 * r] * rest[0] + blended[4 * r + 1] * rest[1] + blended[4 * r + 2] * rest[2] + blended[4 * r + 3]);
                const part = { vertices: Float64Array.from(rest), faces: new Uint16Array(0), color: "#fff", binding,
                    joints: Uint8Array.from(packed.joints), weights: Uint8Array.from(packed.weights) };
                const cpu = skinParts([part], pose, joints)[0]!.vertices;
                for (let a = 0; a < 3; a++) expect({ pose, a, v: gpu[a]! }).toEqual({ pose, a, v: expect.closeTo(cpu[a]!, 6) });
            });
        }
    });
});
