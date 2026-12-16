import { boutiquePrices, characters, collectionWardrobe, styleCollections, wardrobe, type WardrobeField } from "../../domain/characters";
import { offeredCast, sharedCast, castEnabled, fittedLook, type StudyName } from "../render/avatar/avatar-cast";
import { el } from "../ui/dom";

// The men’s secondary cards can still use illustrated models in a fitted build.
export const extraCards = characters.flatMap(({ name }, appearance) =>
    [styleCollections[0], styleCollections[3]].flatMap(preset => {
        const style = collectionWardrobe(preset, appearance);
        return fittedLook(name, style) ? [] : [{ appearance, style, preset }];
    }));

/** Each accessory field gets a contiguous run in the detail sheet. */
const detailFields = ["footwear", "headwear", "eyewear", "earrings", "neckwear", "bag", "accessory"] as const;
type DetailField = typeof detailFields[number];
export function hasDetailArt(field: WardrobeField): field is DetailField {
    return detailFields.some(item => field === item);
}

export const detailCells = [
    ...detailFields.flatMap(field => wardrobe[field].map((_, index) => ({ field, index }))),
    ...(["top", "trousers"] as const).flatMap(field =>
        Object.keys(boutiquePrices[field]!).map(index => ({ field, index: Number(index) }))),
];
// Pack onto several rows so even mobile browsers can decode the sheet.
export const detailColumns = 16;
export const detailRows = Math.ceil(detailCells.length / detailColumns);

/** Each cell is decorative. Its button supplies the outfit name and pressed state. */
function cell(column: number, columns: number, row = 0, rows = 1) {
    const image = el("span", { className: "cut-art" });
    image.style.backgroundSize = `${100 * columns}% ${100 * rows}%`;
    image.style.backgroundPosition = `${100 * column / (columns - 1)}% ${rows > 1 ? 100 * row / (rows - 1) : 0}%`;
    return image;
}

export function itemArt(field: WardrobeField, index: number, appearance = 0) {
    const hair = field === "hairStyle";
    const slot = detailCells.findIndex(row => row.field === field && row.index === index);
    if (!hair && slot < 0) throw new Error(`Missing item picture for ${field}:${index}`);
    const image = hair ? cell(index, wardrobe.hairStyle.length, appearance, characters.length)
        : cell(slot % detailColumns, detailColumns, Math.floor(slot / detailColumns), detailRows);
    image.classList.add(hair ? "hair-card" : "item-card");
    return image;
}

// Keep the initial download to the visible wardrobe. Smaller collections share one sheet.
const large = new Set<string>(sharedCast.map(row => row.character));
export const studioSheets = ["", ...large].map(name => {
    const studies = offeredCast.filter(row => name ? row.character === name : !large.has(row.character));
    const cards = name ? studies : [...studies, ...extraCards];
    const rows = Math.ceil(cards.length / 16);
    return { name, file: "studio-cards" + (name ? "-" + name.toLowerCase() : ""), cards,
        columns: Math.ceil(cards.length / rows), rows };
});

/** All cards and hanger clones inherit the same decoded sheet. Load only the active wardrobe. */
export async function loadStudioSheet(root: HTMLElement, character: string) {
    const owner = large.has(character) ? character : "";
    const { file } = studioSheets.find(sheet => sheet.name === owner)!;
    const property = "--" + file;
    if (root.style.getPropertyValue(property)) return;

    const url = new URL(`../../../art/characters/ui/${file}.webp`, import.meta.url);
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
export function studioArt(key: StudyName | number) {
    for (const { file, cards, columns, rows } of studioSheets) {
        const slot = cards.findIndex(row => "key" in row ? row.key === key : typeof key === "number" && row === extraCards[key]);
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
