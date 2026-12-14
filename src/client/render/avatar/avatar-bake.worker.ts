import { bakeAvatarSprite, spriteHeight, spriteWidth, type SpriteJob, type SpriteReply } from "./avatar-bake";
import { avatarTextureUrl } from "./avatar-projection";
import type { SignatureName } from "./avatar-signatures";

const surface = new OffscreenCanvas(spriteWidth, spriteHeight);
const context = surface.getContext("2d");
if (!context) throw new Error("Offscreen avatar rendering is unavailable.");
const textures = new Map<SignatureName, Promise<ImageData | undefined>>();

async function loadTexture(signature: SignatureName) {
    const cached = textures.get(signature);
    if (cached) return cached;
    const url = await avatarTextureUrl(signature);
    if (!url) return;
    const pending = fetch(url)
        .then((response) => {
            if (!response.ok) throw new Error("Avatar texture could not be loaded.");
            return response.blob();
        })
        .then((blob) => createImageBitmap(blob))
        .then((image) => {
            try {
                if (image.width !== 1536 || image.height !== 1024) return;
                const staging = new OffscreenCanvas(image.width, image.height);
                const pixels = staging.getContext("2d", { willReadFrequently: true })!;
                pixels.drawImage(image, 0, 0);
                return pixels.getImageData(0, 0, image.width, image.height);
            } finally {
                image.close();
            }
        }).catch(() => undefined);
    if (textures.size >= 4) textures.delete(textures.keys().next().value!);
    textures.set(signature, pending);
    return pending;
}

// Only one job is sent at a time, so both the context and its backing surface can be reused.
const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<SpriteJob>) => void): void;
    postMessage(result: SpriteReply, transfer?: Transferable[]): void;
};
workerScope.addEventListener("message", ({ data }) => {
    const scale = data.scale ?? 1;
    const width = spriteWidth * scale, height = spriteHeight * scale;
    if (surface.width !== width || surface.height !== height) {
        surface.width = width;
        surface.height = height;
    }
    void bakeAvatarSprite(context, data, loadTexture).then((contacts) => {
        const bitmap = surface.transferToImageBitmap();
        workerScope.postMessage({ key: data.key, bitmap, contacts }, [bitmap]);
    }).catch(() => workerScope.postMessage({ key: data.key }));
});
