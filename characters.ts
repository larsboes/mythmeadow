export const characters = [
    { name: "Rowan", role: "Orchard keeper", coat: "#ad684c", skin: "#d6a77c", hair: "#392d28", accent: "#e9c47e", headwear: "hat" },
    { name: "Jun", role: "Trail scout", coat: "#3b718e", skin: "#be825e", hair: "#221e2b", accent: "#b4d9df", headwear: "band" },
    { name: "Mira", role: "Creek guide", coat: "#617b53", skin: "#986145", hair: "#372924", accent: "#d8c15c", headwear: "braids" },
    { name: "Kit", role: "Mapmaker", coat: "#805873", skin: "#ecc3a3", hair: "#9a512e", accent: "#e1abc3", headwear: "cap" },
] as const;

export function isCharacter(value: number | undefined): value is number {
    return value !== undefined && Number.isInteger(value) && value >= 0 && value < characters.length;
}

export const wardrobe = {
    coat: [
        { name: "Preset", color: "" }, { name: "Rust", color: "#af5e47" },
        { name: "Lake", color: "#388087" }, { name: "Moss", color: "#667d46" },
        { name: "Plum", color: "#8d557a" },
    ],
    hair: [
        { name: "Preset", color: "" }, { name: "Ink", color: "#24242d" },
        { name: "Copper", color: "#a65a3b" }, { name: "Honey", color: "#cda66b" },
        { name: "Silver", color: "#b7aea2" },
    ],
    skin: [
        { name: "Preset", color: "" }, { name: "Ivory", color: "#f0cda9" },
        { name: "Amber", color: "#c78d69" }, { name: "Umber", color: "#956148" },
        { name: "Deep", color: "#683e32" },
    ],
    headwear: ["Preset", "Field hat", "Bandana", "Braids", "Cap", "None"],
} as const;
export type Wardrobe = { coat: number; hair: number; skin: number; headwear: number };
export const defaultWardrobe = { coat: 0, hair: 0, skin: 0, headwear: 0 };

function option(value: number | undefined, length: number) {
    return value !== undefined && Number.isInteger(value) && value >= 0 && value < length;
}

export function isWardrobe(coat?: number, hair?: number, skin?: number, headwear?: number) {
    return option(coat, wardrobe.coat.length) && option(hair, wardrobe.hair.length) &&
        option(skin, wardrobe.skin.length) && option(headwear, wardrobe.headwear.length);
}

export function paintCharacter(ctx: CanvasRenderingContext2D, appearance: number, x: number, y: number, scale = 1,
    style: Wardrobe = defaultWardrobe,
) {
    const look = characters[appearance] ?? characters[0];
    const coat = wardrobe.coat[style.coat]?.color || look.coat;
    const hair = wardrobe.hair[style.hair]?.color || look.hair;
    const skin = wardrobe.skin[style.skin]?.color || look.skin;
    const headwear = [look.headwear, "hat", "band", "braids", "cap", "none"][style.headwear];
    const oval = (offsetX: number, offsetY: number, radiusX: number, radiusY: number, fill: string) => {
        ctx.beginPath();
        ctx.ellipse(x + offsetX * scale, y + offsetY * scale, radiusX * scale, radiusY * scale, 0, 0, 2 * Math.PI);
        ctx.fillStyle = fill;
        ctx.fill();
    };
    oval(0, 1, 12, 4, "#253a3360");
    oval(-4, 0, 4, 3, "#373332");
    oval(4, 0, 4, 3, "#373332");
    oval(0, -12, 10, 11, coat);
    oval(-6, -14, 3, 6, look.accent);
    oval(0, -26, 9, 9, hair);
    oval(1, -24, 7, 7, skin);
    oval(5, -24, 1.2, 1.2, "#332628");
    switch (headwear) {
        case "hat":
            oval(0, -31, 12, 3, look.accent);
            oval(-1, -34, 7, 5, look.accent);
            break;
        case "band":
            oval(1, -30, 8, 2.5, look.accent);
            oval(-7, -28, 3, 1.8, look.accent);
            break;
        case "braids":
            oval(-7, -22, 3, 7, hair);
            oval(-7, -17, 2.3, 2, look.accent);
            break;
        case "cap":
            oval(0, -32, 8, 4.5, look.accent);
            oval(6, -30, 7, 1.8, look.accent);
            break;
    }
}
