import { describe, expect, test } from "bun:test";
import { compareMeshes, driftLimit, verdict } from "../../scripts/compare-avatar-mesh";
import { compareLook } from "../../scripts/compare-avatar-assembly";
import { cutParts, patternOf, patterns } from "../../scripts/avatar-parts/committed";
import { cast } from "../client/render/avatar/avatar-cast";
import { paintBytes, readPaint } from "../client/render/avatar/avatar-look-paint";
import { writeGarmentFile } from "../../scripts/avatar-parts/garment-encoder";
import { readGarmentFile } from "../client/render/avatar/avatar-garment-file";
import { packParts, partAttributes, positionScale, writeGlb, type PackedPart } from "../client/render/avatar/avatar-glb";
import { standardJoints } from "../client/render/avatar/avatar-rig";
import { skeleton } from "../../scripts/avatar-parts/weights";

const part = (): PackedPart => ({
    positions: Int16Array.from([0, 0, 0, positionScale, 0, 0, 0, positionScale, 0]),
    normals: Int8Array.from([0, 0, 127, 0, 0, 127, 0, 0, 127]), colors: new Uint8Array(9).fill(100), dyes: new Uint8Array(9),
    faces: Uint16Array.from([0, 1, 2]), projection: new Uint8Array(3), uvs: new Uint16Array(6),
});
/** The difference after one edit to the rebuilt mesh. */
function edited(edit: (p: PackedPart) => void) {
    const rebuilt = part();
    edit(rebuilt);
    return compareMeshes([packParts([rebuilt])], [packParts([part()])]);
}

describe("mesh comparison", () => {
    test("separates equal meshes, drift and a change of paint", () => {
        expect(verdict(edited(() => {}))).toBe("identical");
        const drift = edited(p => { p.colors[4]! += driftLimit; });
        expect(drift).toMatchObject({ shape: 0, normals: 0, paint: driftLimit, paintValues: 1 });
        expect(verdict(drift)).toBe("drift");
        expect(verdict(edited(p => { p.colors[4]! -= driftLimit + 1; }))).toBe("change");
    });

    test("measures the largest shape and normal difference", () => {
        const moved = edited(p => { p.positions[3]! += positionScale / 4; });
        expect(moved.shape).toBeCloseTo(.25);
        expect(verdict(moved)).toBe("change");
        const turned = edited(p => p.normals.set([0, 127, 0], 3));
        expect(turned.normals).toBeCloseTo(90);
        expect(verdict(turned)).toBe("change");
        // Parallel normals with other bytes still count.
        expect(verdict(edited(p => p.normals.set([0, 0, 126], 3)))).toBe("change");
    });

    test("any other stream, count or piece is a change", () => {
        expect(verdict(edited(p => { p.dyes[0] = 1; }))).toBe("change");
        expect(verdict(edited(p => { p.uvs[0] = 1; }))).toBe("change");
        expect(verdict(edited(p => p.faces.set([0, 2, 1])))).toBe("change");
        expect(verdict(compareMeshes([packParts([part(), part()])], [packParts([part()])]))).toBe("change");
        expect(verdict(compareMeshes([], [packParts([part()])]))).toBe("change");
    });
});

