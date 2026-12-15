import { COTTAGE } from "../../../domain/map";
import { addRaster, type TerrainLayer } from "./scenery";
import { farmLight } from "./farm-details";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, shape, type Point, type SceneState } from "./projection";
import { drawingCanvas } from "../canvas";
import { blooms, blossomRow } from "./willow-dressing";

type Surface = (across: number, height: number) => Point;

function panel(context: CanvasRenderingContext2D, surface: Surface, left: number, right: number,
    bottom: number, top: number, color: string) {
    shape(context, [surface(left, bottom), surface(right, bottom),
        surface(right, top), surface(left, top)], color);
}

function stonework(context: CanvasRenderingContext2D, surface: Surface, length: number, lit: boolean) {
    const stones = lit ? ["#a59b83", "#b5a58a", "#958a76"] : ["#817e70", "#96896f", "#746f63"];
    for (let row = 0; row < 2; row++) {
        for (let cell = 0; cell * .25 - row * .12 < length; cell++) {
            const left = Math.max(0, cell * .25 - row * .12);
            const right = Math.min(length, (cell + 1) * .25 - row * .12 - .012);
            panel(context, surface, left, right, row * 4 + .5, row * 4 + 3.85, stones[(cell + row) % stones.length]!);
        }
    }
}

function shingles(context: CanvasRenderingContext2D, surface: Surface, warm: boolean) {
    const colors = warm ? ["#e6af8040", "#6b433823", "#f1c09236", "#6b433833"] :
        ["#f1bb9035", "#663b4935", "#cd987938", "#50374533"];
    const random = farmArtRandom(641);
    for (let row = 0; row < 7; row++) {
        const lower = row / 7;
        const upper = (row + .92) / 7;
        for (let cell = 0; cell <= 8; cell++) {
            const left = Math.max(0, (cell - row % 2 * .5) / 8);
            const right = Math.min(1, (cell + .9 - row % 2 * .5) / 8);
            if (left === right) continue;
            panel(context, surface, left, right, lower, upper, colors[Math.floor(random() * colors.length)]!);
        }
        panel(context, surface, 0, 1, lower, lower + .015, "#4c303548");
    }
}

