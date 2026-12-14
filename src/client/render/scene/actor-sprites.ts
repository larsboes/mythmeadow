import { drawingCanvas } from "../canvas";
import { ellipse } from "./projection";
import { bakeSceneSprite } from "./scenery";

const spriteScale = 4;
let wildShadow: HTMLCanvasElement | undefined;
let smokePuff: HTMLCanvasElement | undefined;
const forageSprites = new Map<number, { image: HTMLCanvasElement; width: number; height: number }>();
const pickupSprites = new Map<string, { image: HTMLCanvasElement; width: number; height: number }>();

export function wildShadowSprite() {
    if (!wildShadow) {
        const { canvas, context } = drawingCanvas(38, 16);
        ellipse(context, 19, 8, 18, 7, "#405d485e");
        wildShadow = canvas;
    }
    return wildShadow;
}

export function smokePuffSprite() {
    return smokePuff ??= bakeSceneSprite(20, 16, (ctx) => ellipse(ctx, 10, 8, 8.5, 6, "#f4efe2ff"));
}

export function forageSprite(parity: number) {
    let entry = forageSprites.get(parity);
    if (!entry) {
        const width = 32, height = 24;
        const image = bakeSceneSprite(width * spriteScale, height * spriteScale, (ctx) => {
            ctx.scale(spriteScale, spriteScale);
            const x = 14, y = 17;
            ellipse(ctx, x, y + 1, 11, 4.5, "#2d493560");
            ellipse(ctx, x - 5.5, y - 1, 5.2, 2.3, "#4d774b", .35);
            ellipse(ctx, x + 5.5, y - 1, 5.2, 2.3, "#689259", -.35);
            const cap = parity ? "#6aa175" : "#d69458";
            const highlight = parity ? "#a8d4a2" : "#f3c78a";
            ctx.fillStyle = "#efe5cc";
            ctx.fillRect(x - 2, y - 7, 4, 7);
            ctx.fillRect(x + 4, y - 5, 2.8, 5);
            ellipse(ctx, x, y - 8.5, 7.6, 4.6, cap);
            ellipse(ctx, x - 2, y - 10, 3.2, 1.8, highlight);
            ellipse(ctx, x + 5.4, y - 6, 4.5, 2.9, cap);
            ellipse(ctx, x + 4.6, y - 6.8, 1.8, 1.1, highlight);
        });
        entry = { image, width, height };
        forageSprites.set(parity, entry);
    }
    return entry;
}

export function pickupSprite(kind: string) {
    let entry = pickupSprites.get(kind);
    if (!entry) {
        const width = 36, height = 32;
        const image = bakeSceneSprite(width * spriteScale, height * spriteScale, (ctx) => {
            ctx.scale(spriteScale, spriteScale);
            const px = 18, py = 24;
            ellipse(ctx, px, py + 2.5, 13, 5, "#25402b68");
            for (const [dx, h, color] of [[-9, 10, "#436e45"], [-5, 13, "#58894e"], [5, 12, "#4b7847"], [9, 9, "#699857"]] as const) {
                ctx.beginPath();
                ctx.moveTo(px + dx - 1.5, py + 2);
                ctx.lineTo(px + dx + (dx < 0 ? -2.2 : 2.2), py - h);
                ctx.lineTo(px + dx + 1.5, py + 2);
                ctx.fillStyle = color;
                ctx.fill();
            }
            if (kind === "charm") {
                ellipse(ctx, px, py - 6, 12, 9, "rgba(186, 240, 214, 0.34)");
                ctx.fillStyle = "#5c4a35";
                ctx.beginPath();
                ctx.roundRect(px - 5, py - 12, 10, 10, 3);
                ctx.fill();
                ctx.fillStyle = "#bfead9";
                ctx.beginPath();
                ctx.roundRect(px - 4, py - 10.5, 8, 7.5, 2.2);
                ctx.fill();
                ellipse(ctx, px, py - 7, 2.8, 2.8, "#fff6c4");
                ellipse(ctx, px, py - 12.2, 5.2, 2, "#b58b4c");
            } else {
                const strap = kind === "seed" ? "#6c9653" : kind === "crowns" ? "#d6a444" : "#8c5f3c";
                ctx.fillStyle = "#8a6845";
                ctx.beginPath();
                ctx.roundRect(px - 7, py - 9, 14, 9.5, 3);
                ctx.fill();
                ctx.fillStyle = "#b58e5e";
                ctx.beginPath();
                ctx.roundRect(px - 6.5, py - 9.5, 13, 4.8, 2.5);
                ctx.fill();
                ctx.fillStyle = strap;
                ctx.fillRect(px - 1.6, py - 6.8, 3.2, 4.5);
                ellipse(ctx, px, py - 5, 1.4, 1.2, "#f3d88b");
            }
            for (const [dx, h, color] of [[-6, 7, "#5e8f53"], [0, 6, "#74a35c"], [6, 7.5, "#507e4a"]] as const) {
                ctx.beginPath();
                ctx.moveTo(px + dx - 1.3, py + 3.5);
                ctx.lineTo(px + dx + (dx < 0 ? -1.4 : 1.4), py + 3.5 - h);
                ctx.lineTo(px + dx + 1.3, py + 3.5);
                ctx.fillStyle = color;
                ctx.fill();
            }
            ellipse(ctx, px + 4.5, py - 13, 2.1, 2.1, "rgba(255, 246, 198, 0.8)");
        });
        entry = { image, width, height };
        pickupSprites.set(kind, entry);
    }
    return entry;
}
