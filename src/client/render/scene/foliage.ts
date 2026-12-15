import type { Tile } from "../../../domain/map";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, shape, type SceneState } from "./projection";
import type { MarkBatch } from "./mark-batch";
import { placeSceneSprite, type TerrainLayer } from "./scenery";
import { drawingCanvas } from "../canvas";

const palettes = {
    oak: ["#2b5946", "#477653", "#72974f", "#a4b961", "#d0c77c"],
    willow: ["#305e52", "#497d58", "#6b995c", "#9bb977", "#c0cca0"],
    birch: ["#4f6644", "#788443", "#a2a45b", "#c6b66d", "#dfcb8a"],
    pine: ["#2b4945", "#3b6553", "#557a5b", "#81986e", "#acb084"],
    copper: ["#654b47", "#8d6757", "#ad8157", "#d7a063", "#e5bf7a"],
    bramble: ["#365946", "#4e7750", "#719553", "#a6b36c", "#eac18a"],
    flowering: ["#4b5352", "#626c56", "#879663", "#c0b87b", "#f1b6a0"],
} as const;

export type FoliageKind = keyof typeof palettes;
type Lobe = readonly [x: number, y: number, rx: number, ry: number];

const crowns: Record<FoliageKind, readonly Lobe[]> = {
    oak: [[.42, -.94, .37, .38], [-.35, -.91, .41, .36], [.04, -.82, .59, .38],
        [.19, -1.21, .43, .42], [-.28, -1.23, .37, .37], [-.08, -1.48, .37, .29]],
    willow: [[.32, -.91, .36, .6], [-.28, -.97, .39, .49], [.47, -.77, .22, .47],
        [-.45, -.94, .28, .52], [.05, -1.39, .46, .35], [-.26, -1.45, .33, .27]],
    birch: [[-.24, -.79, .28, .29], [.26, -1.06, .32, .35], [-.18, -1.31, .32, .32], [.15, -1.59, .29, .34]],
    pine: [[.06, -.72, .60, .29], [-.02, -1.05, .51, .32], [.10, -1.35, .37, .36], [.02, -1.67, .24, .36]],
    copper: [[.34, -.96, .37, .34], [-.37, -1.09, .32, .34], [.01, -1.14, .48, .42],
        [.27, -1.43, .33, .37], [-.19, -1.53, .37, .29], [-.13, -1.73, .24, .23]],
    bramble: [[.35, -.43, .41, .4], [-.36, -.48, .4, .37], [.03, -.56, .46, .47]],
    flowering: [[.4, -.31, .39, .36], [-.37, -.37, .38, .4], [-.03, -.66, .47, .47]],
};

function paintBranch(context: CanvasRenderingContext2D, x: number, y: number, size: number, lean: number) {
    const p = (dx: number, dy: number): [number, number] => [x + dx * size, y + dy * size];
    shape(context, [p(-.15, .045), p(-.06, -.22), p(-.055, -.52), p(-.3, -.8),
        p(-.13, -.8), p(.025, -.58), p(lean, -1.17), p(.15, -.99), p(.1, -.56),
        p(.26, -.74), p(.36, -.74), p(.11, -.4), p(.10, -.15), p(.18, .03), p(.02, .002)], "#554336");
    shape(context, [p(-.102, .005), p(-.041, -.2), p(-.014, -.55), p(.05, -.62), p(.028, -.17), p(.063, .004)], "#8f7252");
    shape(context, [p(.094, -.13), p(.22, .043), p(.085, .019)], "#6a543f");
    shape(context, [p(-.02, -.08), p(-.005, -.38), p(.02, -.40), p(.01, -.08)], "#42332866");
}

