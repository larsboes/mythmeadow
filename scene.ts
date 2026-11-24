type Point = [number, number];
type Draw = { depth: number; paint: () => void };
type FarmView = "preview" | "ready" | "harvested";

const WIDTH = 1040;
const HEIGHT = 660;
const cropTile: Point = [6, 5];

function project(x: number, z: number, height = 0): Point {
    return [520 + (x - z) * 45, 120 + (x + z) * 23 - height];
}

export function mountFarmScene(canvas: HTMLCanvasElement, harvest: () => void) {
    const context = canvas.getContext("2d")!;
    const still = document.createElement("canvas");
    still.width = WIDTH;
    still.height = HEIGHT;
    const background = still.getContext("2d")!;
    const layers: Draw[] = [];
    let view: FarmView = "preview";
    let hovered = false;
    let dirty = true;

    function shape(ctx: CanvasRenderingContext2D, points: Point[], color: string) {
        ctx.beginPath();
        ctx.moveTo(...points[0]!);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    }

    function ellipse(
        ctx: CanvasRenderingContext2D, x: number, y: number,
        width: number, height: number, color: string, angle = 0,
    ) {
        ctx.beginPath();
        ctx.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    }

    function diamond(ctx: CanvasRenderingContext2D, x: number, z: number, color: string, inset = 0) {
        shape(ctx, [
            project(x + inset, z + inset), project(x + 1 - inset, z + inset),
            project(x + 1 - inset, z + 1 - inset), project(x + inset, z + 1 - inset),
        ], color);
    }

    function place(x: number, z: number, paint: () => void) {
        layers.push({ depth: x + z, paint });
    }

    function tree(x: number, z: number, size: number) {
        const [px, py] = project(x, z);
        place(x, z, () => {
            ellipse(background, px + 12, py + 2, size * 0.68, size * 0.26, "#294e3760");
            background.fillStyle = "#684532";
            background.fillRect(px - 5, py - size * 1.03, 10, size * 1.04);
            ellipse(background, px, py - size * 1.05, size * 0.55, size * 0.65, "#315a43");
            ellipse(background, px - size * 0.23, py - size * 1.20, size * 0.39, size * 0.49, "#4c7952");
            ellipse(background, px + size * 0.20, py - size * 1.07, size * 0.34, size * 0.41, "#63895b");
            ellipse(background, px - size * 0.1, py - size * 1.42, size * 0.28, size * 0.24, "#81a66d");
        });
    }

    function cottage(x: number, z: number) {
        const width = 1.7;
        const depth = 1.6;
        const base = 58;
        const ridge = 103;
        const corner = (dx: number, dz: number, y = 0) => project(x + dx, z + dz, y);
        place(x + width, z + depth, () => {
            shape(background, [corner(width, 0), corner(width, depth), corner(width, depth, base), corner(width, 0, base)], "#bd8f66");
            shape(background, [corner(0, depth), corner(width, depth), corner(width, depth, base), corner(0, depth, base)], "#e1bd89");
            shape(background, [corner(0, depth, base), corner(width, depth, base), corner(width / 2, depth, ridge)], "#c79f77");
            shape(background, [corner(0, 0, base), corner(width / 2, 0, ridge), corner(width / 2, depth, ridge), corner(0, depth, base)], "#b9684a");
            shape(background, [corner(width / 2, 0, ridge), corner(width, 0, base), corner(width, depth, base), corner(width / 2, depth, ridge)], "#914b3c");
            shape(background, [corner(0.61, depth + 0.01), corner(1.01, depth + 0.01), corner(1.01, depth + 0.01, 37), corner(0.61, depth + 0.01, 37)], "#634636");
            shape(background, [corner(width + 0.01, 0.51, 21), corner(width + 0.01, 1.05, 21), corner(width + 0.01, 1.05, 43), corner(width + 0.01, 0.51, 43)], "#f3d484");
        });
    }

    function paintBackground() {
        const sky = background.createLinearGradient(0, 0, 0, HEIGHT);
        sky.addColorStop(0, "#d6e3ce");
        sky.addColorStop(1, "#a6c4a6");
        background.fillStyle = sky;
        background.fillRect(0, 0, WIDTH, HEIGHT);
        const [left, right, front] = [project(0, 9), project(9, 0), project(9, 9)];
        const lowered = ([x, y]: Point): Point => [x, y + 32];
        ellipse(background, 533, 493, 350, 107, "#587d6450");
        shape(background, [left, front, lowered(front), lowered(left)], "#7c644b");
        shape(background, [front, right, lowered(right), lowered(front)], "#63533f");
        const grass = ["#81a36b", "#88a973", "#8dad76", "#79a36a", "#86a870"];
        for (let z = 0; z < 9; z++) {
            for (let x = 0; x < 9; x++) {
                const trail = (z === 4 && x < 7) || (x === 3 && z > 4);
                const water = x === 8 || (x === 7 && z >= 6);
                const shade = (x * 3 + z * 7) % grass.length;
                diamond(background, x, z, water ? (z % 2 ? "#6aa49a" : "#73ada2") :
                    trail ? (shade < 2 ? "#cabb89" : "#c2b282") : grass[shade]!);
                const [px, py] = project(x + 0.5, z + 0.5);
                if (water) {
                    ellipse(background, px + 9, py - 2, 14, 1.25, "#cbe5cf90", 0.24);
                    ellipse(background, px - 10, py + 5, 8, 1, "#e1efce80", 0.24);
                } else if (!trail && (x + z) % 3 === 1) {
                    for (let dot = 0; dot < 3; dot++) {
                        ellipse(background, px + dot * 8 - 8, py + ((dot * 5 + x) % 8) - 5, 2, 1.5, "#d6d79f");
                    }
                }
            }
        }

        for (const [x, z, size] of [
            [0.7, 1.2, 51], [1.7, 0.5, 45], [4.8, 0.6, 49], [6.1, 0.8, 60],
            [7.0, 1.8, 44], [0.7, 5.8, 54], [1.0, 7.1, 46], [6.5, 8.0, 45],
        ] as const) tree(x, z, size);
        cottage(2.0, 1.35);
        for (const [x, z] of [[4, 5], [4, 6], [5, 5], [5, 6], cropTile, [6, 6]] as Point[]) {
            diamond(background, x, z, "#715741", 0.04);
            diamond(background, x, z, "#9f7553", 0.105);
            for (const offset of [0.27, 0.52, 0.75]) {
                background.beginPath();
                background.moveTo(...project(x + offset, z + 0.15));
                background.lineTo(...project(x + offset, z + 0.85));
                background.strokeStyle = "#785640";
                background.lineWidth = 2;
                background.stroke();
            }
        }
        for (const [x, z] of [[2.7, 7.7], [4.8, 7.5], [0.9, 3.3], [6.55, 3.55]] as Point[]) {
            place(x, z, () => {
                const [px, py] = project(x, z);
                ellipse(background, px, py, 15, 6, "#466c4b66");
                ellipse(background, px, py - 7, 14, 8, "#4c7952");
                for (const [ox, oy] of [[-7, -5], [1, -10], [7, -4]] as Point[]) {
                    ellipse(background, px + ox, py + oy, 2.4, 2.4, "#f4de99");
                }
            });
        }
        layers.sort((a, b) => a.depth - b.depth).forEach(({ paint }) => paint());
    }

    const [cropX, cropY] = project(cropTile[0] + 0.5, cropTile[1] + 0.5);
    paintBackground();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");

    function draw(now: number) {
        if (dirty || (view !== "harvested" && !motion.matches)) {
            dirty = false;
            context.drawImage(still, 0, 0);
            if (view !== "harvested") {
                const sway = motion.matches ? 0 : Math.sin(now / 540) * 3;
                ellipse(context, cropX, cropY + 1, 12, 5, "#513f2d80");
                context.beginPath();
                context.moveTo(cropX, cropY);
                context.quadraticCurveTo(cropX - 1, cropY - 13, cropX + sway, cropY - 32);
                context.strokeStyle = "#486f46";
                context.lineWidth = 4;
                context.stroke();
                ellipse(context, cropX - 7, cropY - 16, 9, 4, "#689a56", 0.48);
                ellipse(context, cropX + 7, cropY - 20, 8, 4, "#87aa57", -0.52);
                ellipse(context, cropX + sway, cropY - 33, 10, 11, "#dda34f");
                ellipse(context, cropX + sway - 3, cropY - 36, 4, 5, "#f3cf76");
                if (view === "ready") {
                    const markerY = cropY - 57 + sway * 0.8;
                    ellipse(context, cropX, markerY, hovered ? 9 : 6, hovered ? 9 : 6, "#fff5ca");
                    ellipse(context, cropX, markerY, 3, 3, "#ac7141");
                }
            }
        }
        requestAnimationFrame(draw);
    }

    function onCrop(event: PointerEvent | MouseEvent) {
        const bounds = canvas.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * WIDTH;
        const y = (event.clientY - bounds.top) / bounds.height * HEIGHT;
        return Math.abs(x - cropX) < 29 && y > cropY - 73 && y < cropY + 17;
    }
    function setHover(value: boolean) {
        if (hovered === value) return;
        hovered = value;
        dirty = true;
        canvas.style.cursor = hovered ? "pointer" : "";
    }
    canvas.addEventListener("pointermove", (event) => setHover(view === "ready" && onCrop(event)));
    canvas.addEventListener("pointerleave", () => setHover(false));
    canvas.addEventListener("click", (event) => {
        if (view === "ready" && onCrop(event)) harvest();
    });
    requestAnimationFrame(draw);
    return (next: FarmView) => {
        if (view === next) return;
        view = next;
        dirty = true;
        if (view !== "ready") setHover(false);
    };
}
