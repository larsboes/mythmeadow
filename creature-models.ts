export type Vec3 = readonly [number, number, number];
export type Mesh = { color: string; vertices: Vec3[]; normals?: Vec3[]; vertexColors?: Vec3[]; paintMasks?: Vec3[]; textureVertices?: Vec3[]; textureWeights?: number[]; faces: [number, number, number][] };
type Part = readonly [color: string, center: Vec3, radii: Vec3, pitch?: number];

const rillkin: Part[] = [
    ["#3d8a8b", [0, .53, .03], [.48, .46, .62]],
    ["#c2d9a7", [.07, .42, .50], [.32, .29, .22]],
    ["#579f97", [0, .96, .37], [.42, .33, .38]],
    ["#2f6d72", [-.32, .15, .28], [.20, .14, .24]],
    ["#2f6d72", [.32, .15, .28], [.20, .14, .24]],
    ["#81b6a4", [-.32, 1.20, .32], [.15, .25, .11], .30],
    ["#81b6a4", [.32, 1.20, .32], [.15, .25, .11], .30],
    ["#317c82", [-.07, .39, -.55], [.22, .16, .51], -.18],
    ["#143739", [-.19, 1.00, .68], [.066, .075, .057]],
    ["#143739", [.19, 1.00, .68], [.066, .075, .057]],
    ["#edeaab", [.055, .89, .73], [.11, .055, .06]],
];

const reedwake: Part[] = [
    ["#688753", [0, .82, 0], [.43, .44, .74]],
    ["#9cb886", [0, .79, .46], [.28, .30, .34]],
    ["#7fa569", [0, 1.20, .37], [.34, .32, .42]],
    ["#435c44", [-.34, .36, .32], [.13, .40, .11], -.16],
    ["#435c44", [.34, .36, .32], [.13, .40, .11], -.16],
    ["#537c50", [-.37, .1, .42], [.24, .11, .31]],
    ["#537c50", [.37, .1, .42], [.24, .11, .31]],
    ["#789254", [0, .66, -.61], [.19, .20, .55], .35],
    ["#a8ae60", [-.21, 1.60, .20], [.11, .48, .15], -.40],
    ["#cad07b", [.08, 1.71, .14], [.10, .43, .17], -.23],
    ["#74904b", [.30, 1.54, .18], [.11, .37, .12], -.48],
    ["#193a31", [-.15, 1.24, .73], [.066, .075, .06]],
    ["#193a31", [.15, 1.24, .73], [.066, .075, .06]],
];

const rainmantle: Part[] = [
    ["#576e9d", [0, .65, -.05], [.7, .51, .82]],
    ["#82b7c2", [0, .87, -.12], [.59, .45, .72]],
    ["#bcd8d1", [0, .45, .55], [.4, .31, .30]],
    ["#8598ba", [0, 1.04, .51], [.4, .36, .39]],
    ["#425782", [-.51, .18, .23], [.21, .18, .29]],
    ["#425782", [.51, .18, .23], [.21, .18, .29]],
    ["#405982", [-.46, .20, -.48], [.20, .18, .27]],
    ["#405982", [.46, .20, -.48], [.20, .18, .27]],
    ["#97c9cf", [-.25, 1.35, .33], [.19, .46, .21], -.42],
    ["#59a1bf", [.05, 1.46, .32], [.20, .57, .21], -.36],
    ["#adcdda", [.27, 1.34, .32], [.15, .38, .19], -.51],
    ["#2a3654", [-.19, 1.05, .84], [.071, .076, .063]],
    ["#2a3654", [.19, 1.05, .84], [.071, .076, .063]],
];

const mosskip: Part[] = [
    ["#658e5f", [0, .40, 0], [.55, .38, .60]],
    ["#a9c188", [0, .32, .38], [.37, .27, .30]],
    ["#82a66b", [0, .66, .39], [.43, .28, .34]],
    ["#477653", [-.40, .15, .34], [.25, .13, .25]],
    ["#477653", [.40, .15, .34], [.25, .13, .25]],
    ["#487a56", [0, .68, -.29], [.38, .20, .42]],
    ["#cfba64", [-.15, .91, -.04], [.14, .29, .12], .50],
    ["#91a854", [.15, .93, -.05], [.13, .32, .12], -.49],
    ["#253c31", [-.19, .71, .67], [.068, .079, .061]],
    ["#253c31", [.19, .71, .67], [.068, .079, .061]],
    ["#efd393", [.04, .57, .69], [.09, .039, .049]],
];

