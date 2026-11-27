import { projectTile, shape, SX, SY, type SceneState } from "./projection";

type Palette = readonly (readonly [width: number, tint: string])[];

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
