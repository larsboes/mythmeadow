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

describe("checked-in part files", () => {
    // Each owner's garments carry the finish of its own look, so assembly must return today's mesh.
    test.each(["mira-wayfarer", "jun-scout", "mira-chic"])("%s assembles to today's mesh byte for byte", async look => {
        const { pieces, differing, hairTrim, hairTrimToday } = await compareLook(look);
        expect(pieces.filter(p => !p.same)).toEqual([]);
        expect(differing).toEqual([]);
        expect(hairTrim).toEqual(hairTrimToday.map(range => [...range]));
    });

    test.each(["jun-in-mira-wayfarer", "mira-in-jun-scout", "jun-in-mira-chic"])("%s keeps its own skin and hair", async look => {
        const { pieces } = await compareLook(look);
        expect(pieces.find(p => p.piece === "arm")!.same).toBe(true);
    });
});