const glowmoth: Part[] = [
    ["#bfa56f", [0, .78, 0], [.25, .34, .48]],
    ["#ead18d", [0, .88, .33], [.27, .25, .24]],
    ["#d1ad63", [0, .69, -.36], [.17, .18, .28]],
    ["#e8cc77", [-.52, .86, -.08], [.48, .10, .44], -.28],
    ["#f1da89", [.52, .86, -.08], [.48, .10, .44], -.28],
    ["#b28467", [-.43, .70, -.36], [.33, .085, .37], -.29],
    ["#c39469", [.43, .70, -.36], [.33, .085, .37], -.29],
    ["#896b46", [-.14, 1.08, .36], [.06, .25, .05], .35],
    ["#896b46", [.14, 1.08, .36], [.06, .25, .05], .35],
    ["#38332e", [-.12, .92, .53], [.06, .065, .052]],
    ["#38332e", [.12, .92, .53], [.06, .065, .052]],
];

const cindernewt: Part[] = [
    ["#995744", [0, .48, .04], [.37, .32, .68]],
    ["#dd8f66", [0, .63, .43], [.38, .27, .41]],
    ["#efb98a", [0, .42, .49], [.25, .18, .30]],
    ["#883f40", [0, .39, -.62], [.18, .17, .57], -.24],
    ["#a25448", [-.33, .19, .31], [.18, .16, .22]],
    ["#a25448", [.33, .19, .31], [.18, .16, .22]],
    ["#a25448", [-.32, .18, -.24], [.16, .15, .21]],
    ["#a25448", [.32, .18, -.24], [.16, .15, .21]],
    ["#ebae67", [0, .82, .24], [.13, .29, .12], -.35],
    ["#d77f55", [0, .78, -.01], [.12, .25, .12], -.43],
    ["#472d31", [-.18, .67, .78], [.063, .069, .06]],
    ["#472d31", [.18, .67, .78], [.063, .069, .06]],
];

export function ellipsoid(
    [color, center, radii, pitch = 0]: Part,
    detail?: { rings: number; sides: number },
): Mesh {
    const rings = detail?.rings ?? 6;
    const sides = detail?.sides ?? 10;
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    const normals: Vec3[] | undefined = detail ? [] : undefined;
    const sin = Math.sin(pitch);
    const cos = Math.cos(pitch);
    const vertex = (x: number, y: number, z: number) => {
        vertices.push([center[0] + x, center[1] + y * cos - z * sin, center[2] + y * sin + z * cos]);
        if (normals) {
            const nx = x / (radii[0] ** 2), ny = y / (radii[1] ** 2), nz = z / (radii[2] ** 2);
            const length = Math.hypot(nx, ny, nz);
            normals.push([nx / length, (ny * cos - nz * sin) / length, (ny * sin + nz * cos) / length]);
        }
    };
    vertex(0, radii[1], 0);
    for (let ring = 1; ring < rings; ring++) {
        const polar = ring * Math.PI / rings;
        for (let side = 0; side < sides; side++) {
            const azimuth = side * 2 * Math.PI / sides;
            vertex(
                radii[0] * Math.sin(polar) * Math.cos(azimuth),
                radii[1] * Math.cos(polar),
                radii[2] * Math.sin(polar) * Math.sin(azimuth),
            );
        }
    }
    const bottom = vertices.length;
    vertex(0, -radii[1], 0);
    for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        faces.push([0, next + 1, side + 1]);
        for (let ring = 0; ring < rings - 2; ring++) {
            const near = 1 + ring * sides;
            const far = near + sides;
            faces.push([near + side, near + next, far + side], [near + next, far + next, far + side]);
        }
        const last = bottom - sides;
        faces.push([last + side, last + next, bottom]);
    }
    return normals ? { color, vertices, faces, normals } : { color, vertices, faces };
}

export const creatures = {
    rillkin: rillkin.map((part) => ellipsoid(part)),
    reedwake: reedwake.map((part) => ellipsoid(part)),
    rainmantle: rainmantle.map((part) => ellipsoid(part)),
    mosskip: mosskip.map((part) => ellipsoid(part)),
    glowmoth: glowmoth.map((part) => ellipsoid(part)),
    cindernewt: cindernewt.map((part) => ellipsoid(part)),
};

export function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
    const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
    const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
    const length = Math.hypot(nx, ny, nz);
    return [nx / length, ny / length, nz / length];
}
