import { boutiquePrices, characters, collectionWardrobe, styleCollections, wardrobe, type WardrobeField } from "../../domain/characters";
import { offeredCast, castEnabled, fittedLook, type StudyName } from "../render/avatar/avatar-cast";
import { el } from "../ui/dom";

/** Each accessory field gets a contiguous run in the detail sheet, one sheet per wearer. */
const detailFields = ["headwear", "eyewear", "earrings", "neckwear", "bag", "accessory"] as const;
/** Garments and shoes get a row per character, so each wearer sees them on their own body. */
const wearerFields = ["footwear", "bottom", "outerwear", "onePiece"] as const;
type PictureField = typeof detailFields[number] | typeof wearerFields[number];
export function hasDetailArt(field: WardrobeField): field is PictureField {
    return [...detailFields, ...wearerFields].some(item => field === item);
}

export const detailCells = [
    ...detailFields.flatMap(field => wardrobe[field].map((_, index) => ({ field, index }))),
    ...(["top", "trousers"] as const).flatMap(field =>
        Object.keys(boutiquePrices[field]!).map(index => ({ field, index: Number(index) }))),
];
// Pack onto several rows so even mobile browsers can decode the sheet.
export const detailColumns = 16;
export const detailRows = Math.ceil(detailCells.length / detailColumns);
/** Columns of the clothing sheet; its rows follow `characters`. */
export const wearerCells = wearerFields.flatMap(field => wardrobe[field].map((_, index) => ({ field, index })));

/** Each cell is decorative. Its button supplies the outfit name and pressed state. */
function cell(column: number, columns: number, row = 0, rows = 1) {
    const image = el("span", { className: "cut-art" });
    image.style.backgroundSize = `${100 * columns}% ${100 * rows}%`;
    image.style.backgroundPosition = `${100 * column / (columns - 1)}% ${rows > 1 ? 100 * row / (rows - 1) : 0}%`;
    return image;
}

function sheetUrl(file: string) {
    return new URL(`../../../art/characters/ui/${file}.webp`, import.meta.url);
}

export function itemArt(field: WardrobeField, index: number, appearance: number) {
    if (field === "hairStyle") {
        const image = cell(index, wardrobe.hairStyle.length, appearance, characters.length);
        image.classList.add("hair-card");
        return image;
    }
    const worn = wearerCells.findIndex(row => row.field === field && row.index === index);
    if (worn >= 0) {
        const image = cell(worn, wearerCells.length, appearance, characters.length);
        image.classList.add("clothing-card");
        return image;
    }
    const slot = detailCells.findIndex(row => row.field === field && row.index === index);
    if (slot < 0) throw new Error(`Missing item picture for ${field}:${index}`);
    const image = cell(slot % detailColumns, detailColumns, Math.floor(slot / detailColumns), detailRows);
    image.classList.add("item-card");
    // A hidden shelf needs no download. CSS fetches the active sheet when its panel appears.
    image.style.backgroundImage = `url("${studioSheets[appearance]!.itemUrl}")`;
    return image;
}

// One lazy sheet per wearer. The baker and the card crop share this order.
export const studioSheets = characters.map(({ name }) => {
    const cards = offeredCast.filter(row => row.character === name);
    const rows = Math.ceil(cards.length / 16);
    const itemFile = "item-cards-" + name.toLowerCase();
    return { name, file: "studio-cards-" + name.toLowerCase(), itemFile, itemUrl: sheetUrl(itemFile).href, cards,
        columns: Math.ceil(cards.length / rows), rows };
});

/** All cards and hanger clones inherit the same decoded sheet. Load only the active wardrobe. */
export async function loadStudioSheet(root: HTMLElement, character: string) {
    const { file } = studioSheets.find(sheet => sheet.name === character)!;
    const property = "--" + file;
    if (root.style.getPropertyValue(property)) return;

    const url = sheetUrl(file);
    const image = new Image();
    image.src = url.href;
    try {
        await image.decode();
    } catch {
        // CSS backgrounds have no error event. Retry once outside the failed cache entry.
        url.searchParams.set("retry", "1");
        image.src = url.href;
        await image.decode();
    }
    root.style.setProperty(property, `url("${image.src}")`);
}

/** The same sheet layout drives the CSS crop and the offline bake. */
export function studioArt(key: StudyName) {
    for (const { file, cards, columns, rows } of studioSheets) {
        const slot = cards.findIndex(row => row.key === key);
        if (slot < 0) continue;
        const image = cell(slot % columns, columns, Math.floor(slot / columns), rows);
        image.classList.add("fitted");
        image.style.backgroundImage = `var(--${file}, none)`;
        return image;
    }
    throw new Error(`Missing fitted card: ${key}`);
}

/** The last column holds the unmodified illustration for the Signature hanger. */
export const illustratedColumns = styleCollections.length + 1;

/** Show the same cut the preset selects, including in an illustrated-only build. */
export function collectionArt(appearance: number, column: number) {
    const character = characters[appearance]!.name;
    const collection = styleCollections[column];
    const fitted = collection && castEnabled(character) && fittedLook(character, collectionWardrobe(collection, appearance));
    return fitted ? studioArt(fitted) : cell(column, illustratedColumns, appearance, characters.length);
}