/** Adds the farmhouse with a palette keyed to the local lighting. */
export function addFarmCottage(state: SceneState, layers: TerrainLayer[]) {
    const { x, z, width, depth } = COTTAGE;
    const base = 58;
    const ridge = 104;
    const corner = (dx: number, dz: number, y = 0) => projectTile(state, x + dx, z + dz, y);
    const palettes = {
        day: { sun: "#b9684a", shade: "#914b3c", edge: "#d58c68", pane: "#9eb3a7" },
        golden: { sun: "#dd9562", shade: "#835256", edge: "#f6bd81", pane: "#b0b9a0" },
        lantern: { sun: "#96604d", shade: "#694854", edge: "#b97b63", pane: "#ffe1a0" },
    } as const;
    const paint = (context: CanvasRenderingContext2D, light: ReturnType<typeof farmLight>) => {
        const palette = palettes[light];
        // Ground shadow
        shape(context, [corner(0.05, depth + 0.25), corner(width + 0.3, depth + 0.25),
            corner(width + 0.3, 0.15), corner(0.05, 0.15)], "#26402e38");
        // Walls + stone plinth foundation
        shape(context, [corner(width, 0), corner(width, depth), corner(width, depth, base), corner(width, 0, base)], "#bd8f66");
        shape(context, [corner(0, depth), corner(width, depth), corner(width, depth, base), corner(0, depth, base)], "#e1bd89");
        shape(context, [corner(0, depth), corner(width, depth), corner(width, depth, 8), corner(0, depth, 8)], "#877e71");
        shape(context, [corner(width, 0), corner(width, depth), corner(width, depth, 8), corner(width, 0, 8)], "#6c655a");
        const front: Surface = (across, height) => corner(across, depth + .003, height);
        const side: Surface = (across, height) => corner(width + .003, across, height);
        stonework(context, front, width, true);
        stonework(context, side, depth, false);
        panel(context, front, .07, width - .04, 53, 57, "#896246");
        panel(context, side, .02, depth, 52, 57, "#785840");
        panel(context, front, 1.2, 1.26, 11, 52, "#ae815c");
        panel(context, side, 1.32, 1.39, 11, 52, "#8e654e");
        for (const [i, [across, height, length]] of ([[.21, 19, .23], [.26, 47, .13], [1.37, 14, .23],
            [.23, 15, .18], [.38, 37, .11], [1.2, 31, .16]] as const).entries()) {
            panel(context, i < 3 ? front : side, across, across + length, height, height + .85, "#805f4852");
        }
        // Timber corner beams
        shape(context, [corner(0, depth), corner(0.11, depth), corner(0.11, depth, base), corner(0, depth, base)], "#6f4b35");
        shape(context, [corner(width - 0.11, depth), corner(width, depth), corner(width, depth, base), corner(width - 0.11, depth, base)], "#6f4b35");
        // Gable & shingled roof with slight eaves overhang
        shape(context, [corner(0, depth, base), corner(width, depth, base), corner(width / 2, depth, ridge)], "#c79f77");
        shape(context, [corner(-0.08, -0.06, base - 2), corner(width / 2, -0.06, ridge), corner(width / 2, depth + 0.08, ridge), corner(-0.08, depth + 0.08, base - 2)], palette.sun);
        shape(context, [corner(width / 2, -0.06, ridge), corner(width + 0.08, -0.06, base - 2), corner(width + 0.08, depth + 0.08, base - 2), corner(width / 2, depth + 0.08, ridge)], palette.shade);
        const roof: Surface = (across, up) =>
            corner(width + .08 - up * (width / 2 + .08), -.06 + across * (depth + .14),
                base - 2 + up * (ridge - base + 2));
        shingles(context, roof, light === "golden");
        shape(context, [corner(width / 2, -0.06, ridge), corner(width / 2, depth + 0.08, ridge),
            corner(width / 2, depth + 0.08, ridge - 2.6), corner(width / 2, -0.06, ridge - 2.6)], palette.edge);
        shape(context, [corner(-.08, depth + .09, base - 2), corner(width / 2, depth + .09, ridge),
            corner(width + .08, depth + .09, base - 2), corner(width + .045, depth + .09, base - 5),
            corner(width / 2, depth + .09, ridge - 4), corner(-.055, depth + .09, base - 5)], "#704736");
        panel(context, front, .69, 1.02, 67, 82, "#74503d");
        panel(context, front, .73, .98, 69, 80, "#877c69");
        // Stone chimney
        shape(context, [corner(0.32, 0.25, base + 12), corner(0.60, 0.25, base + 12), corner(0.60, 0.25, ridge + 10), corner(0.32, 0.25, ridge + 10)], "#7c7267");
        shape(context, [corner(0.60, 0.25, base + 12), corner(0.60, 0.52, base + 12), corner(0.60, 0.52, ridge + 10), corner(0.60, 0.25, ridge + 10)], "#635b52");
        const chimney: Surface = (across, height) => corner(.602, across, height);
        for (const y of [ridge - 12, ridge - 6, ridge, ridge + 6]) panel(context, chimney, .25, .52, y, y + 1, "#978776");
        shape(context, [corner(.29, .23, ridge + 10), corner(.62, .23, ridge + 10),
            corner(.62, .55, ridge + 10), corner(.29, .55, ridge + 10)], "#b39b80");
        // Doorway + threshold stone
        shape(context, [corner(0.57, depth + 0.02), corner(1.05, depth + 0.02), corner(1.05, depth + 0.02, 38), corner(0.57, depth + 0.02, 38)], "#573c2d");
        shape(context, [corner(0.62, depth + 0.03), corner(1.00, depth + 0.03), corner(1.00, depth + 0.03, 35), corner(0.62, depth + 0.03, 35)], "#75523d");
        const door: Surface = (across, height) => corner(across, depth + .035, height);
        for (const seam of [.69, .78, .88, .97]) panel(context, door, seam, seam + .013, 1, 34.5, "#a77a528a");
        const [knobX, knobY] = door(.935, 17);
        ellipse(context, knobX, knobY, 1.9, 1.65, "#d3ac6e");
        shape(context, [corner(.54, depth, 1), corner(1.08, depth, 1),
            corner(1.11, depth + .19, 1), corner(.55, depth + .19, 1)], "#a4987f");
        // Paned side window + flowerbox
        if (light === "lantern") shape(context, [corner(width + .008, .37, 17), corner(width + .008, 1.2, 17),
            corner(width + .008, 1.2, 47), corner(width + .008, .37, 47)], "#ffca753b");
        shape(context, [corner(width + 0.01, 0.49, 19), corner(width + 0.01, 1.07, 19), corner(width + 0.01, 1.07, 44), corner(width + 0.01, 0.49, 44)], "#5f4331");
        shape(context, [corner(width + 0.02, 0.53, 22), corner(width + 0.02, 1.03, 22), corner(width + 0.02, 1.03, 41), corner(width + 0.02, 0.53, 41)], palette.pane);
        shape(context, [corner(width + .025, .76, 22), corner(width + .025, .8, 22),
            corner(width + .025, .8, 41), corner(width + .025, .76, 41)], "#79543e");
        shape(context, [corner(width + .025, .53, 30), corner(width + .025, 1.03, 30),
            corner(width + .025, 1.03, 32), corner(width + .025, .53, 32)], "#79543e");
        shape(context, [corner(width + 0.02, 0.47, 15), corner(width + 0.02, 1.09, 15), corner(width + 0.02, 1.09, 20), corner(width + 0.02, 0.47, 20)], "#7b5338");
        const random = farmArtRandom(977);
        blossomRow(context, random, blooms.marigold, corner(width + .03, .5, 21), corner(width + .03, 1.06, 21), 6);
        for (const across of [.4, 1.2]) {
            const [px, py] = front(across, 0);
            ellipse(context, px, py + 2, 5, 2, "#26402e40");
            panel(context, (a, h) => corner(a, depth + .16, h), across - .08, across + .08, 0, 7, "#a35f3e");
            blossomRow(context, random, blooms.rose, corner(across - .08, depth + .16, 8), corner(across + .08, depth + .16, 8), 2);
        }
    };
    const [anchorX, anchorY] = corner(width, depth);
    const raster = { left: Math.floor(anchorX) - 85, top: Math.floor(anchorY) - 155, width: 170, height: 180 };
    const images = new Map<string, HTMLCanvasElement>();
    const image = () => {
        const light = farmLight(state);
        const previous = images.get(light);
        if (previous) return previous;
        const { canvas, context } = drawingCanvas(raster.width, raster.height);
        context.translate(-raster.left, -raster.top);
        paint(context, light);
        images.set(light, canvas);
        return canvas;
    };
    addRaster(layers, [x + width, z + depth], { canvas: image, ...raster });
}
