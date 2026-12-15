import { boutiquePrices, characters, collectionWardrobe, styleCollections, wardrobe, type WardrobeField } from "../../domain/characters";
import { offeredCast, castEnabled, fittedLook, type StudyName } from "../render/avatar/avatar-cast";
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

/** One full-length picture per cast entry, in bake:portraits order. */
export function studioArt(key: StudyName | number) {
    const column = typeof key === "number" ? offeredCast.length + key : offeredCast.findIndex(study => study.key === key);
    const image = cell(column, offeredCast.length + extraCards.length);
    image.classList.add("fitted");
    return image;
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
