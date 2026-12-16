import type { RasterContext } from "../sprite-pixels";
import { paintIllustratedAvatar, type AvatarProjection, type RasterOptions } from "./avatar-projection";
import { faceNormal, rgb, unpackVec3s, type Mesh, type UV, type Vec3 } from "../mesh";

export type AvatarFace = { vertices: [Vec3, Vec3, Vec3]; normal: Vec3; normals: [Vec3, Vec3, Vec3]; color: Vec3; vertexColors?: [Vec3, Vec3, Vec3]; paintMasks?: [Vec3, Vec3, Vec3];
    textureVertices?: [Vec3, Vec3, Vec3]; textureWeights?: Vec3; detailUVs?: [UV, UV, UV];
};
export type View = { yaw: number; tilt: number; center: number; zoom: number };

/**
 * One record per face for the software rasterizer. Each vertex stream is unpacked once per part, so faces
 * that share a vertex share its tuple; the records live only as long as one raster.
 */
export function avatarFaces(parts: Mesh[]): AvatarFace[] {
    const result: AvatarFace[] = [];
    for (const { color, vertices, faces, normals, vertexColors, paintMasks, textureVertices, textureWeights, detailUVs } of parts) {
        const base = rgb(color);
        const points = unpackVec3s(vertices);
        const shading = normals && unpackVec3s(normals);
        const painted = vertexColors && unpackVec3s(vertexColors);
        const masks = paintMasks && unpackVec3s(paintMasks);
        const projected = textureVertices && (textureVertices === vertices ? points : unpackVec3s(textureVertices));
        const uvs = detailUVs && Array.from({ length: detailUVs.length / 2 }, (_, i): UV => [detailUVs[2 * i]!, detailUVs[2 * i + 1]!]);
        for (let f = 0; f < faces.length; f += 3) {
            const a = faces[f]!, b = faces[f + 1]!, c = faces[f + 2]!;
            const corners = <T>(list: readonly T[]): [T, T, T] => [list[a]!, list[b]!, list[c]!];
            const triangle = corners(points);
            const normal = faceNormal(...triangle);
            result.push({
                vertices: triangle, normal, normals: shading ? corners(shading) : [normal, normal, normal], color: base,
                vertexColors: painted && corners(painted), paintMasks: masks && corners(masks),
                detailUVs: uvs && corners(uvs), textureVertices: projected && corners(projected),
                textureWeights: textureWeights ? [textureWeights[a]!, textureWeights[b]!, textureWeights[c]!] : undefined,
            });
        }
    }
    return result;
}

/** Keep projected contact points in the same view as the rasterized silhouette. */
export function avatarRasterProjection(view: View, height: number) {
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    const ct = Math.cos(view.tilt), st = Math.sin(view.tilt);
    const transform = ([x, y, z]: Vec3, center = 0): Vec3 => {
        const depth = -sy * x + cy * z;
        return [cy * x + sy * z, (y - center) * ct - depth * st, (y - center) * st + depth * ct];
    };
    return { transform, unit: height * view.zoom * .5 };
}

export function paintFaces(
    ctx: RasterContext, faces: AvatarFace[], view: View, art?: AvatarProjection,
    options?: RasterOptions,
) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const { transform, unit } = avatarRasterProjection(view, h);
    // Even untextured creatures need depth testing before outlining a supersampled sprite.
    if (faces[0]?.vertexColors || options) {
        paintIllustratedAvatar(ctx, faces, transform, view.center, unit, art, options);
        return;
    }
    const projected = faces.flatMap((face) => {
        if (transform(face.normal)[2] <= 0) return [];
        const light = .59 + .41 * face.normals.reduce((total, normal) => {
            const [nx, ny, nz] = transform(normal);
            return total + Math.max(0, nx * -.4 + ny * .72 + nz * .56) / 3;
        }, 0);
        const points = face.vertices.map((v) => transform(v, view.center));
        return [{ points, depth: points.reduce((sum, p) => sum + p[2], 0),
            color: `rgb(${face.color.map((value) => Math.round(value * light * 255)).join(" ")})` }];
    }).sort((a, b) => a.depth - b.depth);
    ctx.clearRect(0, 0, w, h);
    for (const { points, color } of projected) {
        ctx.beginPath();
        points.forEach(([x, y], index) => {
            if (index) ctx.lineTo(w / 2 + x * unit, h / 2 - y * unit);
            else ctx.moveTo(w / 2 + x * unit, h / 2 - y * unit);
        });
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = .65;
        ctx.fill();
        ctx.stroke();
    }
}
