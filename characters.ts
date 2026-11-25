export const characters = [
    { name: "Rowan", role: "Orchard keeper", coat: "#ad684c", skin: "#d6a77c", hair: "#392d28", accent: "#e9c47e", headwear: "hat" },
    { name: "Jun", role: "Trail scout", coat: "#3b718e", skin: "#be825e", hair: "#221e2b", accent: "#b4d9df", headwear: "band" },
    { name: "Mira", role: "Creek guide", coat: "#617b53", skin: "#986145", hair: "#372924", accent: "#d8c15c", headwear: "braids" },
    { name: "Kit", role: "Mapmaker", coat: "#805873", skin: "#ecc3a3", hair: "#9a512e", accent: "#e1abc3", headwear: "cap" },
] as const;

export const wardrobe = {
    coat: [
        { name: "Preset", color: "" }, { name: "Rust", color: "#af5e47" },
        { name: "Lake", color: "#388087" }, { name: "Moss", color: "#667d46" },
        { name: "Plum", color: "#8d557a" }, { name: "Ochre", color: "#ba8847" },
        { name: "Slate", color: "#4e5b68" },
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
    headwear: ["Preset", "Field hat", "Bandana", "Braids tie", "Cap", "None", "Knit beanie"],
    hairStyle: ["Short sweep", "Curls", "Long braid", "Twin buns", "Side part", "Shaved"],
    face: ["Oval", "Round", "Angular"],
    eyes: [
        { name: "Hazel", color: "#71523a" }, { name: "Brown", color: "#4d3328" },
        { name: "Blue", color: "#476f88" }, { name: "Green", color: "#59774d" },
        { name: "Gray", color: "#666672" },
    ],
    marks: ["None", "Freckles", "Cheek paint"],
    top: ["Trail jacket", "Work overalls", "Wool poncho", "Field vest"],
    trousers: ["Charcoal", "Sand", "Forest", "Indigo"],
    footwear: ["Trail boots", "Ankle boots", "Canvas shoes"],
    accessory: ["None", "Map satchel", "Round glasses", "Neckerchief", "Lantern pin"],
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

export function paintCharacter(
    ctx: CanvasRenderingContext2D,
    appearance: number,
    x: number,
    y: number,
    scale = 1,
    style: Wardrobe = defaultWardrobe,
) {
    const look = characters[appearance] ?? characters[0];
    const coat = wardrobe.coat[style.coat]?.color || look.coat;
    const hair = wardrobe.hair[style.hair]?.color || look.hair;
    const skin = wardrobe.skin[style.skin]?.color || look.skin;
    const iris = wardrobe.eyes[style.eyes]?.color ?? "#71523a";
    const trousers = ["#40484a", "#ad9575", "#4e6452", "#4f567b"][style.trousers] ?? "#40484a";
    const headwear = [look.headwear, "hat", "band", "braids", "cap", "none", "beanie"][style.headwear];
    const oval = (ox: number, oy: number, rx: number, ry: number, fill: string) => {
        ctx.beginPath();
        ctx.ellipse(x + ox * scale, y + oy * scale, rx * scale, ry * scale, 0, 0, 2 * Math.PI);
        ctx.fillStyle = fill;
        ctx.fill();
    };
    const shape = (points: [number, number][], fill: string) => {
        ctx.beginPath();
        const [ox, oy] = points[0]!;
        ctx.moveTo(x + ox * scale, y + oy * scale);
        for (const [px, py] of points.slice(1)) ctx.lineTo(x + px * scale, y + py * scale);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    };

    oval(0, 1, 13, 4, "#253a3360");
    oval(-4, -4, 3.6, 5.5, trousers);
    oval(4, -4, 3.6, 5.5, trousers);
    for (const foot of [-4, 4]) {
        const boots = ["#3c2924", "#6e4937", "#e0ceb4"][style.footwear] ?? "#3c2924";
        oval(foot, 0, 4.1, 2.8, boots);
    }
    if (style.top === 2) {
        shape([[-6, -21], [6, -21], [13, -7], [2, -5], [-12, -7]], coat);
        shape([[-11, -9], [2, -7], [12, -9], [13, -7], [2, -5], [-12, -7]], look.accent);
    } else {
        oval(0, -13, 8, 9, coat);
        oval(-8, -13, 3.3, 6, style.top === 3 ? "#ddd0ae" : coat);
        oval(8, -13, 3.3, 6, style.top === 3 ? "#ddd0ae" : coat);
        oval(-9, -10, 2.5, 2.8, skin);
        oval(9, -10, 2.5, 2.8, skin);
        if (style.top === 1) {
            shape([[-6, -19], [-3, -19], [-3, -13], [3, -13], [3, -19], [6, -19], [6, -5], [-6, -5]], trousers);
            oval(-4, -12, 1, 1, look.accent);
            oval(4, -12, 1, 1, look.accent);
        } else {
            shape([[-3, -20], [0, -14], [3, -20], [1, -11], [-1, -11]], look.accent);
        }
    }

    if (style.hairStyle !== 5) oval(-.7, -27, 9.4, 9, hair);
    if (style.hairStyle === 2) oval(-7, -19, 3, 8.8, hair);
    if (style.hairStyle === 3) {
        oval(-7, -34, 4.7, 4.4, hair);
        oval(7, -34, 4.7, 4.4, hair);
    }
    if (style.face === 2) {
        shape([[-6, -32], [8, -32], [8, -24], [5, -19], [-2, -19], [-6, -23]], skin);
    } else {
        oval(1, -25, style.face === 1 ? 8 : 7, style.face === 1 ? 7 : 8, skin);
    }
    if (style.hairStyle === 1) {
        for (const [ox, oy] of [[-6, -31], [-2, -34], [2, -34], [6, -31]]) {
            oval(ox, oy, 3.5, 3.7, hair);
        }
    } else if (style.hairStyle === 4) {
        shape([[-8, -34], [6, -35], [6, -31], [1, -29], [-4, -25], [-8, -26]], hair);
    } else if (style.hairStyle !== 5) {
        shape([[-8, -33], [5, -34], [7, -32], [1, -29], [-6, -31]], hair);
    }
    oval(0, -26, 1.25, 1.45, iris);
    oval(5.2, -26, 1.25, 1.45, iris);
    if (style.marks === 1) {
        for (const ox of [-2, .5, 2.6, 5.6]) oval(ox, -22.7, .6, .48, "#935a49");
    } else if (style.marks === 2) {
        shape([[-3, -24], [0, -23], [-1, -22]], look.accent);
        shape([[5, -23], [8, -24], [7, -22]], look.accent);
    }
    switch (headwear) {
        case "hat":
            oval(0, -32, 12, 3, look.accent);
            oval(-1, -35, 7, 5, look.accent);
            break;
        case "band":
            oval(1, -31, 8, 2, look.accent);
            oval(-7, -29, 3, 1.8, look.accent);
            break;
        case "braids":
            oval(-7, -22, 3, 7, hair);
            oval(-7, -17, 2.3, 2, look.accent);
            break;
        case "cap":
            oval(0, -33, 8, 4.5, look.accent);
            oval(6, -31, 7, 1.8, look.accent);
            break;
        case "beanie":
            oval(0, -34, 9, 6, coat);
            oval(0, -31, 9, 2, look.accent);
            oval(0, -40, 3, 3, look.accent);
            break;
    }
    switch (style.accessory) {
        case 1:
            shape([[-7, -21], [-5, -21], [7, -9], [5, -8]], "#6a5041");
            oval(8, -8, 4, 4, "#aa7b4f");
            break;
        case 2:
            for (const ox of [0, 5.2]) {
                oval(ox, -26, 2.5, 2.5, "#334442");
                oval(ox, -26, 1.75, 1.73, "#c9ddd2");
                oval(ox, -26, .8, .9, iris);
            }
            break;
        case 3:
            shape([[-5, -21], [6, -21], [4, -18], [0, -15], [-3, -18]], look.accent);
            break;
        case 4:
            oval(-4, -16, 2.4, 2.7, "#5b4938");
            oval(-4, -16, 1.5, 2, "#ffe999");
            break;
    }
}
