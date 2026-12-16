import { describe, expect, it } from "bun:test";
import { readWardrobe } from "../../domain/characters";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarFaces, paintFaces } from "../../client/render/avatar/avatar-raster";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { createTestRasterContext } from "./raster-fixture";
import { v3 } from "./mesh-tuples";

// Models build from loaded meshes. Load them here, so this file does not depend on test order.
await Promise.all([loadSignatureMesh(signatureFor(0, readWardrobe({}))!), loadSignatureMesh("rowan-autumn")]);

describe("avatar supersampled rasterization", () => {
    it("produces anti-aliased silhouette edges when supersample is 2", () => {
        const faces = avatarFaces(avatarModel(0));
        const { ctx, readOutput } = createTestRasterContext(88, 94);
        paintFaces(ctx, faces, { yaw: .45, tilt: .33, center: 1.43, zoom: .61 }, undefined, {
            outline: true,
            supersample: 2,
        });
        const image = readOutput();
        expect(image).toBeDefined();
        expect(image!.width).toBe(88);
        expect(image!.height).toBe(94);

        let opaque = 0;
        let partialAlpha = 0;
        for (let i = 3; i < image!.data.length; i += 4) {
            const a = image!.data[i]!;
            if (a === 255) opaque++;
            else if (a > 0) partialAlpha++;
        }
        expect(opaque).toBeGreaterThan(200);
        expect(partialAlpha).toBeGreaterThan(20);
    });

    it("tucks voluminous hair cleanly under hats without exceeding crown bounds", () => {
        const bare = avatarModel(0, readWardrobe({ hairStyle: 9, headwear: 1 }));
        const hatted = avatarModel(0, readWardrobe({ hairStyle: 9, headwear: 5 }));
        const hairOnly = hatted.slice(1, bare.length);
        const maxRadius = (meshes: ReturnType<typeof avatarModel>) =>
            Math.max(...meshes.flatMap((m) =>
                v3(m.vertices).filter(([, y]) => y > 2.96).map(([x, , z]) => Math.hypot(x, z))));
        expect(maxRadius(hairOnly)).toBeLessThan(maxRadius(bare.slice(1)));
    });
});
