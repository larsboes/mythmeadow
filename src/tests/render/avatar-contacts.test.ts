import { expect, test } from "bun:test";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitPose } from "../../client/render/avatar/avatar-gait";
import type { RasterContext } from "../../client/render/sprite-pixels";
import { characters, collectionClothes, defaultWardrobe, styleCollections, type Wardrobe } from "../../domain/characters";

function rasterContext() {
    let output: ImageData | undefined;
    const ctx = {
        canvas: { width: spriteWidth, height: spriteHeight },
        clearRect() { output = undefined; },
        createImageData: (w: number, h: number) =>
            ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4), colorSpace: "srgb" }) as ImageData,
        putImageData(image: ImageData) { output = image; },
        getImageData: () => output!,
    } as unknown as RasterContext;
    return { ctx, alpha: (x: number, y: number) => output?.data[(y * spriteWidth + x) * 4 + 3] ?? 0 };
}

const kit = characters.findIndex(({ name }) => name === "Kit");
const polka = styleCollections.find(({ id }) => id === "polka-evening")!;
const looks: [string, Wardrobe][] = [
    ["signature boots", { ...defaultWardrobe }],
    ["Polka Evening footwear", { ...defaultWardrobe, ...collectionClothes(polka, kit) }],
];

test.each(looks)("walk contacts sit on the drawn %s", async (_, style) => {
    for (const frame of [0, 2, 4, 6] as const) {
        const { ctx, alpha } = rasterContext();
        const pose = gaitPose("walk", frame);
        const contacts = await bakeAvatarSprite(ctx, {
            key: `${frame}`, look: spriteLook(kit, style), appearance: kit, style, direction: 1, pose,
        }, async () => undefined);
        for (const [x, y] of contacts!.heels) {
            const px = Math.round(spriteWidth / 2 + x * spriteWidth), py = Math.round(spriteHeight / 2 + y * spriteHeight);
            let opaque = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) opaque = Math.max(opaque, alpha(px + dx, py + dy));
            expect(opaque, `${pose} heel at ${px},${py}`).toBeGreaterThan(128);
        }
    }
});
