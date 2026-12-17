/** Browser side of bake:portraits. Keep previews out of the first-play mesh download. */
import { characters, collectionWardrobe, defaultWardrobe, chooseWardrobeItem, styleCollections, wardrobe } from "../src/domain/characters";
import { detailCells, detailColumns, detailRows, studioSheets, illustratedColumns, wearerCells } from "../src/client/views/outfit-art";
import { fittedPortraitCell, renderFittedPortrait } from "../src/client/render/avatar/avatar-portraits";
import { castEnabled, castStudy, signatureWardrobe } from "../src/client/render/avatar/avatar-cast";
import { renderCard } from "../src/client/render/avatar/avatar-card";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth } from "../src/client/render/avatar/avatar-bake";
import { loadAvatarTexture, readAvatarTexturePixels } from "../src/client/render/avatar/avatar-projection";
import { villagers, villagerOrder, villagerStyle } from "../src/client/render/scene/villagers";
import { signatureFor } from "../src/client/render/avatar/avatar-signatures";

async function sheet(columns: number, rows: number, width: number, height: number,
    paint: (ctx: CanvasRenderingContext2D, column: number, row: number) => Promise<void>) {
    const cell = document.createElement("canvas");
    cell.width = width;
    cell.height = height;
    const ctx = cell.getContext("2d", { willReadFrequently: true })!;
    const atlas = document.createElement("canvas");
    atlas.width = width * columns;
    atlas.height = height * rows;
    const target = atlas.getContext("2d")!;
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            ctx.clearRect(0, 0, width, height);
            await paint(ctx, column, row);
            target.drawImage(cell, column * width, row * height);
        }
    }
    return atlas.toDataURL("image/webp", .86);
}

/** Render the two build modes independently so overlays never replace a fitted choice or vice versa. */
export async function bakeCards(fitted: boolean, wearer: string): Promise<Record<string, string>> {
    if (characters.some(c => castEnabled(c.name) !== fitted)) throw new Error("Wrong cast for outfit cards");
    if (!fitted) return {
        "collection-cards": await sheet(illustratedColumns, characters.length, 144, 240, (ctx, column, id) => {
            const preset = styleCollections[column];
            return renderCard(ctx, id, preset ? collectionWardrobe(preset, id) : defaultWardrobe);
        }),
    };
    if (wearer) {
        const appearance = characters.findIndex(c => c.name === wearer);
        const { file, itemFile, cards, columns, rows } = studioSheets[appearance]!;
        const image = await sheet(columns, rows, 144, 240, async (ctx, column, row) => {
            const study = cards[row * columns + column];
            if (!study) return;
            const style = { ...defaultWardrobe };
            study.dress(style);
            if (signatureFor(appearance, style) !== study.key) throw new Error(`Wrong fitted card for ${study.key}`);
            await renderCard(ctx, appearance, style);
        });
        return {
            [file]: image,
            [itemFile]: await sheet(detailColumns, detailRows, 136, 136, async (ctx, column, row) => {
                const item = detailCells[row * detailColumns + column];
                if (!item) return;
                const { field, index } = item;
                const style = { ...defaultWardrobe };
                style[field] = index;
                if (field === "top" || field === "trousers") {
                    return renderCard(ctx, appearance, style, { yaw: .23, tilt: .02,
                        center: field === "top" ? 2.03 : 1.03, zoom: 1.03 });
                }
                const face = field === "headwear" || field === "eyewear" || field === "earrings" ||
                    field === "accessory" && [4, 6, 8].includes(index);
                const chest = field === "neckwear" || field === "accessory" && [2, 5, 7, 9].includes(index);
                return renderCard(ctx, appearance, style, {
                    yaw: field === "earrings" ? 1.14 : .23, tilt: .03,
                    center: face ? 2.84 : chest ? 2.53 : 2.06,
                    zoom: face ? 2.05 : chest ? 3.2 : 1.42,
                });
            }),
        };
    }
    return {
        villagers: await sheet(villagerOrder.length, 1, spriteWidth * 2, spriteHeight * 2, async (ctx, column) => {
            const role = villagerOrder[column]!;
            const { appearance, heading: direction, fit } = villagers[role];
            const style = villagerStyle(role);
            if (signatureFor(appearance, style) !== fit) throw new Error(`Wrong fitted costume for ${role}`);
            await bakeAvatarSprite(ctx, { key: role, look: spriteLook(appearance, style), appearance, style, direction, pose: "rest" },
                async name => {
                    const image = await loadAvatarTexture(name);
                    if (!image) throw new Error(`Missing detail for ${name}`);
                    return readAvatarTexturePixels(image);
                });
        }),
        "fitted-portraits": await sheet(characters.length, 2, ...fittedPortraitCell, async (ctx, id, row) => {
            const key = signatureFor(id, signatureWardrobe(id));
            const study = key && castStudy(key);
            if (!study) throw new Error(`Missing fitted portrait for ${characters[id]!.name}`);
            await renderFittedPortrait(ctx, study.key, row === 1);
        }),
        "hair-cards": await sheet(wardrobe.hairStyle.length, characters.length, 136, 136, (ctx, hairStyle, id) => {
            // Show the tie, bun or ribbon instead of hiding it behind the portrait.
            const long = characters[id]!.group === "Female";
            const rear = [5, 8, 10, 12].includes(hairStyle) || long && [6, 11, 13].includes(hairStyle);
            const yaw = rear ? 2.45 : hairStyle === 7 || hairStyle === 3 ? 1.16 : hairStyle === 4 ? -.47 : .55;
            return renderCard(ctx, id, hairStyle ? { ...signatureWardrobe(id), hairStyle, independentHair: 1 } : signatureWardrobe(id),
                { yaw, tilt: .02, center: long && hairStyle === 11 ? 2.86 : 2.81, zoom: long && hairStyle ? 1.57 : 1.88 });
        }),
        // Each character wears the garment on their own body; rows follow `characters`.
        "clothing-cards": await sheet(wearerCells.length, characters.length, 136, 136, (ctx, column, id) => {
            const { field, index } = wearerCells[column]!;
            const style = signatureWardrobe(id);
            chooseWardrobeItem(style, field, index);
            if (field === "footwear") return renderCard(ctx, id, style, { yaw: .81, tilt: .03, center: .30, zoom: 2.85 });
            const center = field === "bottom" ? 1.36 : field === "outerwear" ? 2.1 : 1.83;
            return renderCard(ctx, id, style, { yaw: .36, tilt: .02, center, zoom: field === "bottom" ? 1.23 : .95 });
        }),
    };
}
