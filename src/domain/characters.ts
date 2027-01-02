import { dyes as fabricDyes, fitFields, tailoring } from "./tailoring";

export const characters = [
    { name: "Rowan", group: "Male", role: "Orchard keeper", coat: "#ad684c", skin: "#d6a77c", hair: "#392d28", accent: "#e9c47e", headwear: "hat", outfit: 1, hairStyle: 4, build: 1.0, fieldBag: false },
    { name: "Jun", group: "Male", role: "Trail scout", coat: "#3b718e", skin: "#be825e", hair: "#221e2b", accent: "#b4d9df", headwear: "band", outfit: 4, hairStyle: 1, build: .92, fieldBag: false },
    { name: "Mira", group: "Female", role: "Creek guide", coat: "#617b53", skin: "#986145", hair: "#372924", accent: "#d8c15c", headwear: "braids", outfit: 2, hairStyle: 2, build: 1.02, fieldBag: false },
    { name: "Kit", group: "Female", role: "Mapmaker", coat: "#805873", skin: "#ecc3a3", hair: "#9a512e", accent: "#e1abc3", headwear: "cap", outfit: 3, hairStyle: 3, build: .86, fieldBag: true },
    { name: "Ren", group: "Male", role: "Orchard apprentice", coat: "#437373", skin: "#d3a37c", hair: "#302c31", accent: "#d1bc83", headwear: "none", outfit: 4, hairStyle: 11, build: .92, fieldBag: false },
    { name: "Mei", group: "Female", role: "Seed archivist", coat: "#78536c", skin: "#deae8b", hair: "#302a30", accent: "#ca827c", headwear: "none", outfit: 3, hairStyle: 8, build: .86, fieldBag: false },
    { name: "Linnea", group: "Female", role: "Coastal photographer", coat: "#233956", skin: "#f1c3a1", hair: "#daba8d", accent: "#deaa57", headwear: "none", outfit: 2, hairStyle: 8, build: .88, fieldBag: false },
] as const;

/** Append-only after the original footwear slots. The keys identify the interchangeable shoe meshes. */
export const shoeChoices = [
    { key: "sneakers", label: "White sneakers" },
    { key: "pumps", label: "Pumps" },
    { key: "lace", label: "Lace-up boots" },
] as const;

/**
 * Bottoms that come from an outfit. `outfit` is its cast row, and each character wears their own fit of it. Only skirt
 * cloth takes the bottom dye. Append only.
 */
export const outfitBottoms = [
    { label: "Petal wrap", outfit: "mira-wayfarer", skirt: true },
    { label: "Knife pleats", outfit: "mira-promenade", skirt: true },
    { label: "Ferry skirt", outfit: "mira-ferry", skirt: true },
    { label: "Fan skirt", outfit: "mei-gallery", skirt: true },
    { label: "Fluted skirt", outfit: "mei-faire", skirt: true },
    { label: "Tweed skirt", outfit: "mei-camellia", skirt: true },
    { label: "Poppy skirt", outfit: "kit-poppy", skirt: true },
    { label: "Cargo trousers", outfit: "jun-scout", skirt: false },
    { label: "Patched trousers", outfit: "rowan-keeper", skirt: false },
    { label: "Orchard trousers", outfit: "ren-orchard", skirt: false },
    { label: "Harbour trousers", outfit: "kit-harbour", skirt: false },
    { label: "Charcoal twill", outfit: "jun-rambler", skirt: false },
] as const;

