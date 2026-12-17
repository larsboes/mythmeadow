import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { ellipsoid, packMesh, rgb, rings, smooth, smoothNormals, thread, tint, type Mesh, type MeshDraft, type Ring, type Vec3 } from "../mesh";

/** Distinct drapes with real folded hems; a rain cape is not the same shell as a shoulder wrap. */
export function appendAvatarMantle(parts: Mesh[], { outerwear, outerDye }: Wardrobe, accent: string, fitted = false) {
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
        // The fitted shoulder sits above the illustrated one. Keep the edging on the same curve.
        const room = Math.sqrt(smooth(2.74, 2.34, y));
        const width = fitted ? Math.max(rx, .173 + .302 * room) : rx;
        const depth = fitted ? Math.max(rz, .142 + .235 * room) : rz;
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
    if (fitted) {
        const lining = packMesh({ ...mesh, faces: mesh.faces.map(([a, b, c]) => [a, c, b]),
            vertices: mesh.vertices.map(([x, y, z]) => [x * .985, y, z * .985]) });
        parts.push(smoothNormals(lining));
    }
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

/** Tailor a worn linen shirt, a quilted vest, or a bib with straps and work pocket. */
export function appendAvatarFieldwear(parts: Mesh[], style: Wardrobe, coat: string, accent: string) {
    if (style.top < 15) return;
    const bib = style.top === 17, vest = style.top === 16;
    const cloth = bib ? (wardrobe.coat[style.coat]?.color || "#4e6779") : coat;
    const shirt = bib ? "#b5ab88" : cloth;
    const hem = bib ? 1.64 : vest ? 1.73 : 1.66;
    const yarn = tint(cloth, .73), trim = tint(cloth, 1.22);
    const ring = (tint: string, profile: Ring[]) => parts.push(rings(tint, profile, 28));
    const line = (tint: string, points: Vec3[], width = .006) => parts.push(thread(tint, points, width));
    const profile: Ring[] = [[hem, .292, .208, .010], [hem + .052, .308, .217, .009], [1.94, .289, .233, .008],
        [2.11, .283, .227, .009], [2.26, .303, .222, .007], [2.46, vest ? .287 : .323, .206, -.004],
        [2.57, .237, .161, -.002], [2.65, .125, .124, -.010]];
    ring(shirt, profile);
    ring(tint(shirt, .72), [[hem, .293, .209, .011], [hem + .032, .303, .216, .010]]);
    ring(tint(shirt, .82), [[2.60, .174, .140], [2.66, .124, .125, -.008], [2.675, .116, .117, -.009]]);
    if (bib) {
        ring(cloth, [[1.57, .271, .208, .007], [1.68, .289, .218, .011], [1.89, .293, .234, .010], [1.94, .289, .236, .010]]);
        const cover = packMesh({ color: cloth, vertices: [[-.226, 1.893, .170], [-.142, 2.34, .217], [.142, 2.34, .217],
            [.226, 1.893, .170], [0, 2.09, .253], [0, 2.34, .243], [0, 1.89, .257]],
        faces: [[0, 4, 1], [1, 4, 5], [5, 4, 2], [4, 3, 2], [0, 6, 4], [4, 6, 3]] });
        parts.push(cover);
        for (const sign of [-1, 1]) {
            line(cloth, [[sign * .131, 2.25, .238], [sign * .17, 2.48, .196], [sign * .194, 2.60, .086],
                [sign * .180, 2.51, -.162], [sign * .135, 2.36, -.218], [-sign * .14, 1.92, -.230]], .034);
            line(trim, [[sign * .145, 2.29, .242], [sign * .185, 2.49, .198], [sign * .205, 2.57, .124]], .004);
            parts.push(ellipsoid([accent, [sign * .131, 2.293, .253], [.019, .020, .009]], { rings: 5, sides: 12 }));
        }
        line(trim, [[-.122, 2.208, .239], [-.103, 2.064, .245], [0, 2.044, .262], [.103, 2.064, .245], [.122, 2.208, .239]], .006);
        line(yarn, [[-.122, 2.208, .241], [0, 2.204, .256], [.122, 2.208, .241]], .009);
        return;
    }
    line(yarn, [[0, hem + .014, .224], [0, 1.96, .249], [0, 2.28, .240], [0, 2.58, .168]], vest ? .012 : .008);
    if (vest) {
        for (const sign of [-1, 1]) {
            line(trim, [[sign * .13, 2.62, .123], [sign * .24, 2.54, .111], [sign * .28, 2.39, .096], [sign * .291, 2.17, .088]], .010);
            for (const y of [1.83, 1.94, 2.05, 2.16, 2.27, 2.38]) {
                line(yarn, [[sign * .020, y, .245 - Math.max(0, y - 2.08) * .10], [sign * .13, y - .032, .216],
                    [sign * .245, y - .065, .147], [sign * .29, y - .071, .061]], .005);
            }
        }
    } else {
        line(trim, [[-.208, 2.28, .178], [-.195, 2.15, .19], [-.097, 2.14, .231], [-.084, 2.29, .229]], .005);
        line(yarn, [[-.216, 2.31, .177], [-.147, 2.29, .209], [-.079, 2.307, .235]], .008);
    }
    for (const y of [1.84, 2.03, 2.21, 2.38]) {
        parts.push(ellipsoid([accent, [.021, y, .242 - Math.max(0, y - 2.11) * .08], [.012, .012, .006]], { rings: 5, sides: 10 }));
    }
}
