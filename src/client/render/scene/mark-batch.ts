import type { RasterContext } from "../sprite-pixels";
import type { Point } from "./projection";

/**
 * Collect many small marks into one `Path2D` per color, then fill each color once.
 * Safari pays a fixed cost for every fill call, so thousands of single-mark fills stall a frame.
 * Colors are drawn in first-use order, so a later color covers an earlier one where marks overlap.
 * Overlapping marks of one translucent color blend once, not once per mark.
 * Points use the context transform that is active at `flush`. Flush before that transform or the
 * clip changes, and before a generator yields.
 */
export function createMarkBatch(ctx: RasterContext) {
    const paths = new Map<string, Path2D>();
    const pathFor = (color: string) => {
        let path = paths.get(color);
        if (!path) paths.set(color, path = new Path2D());
        return path;
    };
    return {
        ellipse(x: number, y: number, width: number, height: number, color: string, angle = 0) {
            const path = pathFor(color);
            // Start each ellipse on its own outline so no connecting line joins the previous mark.
            path.moveTo(x + Math.cos(angle) * width, y + Math.sin(angle) * width);
            path.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
        },
        shape(points: readonly Point[], color: string) {
            const path = pathFor(color);
            path.moveTo(...points[0]!);
            for (let i = 1; i < points.length; i++) path.lineTo(...points[i]!);
            path.closePath();
        },
        flush() {
            for (const [color, path] of paths) {
                ctx.fillStyle = color;
                ctx.fill(path);
            }
            paths.clear();
        },
    };
}

/** The batch a painter draws its small marks into. */
export type MarkBatch = ReturnType<typeof createMarkBatch>;