export const wardrobe = {
    coat: [
        { name: "Preset", color: "" }, { name: "Burgundy velvet", color: "#78242c" },
        { name: "Midnight navy", color: "#283750" }, { name: "Cream cashmere", color: "#dfd4be" },
        { name: "Camel", color: "#a57553" }, { name: "Olive tweed", color: "#57563d" },
        { name: "Oxblood", color: "#713938" }, { name: "Dusty rose", color: "#b6707c" },
        { name: "Espresso", color: "#49352c" }, { name: "Slate", color: "#4e5b68" },
        { name: "Forest", color: "#436049" }, { name: "Sage", color: "#6d8774" },
        { name: "Terracotta", color: "#b55d42" }, { name: "Plum", color: "#6b455e" },
        { name: "Ochre", color: "#c79546" },
    ],
    hair: [
        { name: "Preset", color: "" }, { name: "Espresso", color: "#2f1f1b" },
        { name: "Midnight", color: "#191b24" }, { name: "Chestnut", color: "#683f2c" },
        { name: "Honey", color: "#cda66b" }, { name: "Champagne", color: "#dfbe87" },
        { name: "Copper", color: "#a65a3b" }, { name: "Rose copper", color: "#b85c51" },
        { name: "Silver", color: "#b7aea2" }, { name: "Auburn", color: "#8a3e28" },
        { name: "Ash blonde", color: "#cfc1a7" }, { name: "Raven", color: "#1d222e" },
    ],
    skin: [
        { name: "Preset", color: "" }, { name: "Porcelain", color: "#f5d9c3" },
        { name: "Ivory", color: "#f0cda9" }, { name: "Rose", color: "#d8a28a" },
        { name: "Golden honey", color: "#d9a374" }, { name: "Warm olive", color: "#c59670" },
        { name: "Amber", color: "#c78d69" }, { name: "Umber", color: "#956148" },
        { name: "Espresso", color: "#58362c" }, { name: "Alabaster", color: "#f8e4d4" },
        { name: "Peach", color: "#edc0a4" }, { name: "Warm beige", color: "#ddb28c" },
        { name: "Caramel", color: "#b87d56" }, { name: "Chestnut", color: "#80503a" },
        { name: "Deep mahogany", color: "#462b23" },
    ],
    headwear: ["Preset", "None", "Boater & shades", "Wool beret", "Tweed flat cap", "Wide-brim sun hat", "Sequined straw hat"],
    hairStyle: [
        "Signature", "Curtain bangs & waves", "Bouncy waves", "Chic French bob",
        "Textured side sweep", "High ponytail", "Slick back", "Long sleek", "Long half-up ribbon",
        "Short curls", "Braided bun", "Close crop", "Twin braids", "Brushed quiff",
    ],
    face: ["Oval", "Round", "Angular"],
    eyes: [
        { name: "Hazel", color: "#71523a" }, { name: "Brown", color: "#4d3328" },
        { name: "Blue", color: "#476f88" }, { name: "Green", color: "#59774d" },
        { name: "Gray", color: "#666672" },
    ],
    marks: ["None", "Freckles", "Designer stubble", "Trimmed beard", "Beauty mark"],
    top: [
        "Signature outfit", "Belted autumn coat", "Estate tweed jacket", "Velvet dinner jacket",
        "Personal outfit", "Double-breasted blazer", "Promenade pleated set", "Cashmere turtleneck",
        "Gentleman tweed & vest", "Fair Isle vest & shirt", "Denim chore & tartan",
        "Floral asymmetric gown", "Ivory corset evening", "Polka-dot cocktail", "Field jacket & henley",
        "Linen field shirt", "Quilted orchard vest",
        "Fjord cashmere", "Boulevard coat", "Rose tweed",
        "Creekside", "Ferry Day", "Wayfarer", "Gallery Day", "Harbour Walk",
        "Coastal Express", "Sunday Social", "Cider Terrace",
        "Nordic Breeze", "Riviera", "Rose Garden", "Archipelago",
        "Afternoon Tea", "Pearl Cashmere", "Camellia Tweed", "Reading Terrace",
        "Sound Crossing", "Poppy Picnic",
        "Inlet Morning", "Cloud Cashmere", "Orchid Tweed",
        "Creek Guide", "Summer Promenade", "Sand Coat", "River Festival", "Field Survey",
        "Seed Archivist", "City Trench", "Seed Faire", "Café Stockholm", "Midsummer",
        "Coastal Morning", "Trail Scout", "Orchard Chore", "Orchard Keeper", "Ridge Runner",
        "Orchard Social", "Cider Market", "North Ridge",
    ],
    trousers: ["Signature", "Espresso", "Charcoal", "Cream wool", "Oxblood velvet", "Forest", "Indigo"],
    footwear: ["Signature", "Ankle boots", "Leather brogues", "Thigh-high boots", "Suede loafers", "Creek wellies", "Trail clogs",
        ...shoeChoices.map(choice => choice.label)],
    accessory: [
        "Signature", "No extra accessory", "Gold chain & rings", "Quilted crossbody",
        "Tortoise sunglasses", "Neckerchief", "Round glasses", "Lantern pin",
        "Gold drop earrings", "Pearl & gold choker", "Silver wristwatch",
    ],
    outerwear: ["None", "Creek rain cape", "Orchard shawl", "Ridge mantle"],
    outerDye: fabricDyes,
    bottom: ["Outfit bottom", "Pleated skirt", "Trail shorts", "Trousers", ...outfitBottoms.map(row => row.label)],
    onePiece: ["None", "Floral dress", "Cocktail dress", "Garden overalls"],
    shoeDye: fabricDyes,
    hatDye: fabricDyes,
    eyewear: ["None", "Round glasses", "Tortoiseshell shades"],
    earrings: ["None", "Gold drops", "Pearl studs"],
    neckwear: ["None", "Neckerchief", "Gold pendant", "Pearl choker"],
    bag: ["None", "Quilted crossbody", "Trail satchel"],
    brows: ["Signature", "Soft arch", "Straight", "Bold"],
} as const;

