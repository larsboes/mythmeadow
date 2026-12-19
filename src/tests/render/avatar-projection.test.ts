import { expect, test } from "bun:test";
import { readAvatarTexturePixels } from "../../client/render/avatar/avatar-projection";
import { createTestRasterContext } from "./raster-fixture";

test("a composed face texture passes through both preview and mesh reads without another canvas", () => {
    const { ctx } = createTestRasterContext(2, 2);
    const pixels = ctx.createImageData(2, 2);
    expect(readAvatarTexturePixels(pixels)).toBe(pixels);
    expect(readAvatarTexturePixels(pixels, "mesh")).toBe(pixels);
});
