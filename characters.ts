export const characters = [
    { name: "Rowan", role: "Orchard keeper", coat: "#ad684c", skin: "#d6a77c", hair: "#392d28", accent: "#e9c47e", headwear: "hat" },
    { name: "Jun", role: "Trail scout", coat: "#3b718e", skin: "#be825e", hair: "#221e2b", accent: "#b4d9df", headwear: "band" },
    { name: "Mira", role: "Creek guide", coat: "#617b53", skin: "#986145", hair: "#372924", accent: "#d8c15c", headwear: "braids" },
    { name: "Kit", role: "Mapmaker", coat: "#805873", skin: "#ecc3a3", hair: "#9a512e", accent: "#e1abc3", headwear: "cap" },
] as const;

export function isCharacter(value: number | undefined): value is number {
    return value !== undefined && Number.isInteger(value) && value >= 0 && value < characters.length;
}

export function paintCharacter(ctx: CanvasRenderingContext2D, appearance: number, x: number, y: number, scale = 1) {
    const look = characters[appearance] ?? characters[0];
    const oval = (offsetX: number, offsetY: number, radiusX: number, radiusY: number, fill: string) => {
        ctx.beginPath();
        ctx.ellipse(x + offsetX * scale, y + offsetY * scale, radiusX * scale, radiusY * scale, 0, 0, 2 * Math.PI);
        ctx.fillStyle = fill;
        ctx.fill();
    };
    oval(0, 1, 12, 4, "#253a3360");
    oval(-4, 0, 4, 3, "#373332");
    oval(4, 0, 4, 3, "#373332");
    oval(0, -12, 10, 11, look.coat);
    oval(-6, -14, 3, 6, look.accent);
    oval(0, -26, 9, 9, look.hair);
    oval(1, -24, 7, 7, look.skin);
    oval(5, -24, 1.2, 1.2, "#332628");
    switch (look.headwear) {
        case "hat":
            oval(0, -31, 12, 3, look.accent);
            oval(-1, -34, 7, 5, look.accent);
            break;
        case "band":
            oval(1, -30, 8, 2.5, look.accent);
            oval(-7, -28, 3, 1.8, look.accent);
            break;
        case "braids":
            oval(-7, -22, 3, 7, look.hair);
            oval(-7, -17, 2.3, 2, look.accent);
            break;
        case "cap":
            oval(0, -32, 8, 4.5, look.accent);
            oval(6, -30, 7, 1.8, look.accent);
            break;
    }
}