/** The outfit that this bottom comes from, or undefined for a bottom of its own. */
export const outfitBottom = (index: number) => outfitBottoms.find(row => row.label === wardrobe.bottom[index]);

/** The trousers of an outfit keep their own color. */
export const takesBottomDye = (index: number) => outfitBottom(index)?.skirt !== false;

export const shoeChoice = (index: number) => shoeChoices.find(choice => choice.label === wardrobe.footwear[index]);

export type WardrobeField = keyof typeof wardrobe;
export type Wardrobe = Record<keyof typeof lookOptions, number>;

const signatureAccessorySlot: Readonly<Partial<Record<number, WardrobeField>>> = {
    2: "neckwear", 3: "bag", 4: "eyewear", 5: "neckwear", 6: "eyewear", 8: "earrings", 9: "neckwear",
};

/** Apply an interactive choice, replacing only the pieces it conflicts with. Saved slots are not rewritten. */
export function chooseWardrobeItem(style: Wardrobe, field: keyof Wardrobe, index: number) {
    style[field] = index;
    if (field === "hairStyle") style.independentHair = Number(index !== 0);
    if (field === "footwear") style.independentShoes = Number(index !== 0);
    if (field === "top" || field === "onePiece" && index) style.fabricVariant = 0;
    if (field === "top" || field === "bottom") style.onePiece = 0;
    if (field === "bottom" && !takesBottomDye(index)) style.trousers = 0;
    if (!index) return;
    if (field === "onePiece") {
        style.top = 0;
        style.bottom = 0;
    } else if (field === "accessory") {
        const slot = signatureAccessorySlot[index];
        if (slot) style[slot] = 0;
    } else if (field === signatureAccessorySlot[style.accessory]) {
        style.accessory = 0;
    }
}

export const wardrobeFields = Object.keys(wardrobe) as WardrobeField[];
/** Saved palette IDs. Zero uses the fabric of the active cast row. Append only. */
export const fabricVariants = [
    "", "linnea-coastal", "mira-inlet", "kit-sound", "mei-tea", "linnea-islands", "mei-terrace",
    "mei-chic", "kit-chic", "jun-chic", "ren-chic", "rowan-chic",
] as const;
export const lookFields = [...wardrobeFields, ...fitFields, "independentHair" as const, "fabricVariant" as const,
    "facePreset" as const, "independentShoes" as const];
export const lookOptions = { ...wardrobe, ...tailoring, independentHair: ["Outfit", "Salon"], fabricVariant: fabricVariants,
    facePreset: ["Original", ...characters.map(row => row.name)], independentShoes: ["Outfit", "Selected"] };
export const defaultWardrobe = Object.fromEntries(
    lookFields.map((field) => [field, 0]),
) as Wardrobe;

export function isCharacter(value: number | undefined): value is number {
    return value !== undefined && Number.isInteger(value) && value >= 0 && value < characters.length;
}

export function isWardrobe(values: number[]) {
    return values.length === lookFields.length && lookFields.every((field, index) => {
        const value = values[index]!;
        return Number.isInteger(value) && value >= 0 && value < lookOptions[field].length;
    });
}

export function readWardrobe(partial: Partial<Wardrobe>): Wardrobe {
    return Object.fromEntries(lookFields.map((field) =>
        [field, partial[field] ?? defaultWardrobe[field]],
    )) as Wardrobe;
}

