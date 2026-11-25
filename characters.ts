export const characters = [
    { name: "Rowan", role: "Orchard keeper", coat: "#ad684c", skin: "#d6a77c", hair: "#392d28", accent: "#e9c47e", headwear: "hat", outfit: 1, hairStyle: 4, build: 1.0, fieldBag: false },
    { name: "Jun", role: "Trail scout", coat: "#3b718e", skin: "#be825e", hair: "#221e2b", accent: "#b4d9df", headwear: "band", outfit: 4, hairStyle: 1, build: .92, fieldBag: false },
    { name: "Mira", role: "Creek guide", coat: "#617b53", skin: "#986145", hair: "#372924", accent: "#d8c15c", headwear: "braids", outfit: 2, hairStyle: 2, build: 1.02, fieldBag: false },
    { name: "Kit", role: "Mapmaker", coat: "#805873", skin: "#ecc3a3", hair: "#9a512e", accent: "#e1abc3", headwear: "cap", outfit: 3, hairStyle: 3, build: .86, fieldBag: true },
    { name: "Ren", role: "Orchard apprentice", coat: "#437373", skin: "#d3a37c", hair: "#302c31", accent: "#d1bc83", headwear: "none", outfit: 4, hairStyle: 11, build: .92, fieldBag: false },
    { name: "Mei", role: "Seed archivist", coat: "#78536c", skin: "#deae8b", hair: "#302a30", accent: "#ca827c", headwear: "none", outfit: 3, hairStyle: 8, build: .86, fieldBag: false },
] as const;

export const wardrobe = {
    coat: [
        { name: "Preset", color: "" }, { name: "Rust", color: "#af5e47" },
        { name: "Lake", color: "#388087" }, { name: "Moss", color: "#667d46" },
        { name: "Plum", color: "#8d557a" }, { name: "Ochre", color: "#ba8847" },
        { name: "Slate", color: "#4e5b68" }, { name: "Camel", color: "#a57553" },
        { name: "Olive tweed", color: "#57563d" }, { name: "Oxblood", color: "#713938" },
    ],
    hair: [
        { name: "Preset", color: "" }, { name: "Ink", color: "#24242d" },
        { name: "Copper", color: "#a65a3b" }, { name: "Honey", color: "#cda66b" },
        { name: "Silver", color: "#b7aea2" }, { name: "Berry", color: "#74506c" },
    ],
    skin: [
        { name: "Preset", color: "" }, { name: "Ivory", color: "#f0cda9" },
        { name: "Amber", color: "#c78d69" }, { name: "Umber", color: "#956148" },
        { name: "Deep", color: "#683e32" }, { name: "Rose", color: "#d8a28a" },
    ],
    headwear: ["Preset", "Field hat", "Bandana", "Braids tie", "Cap", "None", "Knit beanie", "Tweed flat cap"],
    hairStyle: ["Signature", "Curls", "Long braid", "Twin buns", "Side part", "Shaved", "Short sweep",
        "Long waves", "Long sleek", "High ponytail", "Shoulder-length layers", "Textured side sweep", "Slick back", "Long half-up ribbon"],
    face: ["Oval", "Round", "Angular"],
    eyes: [
        { name: "Hazel", color: "#71523a" }, { name: "Brown", color: "#4d3328" },
        { name: "Blue", color: "#476f88" }, { name: "Green", color: "#59774d" },
        { name: "Gray", color: "#666672" },
    ],
    marks: ["None", "Freckles", "Cheek paint"],
    top: ["Signature outfit", "Work overalls", "Wool poncho", "Field vest", "Trail jacket", "Belted autumn coat", "Estate tweed jacket", "Velvet dinner jacket", "Personal outfit"],
    trousers: ["Signature", "Sand", "Forest", "Indigo", "Charcoal"],
    footwear: ["Signature", "Ankle boots", "Canvas shoes", "Leather brogues"],
    accessory: ["Signature", "Map satchel", "Round glasses", "Neckerchief", "Lantern pin", "No extra accessory"],
} as const;

export type WardrobeField = keyof typeof wardrobe;
export type Wardrobe = Record<WardrobeField, number>;

/** Also defines the order of the wardrobe values in the multiplayer intent. */
export const wardrobeFields = Object.keys(wardrobe) as WardrobeField[];
export const defaultWardrobe = Object.fromEntries(
    wardrobeFields.map((field) => [field, 0]),
) as Wardrobe;

export function isCharacter(value: number | undefined): value is number {
    return value !== undefined && Number.isInteger(value) && value >= 0 && value < characters.length;
}

export function isWardrobe(values: number[]) {
    return values.length === wardrobeFields.length && wardrobeFields.every((field, index) => {
        const value = values[index]!;
        return Number.isInteger(value) && value >= 0 && value < wardrobe[field].length;
    });
}

export function readWardrobe(partial: Partial<Wardrobe>): Wardrobe {
    return Object.fromEntries(wardrobeFields.map((field) =>
        [field, partial[field] ?? defaultWardrobe[field]],
    )) as Wardrobe;
}

export const styleCollections = [
    { id: "autumn", name: "Autumn edit", clothes: { top: 5, coat: 7, trousers: 3, footwear: 1, headwear: 5, accessory: 3 },
        hair: { hairStyle: 7 } },
    { id: "estate", name: "Estate tailoring", clothes: { top: 6, coat: 8, trousers: 4, footwear: 3, headwear: 7, accessory: 4 },
        hair: { hairStyle: 11 } },
    { id: "velvet", name: "Velvet evening", clothes: { top: 7, coat: 9, trousers: 4, footwear: 3, headwear: 5, accessory: 2 },
        hair: { hairStyle: 12 } },
    { id: "personal", name: "Personal outfit", clothes: { top: 8, coat: 0, trousers: 0, footwear: 1, headwear: 5, accessory: 5 },
        hair: { hairStyle: 11 } },
] as const;

export const shopFields = {
    salon: ["hairStyle", "hair"] as const,
    tailor: ["top", "coat", "trousers", "footwear", "headwear", "accessory"] as const,
} satisfies Record<string, readonly WardrobeField[]>;

export type StyleShop = keyof typeof shopFields;

type StyleCollection = (typeof styleCollections)[number];
const autumnHairstyles = [11, 1, 7, 7, 11, 8] as const;
const personalLooks = [
    { name: "Cider Market", hairStyle: 11, footwear: 1 },
    { name: "Ridge Runner", hairStyle: 1, footwear: 1 },
    { name: "River Festival", hairStyle: 9, footwear: 1 },
    { name: "Archive Evening", hairStyle: 10, footwear: 3 },
    { name: "Orchard Social", hairStyle: 6, footwear: 2 },
    { name: "Seed Faire", hairStyle: 13, footwear: 1 },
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
