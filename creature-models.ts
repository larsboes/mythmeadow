export type Vec3 = readonly [number, number, number];
export type Mesh = { color: string; vertices: Vec3[]; faces: [number, number, number][] };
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

function ellipsoid([color, center, radii, pitch = 0]: Part): Mesh {
    const rings = 6;
    const sides = 10;
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    const sin = Math.sin(pitch);
    const cos = Math.cos(pitch);
    const vertex = (x: number, y: number, z: number) => {
        vertices.push([center[0] + x, center[1] + y * cos - z * sin, center[2] + y * sin + z * cos]);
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
    return { color, vertices, faces };
}

export const creatures = {
    rillkin: rillkin.map(ellipsoid),
    reedwake: reedwake.map(ellipsoid),
    rainmantle: rainmantle.map(ellipsoid),
};

export function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
    const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
    const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
    const length = Math.hypot(nx, ny, nz);
    return [nx / length, ny / length, nz / length];
}
