import { describe, expect, it } from "bun:test";
import { readWardrobe } from "../../domain/characters";
import { castStudy } from "../../client/render/avatar/avatar-cast";
import { loadLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarFaces, paintFaces } from "../../client/render/avatar/avatar-raster";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { createTestRasterContext } from "./raster-fixture";
import { v3 } from "./mesh-tuples";

// Models build from loaded meshes. Load them here, so this file does not depend on test order.
await Promise.all([loadSignatureMesh(signatureFor(0, readWardrobe({}))!), loadSignatureMesh("rowan-autumn")]);

it("Mira’s wrap linings hide the room above the raised hem", async () => {
    // Look straight into each opening without legs or accessories to mask a hole.
    for (const [key, center, yaw] of [["mira-wayfarer", 1.45, -.61], ["mira-festival", .85, .52]] as const) {
        const parts = await loadLook(await castStudy(key)!.load());
        const skirt = parts.find(part => part.binding === "skirt")!;
        const { ctx, readOutput } = createTestRasterContext(320, 320);
        paintFaces(ctx, avatarFaces([skirt]), { yaw, center, tilt: 0, zoom: 2 });
        const { width, height, data } = readOutput()!;
        for (let x = 120; x < 200; x++) {
            let last = -1;
            for (let y = 0; y < height; y++) {
                if (!data[4 * (y * width + x) + 3]) continue;
                if (last !== -1 && last !== y - 1) throw new Error(`${key}: gap at column ${x} after row ${last}`);
                last = y;
            }
            expect(last, key).toBeGreaterThan(height / 2);
        }
    }
});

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