export const styleCollections = [
    { id: "autumn", name: "Autumn edit", clothes: { top: 1, coat: 4, trousers: 6, footwear: 1, headwear: 1, accessory: 5 },
        hair: { hairStyle: 7 } },
    { id: "estate", name: "Estate tailoring", clothes: { top: 2, coat: 5, trousers: 2, footwear: 2, headwear: 4, accessory: 7 },
        hair: { hairStyle: 4 } },
    { id: "velvet", name: "Velvet evening", clothes: { top: 3, coat: 6, trousers: 2, footwear: 2, headwear: 1, accessory: 6 },
        hair: { hairStyle: 6 } },
    { id: "personal", name: "Personal outfit", clothes: { top: 4, coat: 0, trousers: 0, footwear: 1, headwear: 1, accessory: 1 },
        hair: { hairStyle: 4 } },
    { id: "market-tailoring", name: "Market Tailoring", clothes: { top: 5, coat: 4, trousers: 3, footwear: 1, headwear: 1, accessory: 2 },
        hair: { hairStyle: 1 } },
    { id: "market-promenade", name: "Market Promenade", clothes: { top: 6, coat: 10, trousers: 2, footwear: 3, headwear: 1, accessory: 3 },
        hair: { hairStyle: 2 } },
    { id: "leger", name: "Wool & Cashmere", clothes: { top: 7, coat: 3, trousers: 3, footwear: 4, headwear: 3, accessory: 4 },
        hair: { hairStyle: 3 } },
    { id: "beret-and-denim", name: "Beret & Denim", clothes: { top: 10, coat: 2, trousers: 6, footwear: 1, headwear: 3, accessory: 8 },
        hair: { hairStyle: 1 } },
    { id: "garden-brim", name: "Garden Brim", clothes: { top: 11, coat: 1, trousers: 3, footwear: 1, headwear: 5, accessory: 8 },
        hair: { hairStyle: 1 } },
    { id: "ivory-evening", name: "Ivory Evening", clothes: { top: 12, coat: 3, trousers: 3, footwear: 1, headwear: 1, accessory: 9 },
        hair: { hairStyle: 1 } },
    { id: "polka-evening", name: "Polka Evening", clothes: { top: 13, coat: 8, trousers: 2, footwear: 3, headwear: 6, accessory: 2 },
        hair: { hairStyle: 1 } },
    { id: "ridge-tweed", name: "Ridge Tweed", clothes: { top: 8, coat: 5, trousers: 2, footwear: 2, headwear: 1, accessory: 10, marks: 2 },
        hair: { hairStyle: 4 } },
    { id: "fair-isle-vest", name: "Fair Isle Vest", clothes: { top: 9, coat: 5, trousers: 2, footwear: 2, headwear: 1, accessory: 10, marks: 2 },
        hair: { hairStyle: 4 } },
    { id: "country-man", name: "Countryman Casual", clothes: { top: 14, coat: 8, trousers: 6, footwear: 1, headwear: 1, accessory: 1, marks: 3 },
        hair: { hairStyle: 4 } },
    { id: "creek-walk", name: "Creek Walk", clothes: { top: 15, outerwear: 1, outerDye: 2,
        coat: 3, trousers: 6, footwear: 5, headwear: 1, accessory: 1 },
        hair: { hairStyle: 10 } },
    { id: "orchard-work", name: "Orchard Work", clothes: { top: 16, coat: 5, trousers: 1,
        footwear: 6, headwear: 4, accessory: 1, bag: 2 },
        hair: { hairStyle: 9 } },
    { id: "lantern-evening", name: "Lantern Evening", clothes: { top: 0, onePiece: 2, coat: 7, outerwear: 2, outerDye: 5,
        footwear: 4, shoeDye: 3, headwear: 1, accessory: 1, earrings: 2, neckwear: 3 },
        hair: { hairStyle: 12 } },
] as const;

/** Keep optional jewelry out of automatic collection changes. */
function optionalJewelry(field: WardrobeField, index: number) {
    return (field === "earrings" && index > 0) || (field === "neckwear" && index > 1) ||
        (field === "accessory" && [2, 7, 8, 9].includes(index));
}

export const boutiquePrices: Partial<Record<WardrobeField, Record<number, { price: number; tag: string }>>> = {
    top: {
        1: { price: 65, tag: "Tailored" },
        2: { price: 80, tag: "Estate" },
        3: { price: 95, tag: "Evening" },
        5: { price: 120, tag: "Town Tailoring" },
        6: { price: 85, tag: "Market Promenade" },
        7: { price: 90, tag: "Knitwear" },
        8: { price: 135, tag: "Town Tailoring" },
        9: { price: 95, tag: "Town Tailoring" },
        10: { price: 105, tag: "Town Tailoring" },
        11: { price: 145, tag: "Town Tailoring" },
        12: { price: 130, tag: "Town Tailoring" },
        13: { price: 125, tag: "Town Tailoring" },
        14: { price: 85, tag: "Country" },
    },
    trousers: {
        3: { price: 40, tag: "Knitwear" },
        4: { price: 45, tag: "Town Tailoring" },
    },
    footwear: {
        2: { price: 40, tag: "Estate" },
        3: { price: 55, tag: "Market Promenade" },
        4: { price: 50, tag: "Knitwear" },
    },
    headwear: {
        2: { price: 55, tag: "Country" },
        3: { price: 40, tag: "Knitwear" },
        4: { price: 35, tag: "Estate" },
        5: { price: 65, tag: "Town Tailoring" },
        6: { price: 60, tag: "Town Tailoring" },
    },
    hairStyle: {
        1: { price: 45, tag: "Town Tailoring" },
        2: { price: 45, tag: "Market Promenade" },
        3: { price: 40, tag: "Knitwear" },
        5: { price: 35, tag: "Updo" },
    },
    accessory: {
        2: { price: 60, tag: "Town Tailoring" },
        3: { price: 50, tag: "Market Promenade" },
        4: { price: 45, tag: "Knitwear" },
        8: { price: 48, tag: "Town Tailoring" },
        9: { price: 55, tag: "Town Tailoring" },
        10: { price: 65, tag: "Town Tailoring" },
    },
};