function paintLobe(context: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
    colors: (typeof palettes)[FoliageKind], random: () => number, final: boolean, flowering: boolean) {
    const outline = Array.from({ length: 17 }, (_, i): [number, number] => {
        const angle = i * Math.PI * 2 / 17;
        const edge = .83 + random() * .28;
        return [x + Math.cos(angle) * rx * edge, y + Math.sin(angle) * ry * edge];
    });
    const light = context.createLinearGradient(x - rx * .65, y - ry, x + rx * .44, y + ry);
    light.addColorStop(0, final ? colors[3] : colors[2]);
    light.addColorStop(.45, final ? colors[2] : colors[1]);
    light.addColorStop(1, colors[0]);
    context.save();
    shape(context, outline, light);
    context.strokeStyle = colors[0] + "8c";
    context.lineWidth = 1.2;
    context.stroke();
    context.clip();
    for (let i = 0; i < (flowering ? 16 : 19); i++) {
        const dx = (random() - .5) * 1.9;
        const dy = (random() - .5) * 1.9;
        const px = x + dx * rx;
        const py = y + dy * ry;
        const size = 1.0 + random() * Math.min(6.2, rx * .34);
        const highlight = dx * .5 + dy;
        const fill = (flowering && i % 4 === 0 && highlight < .35) || (final && i % 3 === 0 && highlight < -.45)
            ? colors[4] : highlight < -.58 ? colors[3] : highlight < .1 ? colors[2] : colors[0];
        shape(context, [[px - size, py + size * .33], [px, py - size * .7],
            [px + size * .8, py - size * .34], [px + size * .31, py + size * .53]], fill + "ad");
    }
    context.restore();
}

function makePlant(size: number, kind: FoliageKind, index: number) {
    const bush = kind === "bramble" || kind === "flowering";
    const left = Math.ceil(size * .88 + 5);
    const top = Math.ceil(size * (bush ? 1.26 : 2.03) + 3);
    const width = left * 2;
    const height = top + Math.ceil(size * .2 + 3);
    const { canvas, context } = drawingCanvas(width, height);
    if (!bush) paintBranch(context, left, top, size, kind === "willow" ? -.17 : .07);
    if (kind === "birch") {
        const p = (x: number, y: number): [number, number] => [left + x * size, top + y * size];
        shape(context, [p(-.10, .025), p(-.039, -.24), p(-.016, -.77), p(.060, -.92),
            p(.033, -.43), p(.041, -.19), p(.100, .006)], "#d8c6a3");
        for (const [x, y, w] of [[-.033, -.17, .075], [-.025, -.24, .044], [-.023, -.33, .067], [-.02, -.51, .063]]) {
            shape(context, [p(x!, y!), p(x! + w!, y! - .021), p(x! + w! * .59, y! + .017), p(x!, y! + .024)], "#67574b");
        }
    }
    const random = farmArtRandom((kind.length + 1) * 999 + index * 137);
    const lobes = crowns[kind];
    for (const [i, [dx, dy, rx, ry]] of lobes.entries()) {
        const jitter = (random() - .5) * .12;
        paintLobe(context, left + (dx + jitter) * size, top + (dy - jitter) * size,
            rx * size, ry * size, palettes[kind], random, i >= lobes.length - 2, kind === "flowering");
    }
    return { canvas, left, top };
}

const specimens = new Map<string, ReturnType<typeof makePlant>>();
const variantsPerKind = 3;

/** Use stable raster identities for each species and variant, independent of world placement and scale. */
/** The plant sprite goes to `layers`; its ground shadows go to the caller's `shadows` batch. */
export function addPlant(state: SceneState, shadows: MarkBatch, layers: TerrainLayer[],
    tile: Tile, size: number, kind: FoliageKind, index: number, treeId?: number) {
    const [x, y] = projectTile(state, ...tile);
    const shrub = kind === "bramble" || kind === "flowering";
    shadows.ellipse(x + size * .41, y + size * .12, size * (shrub ? .70 : .84), size * .20, "#3f59604d", .23);
    shadows.ellipse(x + 3, y + 1, size * .4, size * .13, "#364e3b6a", .22);
    const nativeSize = shrub ? 22 : 52;
    const variant = index % variantsPerKind;
    const key = `${kind}:${variant}`;
    let sprite = specimens.get(key);
    if (!sprite) {
        sprite = makePlant(nativeSize, kind, variant);
        specimens.set(key, sprite);
    }
    placeSceneSprite(state, layers, tile, sprite, size / nativeSize, treeId, !shrub);
}
