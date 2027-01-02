/** Browser side of compare:parts. Draws one look in each review view, with the meshes the page's `?parts=` selects. */
import { characters, defaultWardrobe } from "../src/domain/characters";
import { castStudy } from "../src/client/render/avatar/avatar-cast";
import { renderCard } from "../src/client/render/avatar/avatar-card";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth } from "../src/client/render/avatar/avatar-bake";
import { loadAvatarTexture, readAvatarTexturePixels } from "../src/client/render/avatar/avatar-projection";

const cell = [264, 440] as const;

/** PNG data URLs of the front, the back and a running step. */
export async function drawLook(key: string): Promise<string[]> {
    const study = castStudy(key as Parameters<typeof castStudy>[0])!;
    const appearance = characters.findIndex(c => c.name === study.character);
    const style = { ...defaultWardrobe };
    study.dress(style);
    const canvas = (width: number, height: number) =>
        Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true })!;
    const urls: string[] = [];
    for (const yaw of [.23, .23 + Math.PI]) {
        const ctx = canvas(...cell);
        await renderCard(ctx, appearance, style, { yaw, tilt: .02, center: 1.65, zoom: .56 });
        urls.push(ctx.canvas.toDataURL());
    }
    const ctx = canvas(2 * spriteWidth, 2 * spriteHeight);
    await bakeAvatarSprite(ctx, { key, look: spriteLook(appearance, style), appearance, style, direction: 1, pose: "run-2" }, async name => {
        const image = await loadAvatarTexture(name);
        return image && readAvatarTexturePixels(image);
    });
    urls.push(ctx.canvas.toDataURL());
    return urls;
}

/** Put today's drawings beside the parts' drawings. Returns the row and the share of drawn pixels that differ visibly. */
export async function compareDrawings(today: readonly string[], parts: readonly string[], visible: number) {
    const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
    });
    const images = await Promise.all([...today, ...parts].map(load)), n = today.length;
    const pixels = images.map(image => {
        const ctx = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height).data;
    });
    let drawn = 0, changed = 0, largest = 0;
    for (let view = 0; view < n; view++) {
        const a = pixels[view]!, b = pixels[view + n]!;
        for (let i = 0; i < a.length; i += 4) {
            if (!a[i + 3] && !b[i + 3]) continue;
            drawn++;
            const d = Math.max(...[0, 1, 2, 3].map(k => Math.abs(a[i + k]! - b[i + k]!)));
            largest = Math.max(largest, d);
            if (d > visible) changed++;
        }
    }
    const height = Math.max(...images.map(image => image.height));
    const row = Object.assign(document.createElement("canvas"), { width: images.reduce((sum, image) => sum + image.width, 0), height });
    const ctx = row.getContext("2d")!;
    ctx.fillStyle = "#e9e4d8";
    ctx.fillRect(0, 0, row.width, height);
    let x = 0;
    for (let view = 0; view < n; view++) for (const image of [images[view]!, images[view + n]!]) {
        ctx.drawImage(image, x, height - image.height);
        x += image.width;
    }
    return { row: row.toDataURL("image/webp", .9), changed: changed / drawn, largest };
}