export const shopFields = {
    salon: ["hairStyle", "hair"] as const,
    tailor: ["top", "coat", "trousers", "footwear", "headwear", "accessory",
        "outerwear", "outerDye", "bottom", "onePiece", "shoeDye", "hatDye", "eyewear", "earrings", "neckwear", "bag"] as const,
} satisfies Record<string, readonly WardrobeField[]>;

export type StyleShop = keyof typeof shopFields;
export const HOME_WARDROBE = 2;

export function decodeWardrobe(value: unknown): Wardrobe | undefined {
    if (Array.isArray(value) && value.length === 12) {
        const expanded = [...value, ...lookFields.slice(12).map(() => 0)];
        return isWardrobe(expanded) ? readWardrobe(Object.fromEntries(lookFields.map((field, i) => [field, expanded[i]]))) : undefined;
    }
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (record.version !== 2 || !record.slots || typeof record.slots !== "object") return;
    const slots = record.slots as Partial<Wardrobe>;
    const values = lookFields.map((field) => slots[field] ?? 0);
    return isWardrobe(values) ? readWardrobe(slots) : undefined;
}

/** Option indices are item IDs within a slot. Append new options to preserve saved looks. */
export function encodeWardrobe(style: Wardrobe) {
    return { version: 2, slots: readWardrobe(style) };
}

export type StyleCollection = (typeof styleCollections)[number];
const autumnHairstyles = [4, 2, 7, 7, 4, 7, 7] as const;
const personalLooks = [
    { name: "Cider Market", hairStyle: 4, footwear: 1 },
    { name: "Ridge Runner", hairStyle: 4, footwear: 1 },
    { name: "River Festival", hairStyle: 5, footwear: 1 },
    { name: "Archive Evening", hairStyle: 2, footwear: 2 },
    { name: "Orchard Social", hairStyle: 6, footwear: 4 },
    { name: "Seed Faire", hairStyle: 8, footwear: 1 },
    { name: "Midsummer", hairStyle: 8, footwear: 0 },
] as const;

export function collectionName(collection: StyleCollection, appearance: number) {
    return collection.id === "personal" ? personalLooks[appearance]?.name ?? collection.name : collection.name;
}

export function collectionClothes(collection: StyleCollection, appearance: number) {
    return collection.id === "personal"
        ? { ...collection.clothes, footwear: personalLooks[appearance]?.footwear ?? collection.clothes.footwear }
        : collection.clothes;
}

export function collectionHair(collection: StyleCollection, appearance: number) {
    if (collection.id === "autumn") return { hairStyle: autumnHairstyles[appearance] ?? collection.hair.hairStyle };
    if (collection.id === "personal") return { hairStyle: personalLooks[appearance]?.hairStyle ?? collection.hair.hairStyle };
    return collection.hair;
}

/** Preserve the original preset for old profiles. Players add jewelry separately. */
export function offeredClothes(collection: StyleCollection, appearance: number) {
    const clothes: Partial<Wardrobe> = { ...collectionClothes(collection, appearance) };
    for (const field of ["earrings", "neckwear", "accessory"] as const) {
        if (optionalJewelry(field, clothes[field] ?? 0)) clothes[field] = field === "accessory" ? 1 : 0;
    }
    return clothes;
}

/** A complete new preset, including the character-specific versions of shared slots. */
export function collectionWardrobe(collection: StyleCollection, appearance: number): Wardrobe {
    return { ...defaultWardrobe, ...offeredClothes(collection, appearance), ...collectionHair(collection, appearance) };
}
