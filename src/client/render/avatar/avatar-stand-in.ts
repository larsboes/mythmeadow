import { characters, type Wardrobe } from "../../../domain/characters";
import { projectedHeading, type Heading } from "../scene/heading";

/** An immediately available silhouette with the requested heading, never another facing's sprite. */
export function paintAvatarStandIn(
    ctx: CanvasRenderingContext2D, appearance: number, style: Wardrobe,
    x: number, y: number, size: number, heading: Heading,
) {
    const look = characters[appearance];
    const [dx, dy] = projectedHeading(heading);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    };
    oval(-.060, -.074, .044, .072, "#3b3434");
    oval(.058, -.053, .044, .067, "#3b3434");
    oval(0, -.251, .138, .164, look?.coat ?? "#ad684c");
    oval(0, -.493, .153, .153, look?.hair ?? "#49342f");
    if (dy > 0) {
        oval(Math.sign(dx) * .063, -.464, .101, .114, look?.skin ?? "#d7a587");
        oval(Math.sign(dx) * .119, -.478, .013, .014, "#3b3434");
    } else {
        oval(Math.sign(dx) * .112, -.476, .029, .038, look?.skin ?? "#d7a587");
        oval(0, -.252, .084, .088, "#39323855");
    }
    if (style.headwear >= 2 || style.headwear === 0 && look?.headwear === "hat") {
        oval(0, -.598, .158, .036, "#42382f");
        oval(0, -.628, .106, .062, "#665344");
    }
    ctx.restore();
}
