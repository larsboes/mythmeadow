import type { RasterContext } from "../sprite-pixels";
import { paintIllustratedAvatar, type AvatarProjection } from "./avatar-projection";
import { faceNormal, type Mesh, type UV, type Vec3 } from "../mesh";

export type AvatarFace = { vertices: [Vec3, Vec3, Vec3]; normal: Vec3; normals: [Vec3, Vec3, Vec3]; color: Vec3; vertexColors?: [Vec3, Vec3, Vec3]; paintMasks?: [Vec3, Vec3, Vec3];
    textureVertices?: [Vec3, Vec3, Vec3]; textureWeights?: Vec3; detailUVs?: [UV, UV, UV];
};
export type View = { yaw: number; tilt: number; center: number; zoom: number };

export function avatarFaces(parts: Mesh[]): AvatarFace[] {
    return parts.flatMap(({ color, vertices, faces, normals, vertexColors, paintMasks, textureVertices, textureWeights, detailUVs }) => {
        const channel = (i: number) => parseInt(color.slice(i, i + 2), 16) / 255;
        const rgb: Vec3 = [channel(1), channel(3), channel(5)];
        return faces.map(([a, b, c]) => {
            const points = [vertices[a]!, vertices[b]!, vertices[c]!] as [Vec3, Vec3, Vec3];
            const normal = faceNormal(...points);
            const shading: [Vec3, Vec3, Vec3] = normals ?
                [normals[a]!, normals[b]!, normals[c]!] : [normal, normal, normal];
            const painted: [Vec3, Vec3, Vec3] | undefined = vertexColors ?
                [vertexColors[a]!, vertexColors[b]!, vertexColors[c]!] : undefined;
            const masks: [Vec3, Vec3, Vec3] | undefined = paintMasks ?
                [paintMasks[a]!, paintMasks[b]!, paintMasks[c]!] : undefined;
            return {
                vertices: points, normal, normals: shading, color: rgb, vertexColors: painted, paintMasks: masks,
                detailUVs: detailUVs ? [detailUVs[a]!, detailUVs[b]!, detailUVs[c]!] : undefined,
                textureVertices: textureVertices ? [textureVertices[a]!, textureVertices[b]!, textureVertices[c]!] : undefined,
                textureWeights: textureWeights ? [textureWeights[a]!, textureWeights[b]!, textureWeights[c]!] : undefined,
            };
        });
    });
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
    options?: { outline?: boolean; supersample?: number },
) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const { transform, unit } = avatarRasterProjection(view, h);
    if (faces[0]?.vertexColors) {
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
