import { expect, test } from "bun:test";
import { defaultWardrobe } from "../../domain/characters";
import { loadSignatureMesh, signatureDyes, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { readAvatarTexturePixels } from "../../client/render/avatar/avatar-projection";
import { avatarFaces, paintFaces } from "../../client/render/avatar/avatar-raster";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { createTestRasterContext } from "./raster-fixture";

test("a composed face texture passes through both preview and mesh reads without another canvas", () => {
    const { ctx } = createTestRasterContext(2, 2);
    const pixels = ctx.createImageData(2, 2);
    expect(readAvatarTexturePixels(pixels)).toBe(pixels);
    expect(readAvatarTexturePixels(pixels, "mesh")).toBe(pixels);
});

test("the hand in Mira's profile drawing cannot stamp the hip in the turntable or sprint", async () => {
    await loadSignatureMesh("mira");
    const { ctx, readOutput } = createTestRasterContext(160, 160);
    const texture = ctx.createImageData(1536, 1024);
    // Mark only the occluding forearm on the side sheet. Keep the two visible sheets green.
    for (let y = 0; y < texture.height; y++) {
        for (let x = 0; x < texture.width; x++) {
            const hand = x > 640 && x < 880 && y > 365 && y < 545;
            texture.data[(y * texture.width + x) * 4 + Number(!hand)] = 255;
        }
    }
    const clear = ctx.createImageData(1536, 1024);
    for (let i = 1; i < clear.data.length; i += 4) clear.data[i] = 255;
    const model = signatureParts("mira", defaultWardrobe);
    for (const pose of ["rest", "run-2"] as const) {
        const faces = avatarFaces(poseAvatar(model, pose));
        for (const yaw of [Math.PI / 4, -Math.PI / 2]) {
            const render = (texture: ImageData) => paintFaces(ctx, faces, { yaw, tilt: 0, zoom: 2, center: 1.74 }, {
                signature: "mira", texture, dyes: signatureDyes("mira", defaultWardrobe),
            }, { outline: false });
            render(texture);
            const { data } = readOutput()!;
            expect(data.some((value, i) => i % 4 === 1 && value > 100)).toBeTrue();
            render(clear);
            expect(Buffer.from(data).equals(Buffer.from(readOutput()!.data))).toBeTrue();
        }
    }
});
