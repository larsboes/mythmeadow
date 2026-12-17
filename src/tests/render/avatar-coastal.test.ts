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
