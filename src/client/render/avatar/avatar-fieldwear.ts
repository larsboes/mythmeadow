import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { ellipsoid, packMesh, rgb, smooth, smoothNormals, thread, tint, type Mesh, type MeshDraft, type Vec3 } from "../mesh";

/** Distinct drapes with real folded hems; a rain cape is not the same shell as a shoulder wrap. */
export function appendAvatarMantle(parts: Mesh[], { outerwear, outerDye }: Wardrobe, accent: string) {
    if (!outerwear) return;
    const rain = outerwear === 1, shawl = outerwear === 2;
    const fabric = wardrobe.outerDye[outerDye]?.color || ["", "#576c59", "#ad757a", "#465d76"][outerwear]!;
    const tone = rgb(fabric);
    const at = (t: number, around: number, ease = 0): Vec3 => {
        const gap = (shawl ? .26 : .10) * (1 - t) ** 1.4 + (rain ? .049 : .091) * t;
        const angle = gap + (Math.PI * 2 - 2 * gap) * around;
        const forward = Math.max(0, Math.cos(angle)), rear = Math.max(0, -Math.cos(angle));
        const shoulder = smooth(.29, .96, t);
        const edge = (1 - t) ** 2;
        const rx = .117 + (1 - shoulder) * (shawl ? .296 : .367) + .064 * Math.sin(t * Math.PI);
        const rz = .112 + (1 - shoulder) * (shawl ? .176 : .208);
        const fold = Math.cos(angle * (shawl ? 5 : 7) + t * .82) * edge * (rain ? .028 : .022);
        const hem = shawl ? 2.11 + .15 * forward + .095 * Math.sin(angle + .7)
            : (rain ? 1.64 : 1.90) + (rain ? .37 : .24) * forward - .14 * rear;
        const y = hem + (2.69 - hem) * t + fold * .54;
        // Clear the fitted shoulder. Keep the edging on the same curve.
        const room = Math.sqrt(smooth(2.74, 2.34, y));
        const width = Math.max(rx, .173 + .302 * room);
        const depth = Math.max(rz, .142 + .235 * room);
        return [Math.sin(angle) * (width + fold + ease), y, Math.cos(angle) * (depth + fold + ease) - .017];
    };
    const mesh: MeshDraft = { color: fabric, vertices: [], faces: [], vertexColors: [] };
    const rows = 16, columns = 40;
    for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
        const t = row / rows, u = column / columns;
        const angle = u * Math.PI * 2;
        mesh.vertices.push(at(t, u));
        const fold = Math.sin(angle * (shawl ? 5 : 7) + t * .82) * (1 - t) * .081;
        const sun = .80 + .17 * Math.max(0, Math.cos(angle) - Math.sin(angle) * .44);
        const weave = shawl ? .026 * Math.cos(row * 2.6 - column * 1.94) : 0;
        const shade = sun + fold + weave;
        mesh.vertexColors!.push([tone[0] * shade, tone[1] * shade, tone[2] * shade]);
        if (!row || !column) continue;
        const d = mesh.vertices.length - 1, c = d - 1, b = d - columns - 1, a = b - 1;
        mesh.faces.push([a, b, c], [b, d, c]);
    }
    // The hem is open. Give it an inside surface so the facing stays attached in low views.
    const lining = packMesh({ ...mesh, faces: mesh.faces.map(([a, b, c]) => [a, c, b]),
        vertices: mesh.vertices.map(([x, y, z]) => [x * .985, y, z * .985]) });
    parts.push(smoothNormals(lining));
    parts.push(smoothNormals(packMesh(mesh)));
    const seam = tint(fabric, rain ? .62 : .79);
    const path = (fn: (u: number) => Vec3, points = 18) => Array.from({ length: points + 1 }, (_, i) => fn(i / points));
    parts.push(thread(seam, path((u) => at(.015, u, .012), 40), rain ? .007 : .010));
    for (const side of [0, 1]) {
        parts.push(thread(seam, path((t) => at(t, side, .009)), .008));
        parts.push(thread(tint(fabric, 1.25), path((t) => at(.18 + t * .79, side === 0 ? .24 - .082 * t : .75 + .078 * t, .008)), .004));
    }
    const [, y, z] = at(shawl ? .66 : .76, 0, .026);
    parts.push(thread(tint(fabric, .55), [[-.061, y + .010, z], [0, y - .008, z + .019], [.061, y + .010, z]], .013));
    parts.push(ellipsoid([accent, [0, y - .005, z + .027], [.025, .021, .011]], { rings: 5, sides: 12 }));
}
