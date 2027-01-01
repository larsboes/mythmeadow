import { describe, expect, test } from "bun:test";
import { compareMeshes, driftLimit, verdict } from "../../scripts/compare-avatar-mesh";
import { compareLook } from "../../scripts/compare-avatar-assembly";
import { cutParts } from "../../scripts/avatar-parts/committed";
import { packParts, positionScale, type PackedPart } from "../client/render/avatar/avatar-glb";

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

/** How far `shade_seams` in scripts/character/surface.py looks for an occluder: its ray, its start offset and rounding. */
const shadowReach = .125 + .003 + 2 / positionScale;

/** Whether a surface point lies within the shadow reach of any triangle of these parts. */
function nearAny(parts: readonly PackedPart[], point: readonly number[]) {
    const reach = shadowReach * positionScale;
    return parts.some(({ positions, faces }) => {
        for (let f = 0; f < faces.length; f += 3) {
            const [a, b, c] = [3 * faces[f]!, 3 * faces[f + 1]!, 3 * faces[f + 2]!] as const;
            let near = true;
            for (let k = 0; near && k < 3; k++) {
                const x = positions[a + k]!, y = positions[b + k]!, z = positions[c + k]!;
                near = point[k]! >= Math.min(x, y, z) - reach && point[k]! <= Math.max(x, y, z) + reach;
            }
            if (near && distance(point, [a, b, c].map(o => [...positions.subarray(o, o + 3)])) <= reach) return true;
        }
        return false;
    });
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
    test.each(["mira-wayfarer", "jun-scout", "mira-chic"])("%s assembles to today's mesh without the hair shadow", async look => {
        const { names, records, worn, today, packed, hairTrim, hairTrimToday } = await compareLook(look);
        expect(hairTrim).toEqual(hairTrimToday.map(range => [...range]));
        const assembled = cutParts(names, names.map(name => packed[name]!), records);
        const hair = records.filter(r => r.role === "hair").map(r => today.get(r.slug)!);
        const unexplained: string[] = [];
        let lighter = 0;
        for (const { slug } of records) {
            const { colors, ...rest } = assembled.get(slug)!, { colors: before, ...restBefore } = today.get(slug)!;
            expect(rest).toEqual(restBefore);
            for (let i = 0; i < colors.length; i += 3) {
                const change = [0, 1, 2].map(k => colors[i + k]! - before[i + k]!);
                if (change.every(c => c === 0)) continue;
                lighter++;
                if (!worn.has(slug) || change.some(c => c < 0) || !nearAny(hair, [...rest.positions.subarray(i, i + 3)])) {
                    unexplained.push(`${slug} vertex ${i / 3}: ${change}`);
                }
            }
        }
        expect(unexplained).toEqual([]);
        // Mira's loose waves lie on her coat. Without this count, a bake that kept their shadow would pass.
        if (look === "mira-chic") expect(lighter).toBeGreaterThan(0);
    });

    test.each(["jun-in-mira-wayfarer", "mira-in-jun-scout", "jun-in-mira-chic"])("%s keeps its own skin and hair", async look => {
        const { pieces } = await compareLook(look);
        expect(pieces.find(p => p.piece === "arm")!.same).toBe(true);
    });
});
