import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { parseGlb } from "@dylanebert/shallot/gltf";
import { lookFiles } from "../../scripts/avatar-parts/cast-files";
import { driftLimit, onlyDrifts, samePacked } from "../../scripts/avatar-parts/drift";
import { writeGarmentFile } from "../../scripts/avatar-parts/garment-encoder";
import { jointNames, skeleton } from "../../scripts/avatar-parts/weights";
import { cast } from "../client/render/avatar/avatar-cast";
import { readGarmentFile } from "../client/render/avatar/avatar-garment-file";
import { partsRoot } from "../client/render/avatar/avatar-garments";
import { partAttributes, positionScale, readGlb, readPartGlb, writeGlb, type PackedPart } from "../client/render/avatar/avatar-glb";
import { paintBytes, readPaint } from "../client/render/avatar/avatar-look-paint";
import { bindings, standardJoints } from "../client/render/avatar/avatar-rig";

/** The most vertices one part may hold. The largest part on 2027-01-02 was a hairstyle of 28,941. */
const partVertexBudget = 30_000;
/** The pieces that assembly knows: the motion groups and the panels in the cast table. */
const slots = new Set<string>([...bindings, "skirt", ...cast.flatMap(({ pieces }) => Object.keys(pieces))]);

const part = (): PackedPart => ({
    positions: Int16Array.from([0, 0, 0, positionScale, 0, 0, 0, positionScale, 0]),
    normals: Int8Array.from([0, 0, 127, 0, 0, 127, 0, 0, 127]), colors: new Uint8Array(9).fill(100), dyes: new Uint8Array(9),
    faces: Uint16Array.from([0, 1, 2]), projection: new Uint8Array(3), uvs: new Uint16Array(6),
});

describe("paint drift", () => {
    const glb = (edit: (p: PackedPart) => void = () => {}) => {
        const mesh = part();
        edit(mesh);
        return writeGlb({ name: "sleeve", indices: mesh.faces, extras: { piece: "sleeves" }, attributes: {
            ...partAttributes({ ...mesh, name: "sleeve", joints: new Uint8Array(12), weights: new Uint8Array(12).fill(64) }),
            _JUN_COLOR: { data: mesh.colors, type: "VEC3", normalized: true },
        } }, skeleton(standardJoints));
    };

    test("a rebuilt part with paint off by the limit is kept, and any other change is not", () => {
        expect(onlyDrifts(glb(), glb())).toBeTrue();
        expect(onlyDrifts(glb(p => { p.colors[4]! += driftLimit; }), glb())).toBeTrue();
        expect(onlyDrifts(glb(p => { p.colors[4]! -= driftLimit + 1; }), glb())).toBeFalse();
        for (const edit of [
            (p: PackedPart) => { p.positions[3]! += 1; }, (p: PackedPart) => { p.normals[2] = 126; },
            (p: PackedPart) => { p.dyes[0] = 1; }, (p: PackedPart) => { p.uvs[0] = 1; }, (p: PackedPart) => { p.faces.set([0, 2, 1]); },
        ]) expect(onlyDrifts(glb(edit), glb())).toBeFalse();
    });

    test("packed shoes follow the same rule", () => {
        const drifted = part(), moved = part();
        drifted.colors[0]! += driftLimit;
        moved.positions[0] = 1;
        expect(samePacked(drifted, part())).toBeTrue();
        expect(samePacked(moved, part())).toBeFalse();
    });
});

test("a look's paint restores every channel and rejects other parts", () => {
    const painted = [{ base: Uint8Array.from([0, 255, 9]), colors: Uint8Array.from([255, 0, 9]) },
        { base: Uint8Array.from([7, 7, 7]), colors: Uint8Array.from([7, 8, 6]) }];
    const bytes = paintBytes(painted);
    expect(readPaint(bytes, painted.map(part => part.base))).toEqual(painted.map(part => part.colors));
    expect(() => readPaint(bytes, [painted[0]!.base])).toThrow("does not match its parts");
});

test("a garment file restores its glb byte for byte and rejects another file", async () => {
    const neutral = { ...part(), name: "sleeve", joints: new Uint8Array(12), weights: new Uint8Array(12).fill(64) };
    // A finish below and above the neutral paint wraps around a byte in the stored difference.
    const glb = writeGlb({ name: "sleeve", indices: neutral.faces, attributes: { ...partAttributes(neutral),
        _JUN_OFFSET: { data: Int16Array.from([0, -1, 1, 300, 0, 0, 0, 0, -300]), type: "VEC3" },
        _JUN_NORMAL: { data: Int8Array.from([0, 0, -127, 127, 0, 0, 0, 1, 126]), type: "VEC3", normalized: true },
        _JUN_COLOR: { data: Uint8Array.from([0, 255, 100, 99, 101, 0, 1, 2, 3]), type: "VEC3", normalized: true },
    } }, skeleton(standardJoints));
    expect(await readGarmentFile(await writeGarmentFile(glb))).toEqual(glb);
    await expect(readGarmentFile(Bun.gzipSync(new Uint8Array(glb)))).rejects.toThrow("Not a garment file");
});

describe("checked-in part files", () => {
    const files = [...new Bun.Glob("{own,garments}/*/*.{part,garment}").scanSync({ cwd: partsRoot })].sort();

    test("every look has its files, and every file belongs to a look", () => {
        const used = new Set(cast.flatMap(({ key }) => lookFiles(key)));
        expect([...used].filter(file => !existsSync(file))).toEqual([]);
        const held = new Bun.Glob("{own,garments,looks}/**/*.{part,garment,paint,ts}").scanSync({ cwd: partsRoot });
        expect([...held].map(file => `${partsRoot}/${file}`).filter(file => !used.has(file))).toEqual([]);
        const images = new Bun.Glob("*.webp").scanSync({ cwd: "art/characters/meshes" });
        expect([...images].map(file => `art/characters/meshes/${file}`).filter(file => !used.has(file))).toEqual([]);
    });

    // Walk the files by folder, so no single test decodes the whole cast.
    test.each([...Map.groupBy(files, file => file.split("/").slice(0, 2).join("/"))])("the parts in %s keep the shared skeleton, valid weights and the vertex budget", async (_, parts) => {
        for (const file of parts) {
            const glb = await readGarmentFile(await Bun.file(`${partsRoot}/${file}`).bytes());
            const { json } = parseGlb(glb.slice().buffer);
            const skin = json.skins![0]!.joints.map(node => json.nodes![node]!.name!);
            // Files store joint indices. New joints are appended, so an older file holds the start of the list.
            expect(skin, file).toEqual(jointNames.slice(0, skin.length));
            const { joints, weights, formula, faces, projection } = readPartGlb(glb);
            const count = projection.length;
            expect(count, file).toBeWithin(1, partVertexBudget + 1);
            expect(faces.length > 0 && faces.every(index => index < count), file).toBeTrue();
            let broken = 0;
            for (let i = 0; i < 4 * count; i += 4) {
                const sum = weights[i]! + weights[i + 1]! + weights[i + 2]! + weights[i + 3]!;
                const root = weights[i] === 255 && joints[i] === 0;
                if (sum !== 255 || Math.max(joints[i]!, joints[i + 1]!, joints[i + 2]!, joints[i + 3]!) >= skin.length || formula && !root) broken++;
            }
            expect(broken, file).toBe(0);
            const { extras } = readGlb(glb);
            expect(slots.has(extras.piece as string), `${file}: ${extras.piece}`).toBeTrue();
        }
    });
});
