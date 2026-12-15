import { characters, collectionWardrobe, styleCollections, wardrobe } from "../../domain/characters";
import { cast, castEnabled, fittedLook, type StudyName } from "../render/avatar/avatar-cast";
import { el } from "../ui/dom";

// The men’s secondary cards can still use illustrated models in a fitted build.
export const extraCards = characters.flatMap(({ name }, appearance) =>
    [styleCollections[0], styleCollections[3]].flatMap(preset => {
        const style = collectionWardrobe(preset, appearance);
        return fittedLook(name, style) ? [] : [{ appearance, style, preset }];
    }));

/** Each accessory field gets a contiguous run in the detail sheet. */
export const detailFields = ["footwear", "headwear", "eyewear", "earrings", "neckwear", "bag", "accessory"] as const;
export type DetailField = typeof detailFields[number];
export const detailCells = detailFields.flatMap(field => wardrobe[field].map((_, index) => ({ field, index })));

/** Each cell is decorative. Its button supplies the outfit name and pressed state. */
function cell(column: number, columns: number, row = 0, rows = 1) {
    const image = el("span", { className: "cut-art" });
    image.style.backgroundSize = `${100 * columns}% ${100 * rows}%`;
    image.style.backgroundPosition = `${100 * column / (columns - 1)}% ${rows > 1 ? 100 * row / (rows - 1) : 0}%`;
    return image;
}

export function itemArt(field: DetailField | "hairStyle", index: number, appearance = 0) {
    const hair = field === "hairStyle";
    const image = hair ? cell(index, wardrobe.hairStyle.length, appearance, characters.length)
        : cell(detailCells.findIndex(row => row.field === field && row.index === index), detailCells.length);
    image.classList.add(hair ? "hair-card" : "item-card");
    return image;
}

/** One full-length picture per cast entry, in bake:portraits order. */
export function studioArt(key: StudyName | number) {
    const column = typeof key === "number" ? cast.length + key : cast.findIndex(study => study.key === key);
    const image = cell(column, cast.length + extraCards.length);
    image.classList.add("fitted");
    return image;
}

/** Show the same cut the preset selects, including in an illustrated-only build. */
export function collectionArt(appearance: number, column: number) {
    const character = characters[appearance]!.name;
    const fitted = castEnabled(character) && fittedLook(character, collectionWardrobe(styleCollections[column]!, appearance));
    return fitted ? studioArt(fitted) : cell(column, styleCollections.length, appearance, characters.length);
}
