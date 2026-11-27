import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, shape, SX, SY, type SceneState } from "./projection";

type Palette = readonly (readonly [width: number, tint: string])[];
const grainCache = new Map<string, CanvasPattern | null>();

/** Paint a fast tileable painterly grass grain over the current clipped meadow polygon. */
export function paintGrassGrain(ctx: CanvasRenderingContext2D, colors: readonly string[], seed: number, x: number, y: number, w: number, h: number) {
    const key = `${seed}:${colors.join(",")}`;
    let pattern = grainCache.get(key);
    if (pattern === undefined) {
        const tile = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(128, 128) : document.createElement("canvas");
        tile.width = 128;
        tile.height = 128;
        const g = tile.getContext("2d") as CanvasRenderingContext2D | null;
        if (g) {
            const random = farmArtRandom(seed);
            for (let i = 0; i < 64; i++) {
                const gx = random() * 128, gy = random() * 128;
                const rx = .65 + random() * 2.5, ry = .38 + random() * .74;
                const color = colors[i % colors.length]!;
                const rot = random() - .5;
                ellipse(g, gx, gy, rx, ry, color, rot);
                if (gx < 6) ellipse(g, gx + 128, gy, rx, ry, color, rot);
                if (gx > 122) ellipse(g, gx - 128, gy, rx, ry, color, rot);
            }
            pattern = ctx.createPattern(tile as unknown as CanvasImageSource, "repeat");
        } else {
            pattern = null;
        }
        grainCache.set(key, pattern);
    }
    if (!pattern) return;
    ctx.fillStyle = pattern;
    ctx.fillRect(x, y, w, h);
}

/** Paint a translucent patch on top of the cached ground color. */
export function paintWash(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color + alpha);
    gradient.addColorStop(1, color + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Paint the square meadow and leave its polygon as the active path for clipping. */
export function paintMeadowBase(ctx: CanvasRenderingContext2D, state: SceneState, size: number, color: string | CanvasGradient) {
    shape(ctx, [projectTile(state, 0, 0), projectTile(state, size, 0),
        projectTile(state, size, size), projectTile(state, 0, size)], color);
}

/** Transform a saved context to district tile units and clip to its bounds. */
export function clipToTileSpace(ctx: CanvasRenderingContext2D, state: SceneState, size: number) {
    const [x, y] = projectTile(state, 0, 0);
    ctx.transform(SX, SY, -SX, SY, x, y);
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();
}

/** Layer a track's edge, tread, and wear over the same authored path. */
export function strokeTrack(ctx: CanvasRenderingContext2D, palette: Palette) {
    for (const [width, color] of palette) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
    }
}
