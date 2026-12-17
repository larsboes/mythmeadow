import { expect, test } from "bun:test";
import { castEnabled, castStudy } from "../../client/render/avatar/avatar-cast";
import { loadSignatureMesh, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { defaultWardrobe } from "../../domain/characters";
import { v3 } from "./mesh-tuples";

test("Linnea's half-up fringe crosses both sides of the forehead above the brows", async () => {
    if (!castEnabled("Linnea")) return;
    for (const key of ["linnea-coastal", "linnea-stockholm", "linnea-midsummer"] as const) {
        const style = { ...defaultWardrobe };
        castStudy(key)!.dress(style);
        await loadSignatureMesh(key);
        const head = signatureParts(key, style)[0]!;
        const fringe = v3(head.vertices).filter(([, y, z], i) =>
            head.paintMasks![3*i + 1] && y > 2.95 && y < 3 && z > .13);
        for (const side of [-1, 1]) {
            expect(fringe.some(([x]) => side*x > .04 && side*x < .094), key).toBeTrue();
        }
    }
});

test("Coastal's forward locks lie outside the folded knit on both shoulders", async () => {
    for (const key of ["linnea-coastal", "kit-sound"] as const) {
        const study = castStudy(key)!;
        if (!castEnabled(study.character)) continue;
        const style = { ...defaultWardrobe };
        study.dress(style);
        await loadSignatureMesh(key);
        const parts = signatureParts(key, style);
        const wrap = v3(parts.find(m => m.panel === "scarf")!.vertices);
        const hair = parts.filter(m => m.binding === "waves").flatMap(m => v3(m.vertices));
        const sides = new Set<number>();
        let clearance = Infinity;
        // Sample the front projection. Neither tip may emerge from behind the wrap.
        for (const [x, y, z] of hair) {
            if (z <= .08 || y > 2.66) continue;
            for (const [u, v, depth] of wrap) {
                if (depth <= 0 || (x - u) ** 2 + (y - v) ** 2 >= .013 ** 2) continue;
                sides.add(Math.sign(x));
                clearance = Math.min(clearance, z - depth);
            }
        }
        expect(sides, key).toEqual(new Set([-1, 1]));
        expect(clearance, key).toBeGreaterThan(0);
    }
});
