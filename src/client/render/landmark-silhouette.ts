import { landmarkShape } from "../world3d/landmark-shapes";
import { ShapeBuilder } from "../world3d/shape-builder";
import { FLOATS_PER_VERTEX } from "../world3d/terrain-mesh";
import { drawingCanvas } from "./canvas";

/** Stamp the front of the same landmark mesh that stands in the valley. */
export function landmarkSilhouette(index: number) {
    const shape = new ShapeBuilder();
    landmarkShape(index)(shape);
    const { vertices, indices } = shape.build();
    let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) {
        const x = vertices[i]!, y = vertices[i + 1]!;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.max(top, y);
        bottom = Math.min(bottom, y);
    }

    const size = 96;
    const { canvas, context } = drawingCanvas(size, size);
    canvas.setAttribute("aria-hidden", "true");
    const scale = size * .94 / Math.max(right - left, top - bottom);
    context.translate(size / 2, size / 2);
    context.scale(scale, -scale);
    context.translate(-(left + right) / 2, -(top + bottom) / 2);
    context.fillStyle = "#26362a";
    // Fill triangles separately so overlapping front and back faces cannot cancel each other.
    for (let i = 0; i < indices.length; i += 3) {
        context.beginPath();
        for (let corner = 0; corner < 3; corner++) {
            const offset = indices[i + corner]! * FLOATS_PER_VERTEX;
            context.lineTo(vertices[offset]!, vertices[offset + 1]!);
        }
        context.fill();
    }
    return canvas;
}