test("a committed piece cuts back into its listed parts, and a stale listing fails", () => {
    const second = { ...part(), colors: new Uint8Array(9).fill(7) };
    const listed = (slug: string, vertices = 3) => ({ slug, name: slug, role: "skin", piece: "body", hairTrim: false, vertices, triangles: 1 });
    const packed = [packParts([part(), second])];
    const parts = cutParts(["body"], packed, [listed("a"), listed("b")]);
    expect(parts.get("a")).toEqual(part());
    expect(parts.get("b")).toEqual(second);
    expect(() => cutParts(["body"], packed, [listed("a")])).toThrow("Export the parts again");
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

/** How far `shade_seams` in scripts/character/surface.py looks for an occluder: its ray, its start offset and rounding. */
const shadowReach = .125 + .003 + 2 / positionScale;

/** A test whether a surface point lies within the shadow reach of any triangle of these parts. */
function shadowOf(parts: readonly PackedPart[]) {
    const reach = shadowReach * positionScale;
    // Triangles by the cells that their reach touches, so a point meets only the triangles of its own cell.
    const cells = new Map<string, { corners: number[][]; low: number[]; high: number[] }[]>();
    const cell = (n: number) => Math.floor(n / reach);
    for (const { positions, faces } of parts) for (let f = 0; f < faces.length; f += 3) {
        const corners = [0, 1, 2].map(c => [...positions.subarray(3 * faces[f + c]!, 3 * faces[f + c]! + 3)]);
        const low = [0, 1, 2].map(k => Math.min(corners[0]![k]!, corners[1]![k]!, corners[2]![k]!) - reach);
        const high = [0, 1, 2].map(k => Math.max(corners[0]![k]!, corners[1]![k]!, corners[2]![k]!) + reach);
        const [x, y, z] = low.map(cell), [right, top, front] = high.map(cell);
        for (let i = x!; i <= right!; i++) for (let j = y!; j <= top!; j++) for (let k = z!; k <= front!; k++) {
            const key = `${i},${j},${k}`, held = cells.get(key);
            if (held) held.push({ corners, low, high }); else cells.set(key, [{ corners, low, high }]);
        }
    }
    return (point: readonly number[]) =>
        (cells.get(point.map(cell).join()) ?? []).some(({ corners, low, high }) =>
        point[0]! >= low[0]! && point[0]! <= high[0]! && point[1]! >= low[1]! && point[1]! <= high[1]!
        && point[2]! >= low[2]! && point[2]! <= high[2]! && distance(point, corners) <= reach);
}

/** Distance from a point to a triangle: to its plane when the point projects inside, otherwise to its nearest edge. */
function distance(p: readonly number[], corners: readonly number[][]) {
    const minus = (u: readonly number[], v: readonly number[]) => u.map((n, k) => n - v[k]!);
    const dot = (u: readonly number[], v: readonly number[]) => u.reduce((sum, n, k) => sum + n * v[k]!, 0);
    const cross = (u: readonly number[], v: readonly number[]) =>
        [0, 1, 2].map(k => u[(k + 1) % 3]! * v[(k + 2) % 3]! - u[(k + 2) % 3]! * v[(k + 1) % 3]!);
    const normal = cross(minus(corners[1]!, corners[0]!), minus(corners[2]!, corners[0]!));
    const edges = corners.map((from, i) => ({ from, along: minus(corners[(i + 1) % 3]!, from) }));
    if (dot(normal, normal) && edges.every(({ from, along }) => dot(cross(along, minus(p, from)), normal) >= 0)) {
        return Math.abs(dot(minus(p, corners[0]!), normal)) / Math.hypot(...normal);
    }
    return Math.min(...edges.map(({ from, along }) => {
        const to = minus(p, from);
        const t = Math.max(0, Math.min(1, dot(to, along) / (dot(along, along) || 1)));
        return Math.hypot(...minus(to, along.map(n => n * t)));
    }));
}

test("measures the distance to a triangle's face, edge and corner", () => {
    const triangle = [[0, 0, 0], [4, 0, 0], [0, 4, 0]];
    expect(distance([1, 1, 3], triangle)).toBeCloseTo(3);
    expect(distance([2, -2, 0], triangle)).toBeCloseTo(2);
    expect(distance([-3, -4, 0], triangle)).toBeCloseTo(5);
});

describe("checked-in part files", () => {
    // An owner's look equals today's, except that its garments carry no hair shadow.
    test.each(patterns())("%s assembles to today's mesh without the hair shadow", async look => {
        const { names, records, worn, today, packed, hairTrim, hairTrimToday } = await compareLook(look);
        expect(hairTrim).toEqual(hairTrimToday.map(range => [...range]));
        const assembled = cutParts(names, names.map(name => packed[name]!), records);
        // The bake leaves out hair and the trims in it, such as Mira's bow.
        const nearHair = shadowOf(records.filter(r => r.role === "hair" || r.hairTrim).map(r => today.get(r.slug)!));
        const unexplained: string[] = [];
        let lighter = 0;
        for (const { slug } of records) {
            const { colors, ...rest } = assembled.get(slug)!, { colors: before, ...restBefore } = today.get(slug)!;
            expect(rest).toEqual(restBefore);
            for (let i = 0; i < colors.length; i += 3) {
                if (colors[i] === before[i] && colors[i + 1] === before[i + 1] && colors[i + 2] === before[i + 2]) continue;
                const change = [0, 1, 2].map(k => colors[i + k]! - before[i + k]!);
                lighter++;
                if (!worn.has(slug) || change.some(c => c < 0) || !nearHair([...rest.positions.subarray(i, i + 3)])) {
                    unexplained.push(`${slug} vertex ${i / 3}: ${change}`);
                }
            }
        }
        expect(unexplained).toEqual([]);
        // Mira's loose waves lie on her coat. Without this count, a bake that kept their shadow would pass.
        if (look === "mira-chic") expect(lighter).toBeGreaterThan(0);
    });

    // The own parts share shape files between looks, so every look of the cast is compared.
    test.each(patterns())("the looks that wear %s keep the skin and hair of today's mesh", async pattern => {
        for (const study of cast.filter(study => patternOf(study) === pattern)) {
            const { names, records, worn, today, packed, parts, hairTrim, hairTrimToday } = await compareLook(study.key);
            expect(hairTrim, study.key).toEqual(hairTrimToday.map(range => [...range]));
            const assembled = cutParts(names, names.map(name => packed[name]!), records.map(record => {
                const part = parts.get(record.slug)!;
                return { ...record, vertices: part.projection.length, triangles: part.faces.length / 3 };
            }));
            const own = records.filter(r => !worn.has(r.slug)).map(r => r.slug);
            expect(own.length, study.key).toBeGreaterThan(0);
            for (const slug of own) {
                const same = Buffer.from(packParts([assembled.get(slug)!])).equals(Buffer.from(packParts([today.get(slug)!])));
                expect(same, `${study.key} ${slug}`).toBeTrue();
            }
        }
    });
});
