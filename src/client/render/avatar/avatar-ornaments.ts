import { ellipsoid, packMesh, smoothNormals, thread, tint, type Mesh, type Triangle, type Vec3 } from "../mesh";
import type { RigMesh } from "./avatar-rig";

const GOLD = "#e6c16c";
const GOLD_LIGHT = "#f5dc93";
const GOLD_DEEP = "#b88c3e";
const PEARL = "#f4ecd8";

/** Point and outward normal of a clip on the finished hairstyle. */
export type Temple = { origin: Vec3; normal: Vec3 };
type Frame = {
    at: (x: number, y: number, z: number) => Vec3;
    bead: (color: string, p: Vec3, radii: Vec3) => RigMesh;
    wire: (color: string, pts: Vec3[], radius: number) => RigMesh;
    shell: (color: string, center: Vec3, rim: Vec3[], lift: number, back?: number) => RigMesh;
};

function unit([x, y, z]: Vec3): Vec3 {
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function bind(mesh: Mesh): RigMesh {
    return { ...mesh, binding: "body" };
}

function templeFrame(side: -1 | 1, anchor?: Temple): Frame {
    // The Blender styles share a crown. Illustrated styles supply a measured anchor.
    const origin: Vec3 = anchor?.origin ?? [side * .144, 2.98, .121];
    const n = unit(anchor?.normal ?? [side * .62, .26, .74]);
    const r = unit(cross([-side * .18, 1, -.10], n));
    const v = cross(n, r);
    const at = (x: number, y: number, z: number): Vec3 => [
        origin[0] + x * r[0] + y * v[0] + z * n[0],
        origin[1] + x * r[1] + y * v[1] + z * n[1],
        origin[2] + x * r[2] + y * v[2] + z * n[2],
    ];
    return {
        at,
        bead: (color, [x, y, z], radii) => bind(ellipsoid([color, at(x, y, z), radii], { rings: 5, sides: 8 })),
        wire: (color, pts, radius) => bind(thread(color, pts.map(([x, y, z]) => at(x, y, z)), radius)),
        shell: (color, [cx, cy, cz], rim, lift, back = .0025) => {
            const vertices: Vec3[] = [at(cx, cy, cz + lift), at(cx, cy, cz - back), ...rim.map(([x, y, z]) => at(x, y, z))];
            const faces: Triangle[] = [];
            for (let i = 0; i < rim.length; i++) {
                const next = (i + 1) % rim.length;
                faces.push([0, 2 + i, 2 + next], [1, 2 + next, 2 + i]);
            }
            return bind(smoothNormals(packMesh({ color, vertices, faces })));
        },
    };
}

function rot2(x: number, y: number, angle: number): readonly [number, number] {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [x * c - y * s, x * s + y * c];
}

function butterfly(f: Frame, color: string, side: -1 | 1): RigMesh[] {
    const parts: RigMesh[] = [];
    const tilt = side * .22;
    const pt = (x: number, y: number, z: number): Vec3 => {
        const [rx, ry] = rot2(x, y, tilt);
        return [rx, ry, z];
    };
    const wing = (
        pigment: string,
        sign: -1 | 1,
        pts: readonly (readonly [number, number, number])[],
        center: readonly [number, number, number],
        lift: number,
    ) => {
        const mapped = pts.map(([x, y, z]) => pt(sign * x, y, z));
        if (sign < 0) mapped.reverse();
        parts.push(f.shell(pigment, pt(sign * center[0], center[1], center[2]), mapped, lift, .002));
    };

    const fore: readonly (readonly [number, number, number])[] = [
        [.004, .004, .004], [.018, .002, .012], [.040, .010, .022], [.048, .025, .027],
        [.040, .039, .024], [.022, .036, .016], [.007, .019, .008],
    ];
    const spot: readonly (readonly [number, number, number])[] = [
        [.015, .012, .014], [.033, .017, .023], [.036, .028, .025], [.024, .030, .020],
    ];
    const hind: readonly (readonly [number, number, number])[] = [
        [.004, -.002, .003], [.014, -.024, .011], [.030, -.026, .018], [.035, -.011, .019], [.020, .001, .012],
    ];
    for (const sign of [-1, 1] as const) {
        wing(color, sign, fore, [.024, .019, .017], .004);
        wing(tint(color, 1.24), sign, spot, [.026, .022, .022], .0025);
        wing(tint(color, .82), sign, hind, [.019, -.013, .012], .0035);
        parts.push(
            f.bead(GOLD_LIGHT, pt(sign * .027, .023, .025), [.0035, .0035, .0025]),
            f.wire(GOLD, [pt(sign * .003, .014, .007), pt(sign * .010, .027, .012), pt(sign * .017, .036, .015)], .0015),
            f.bead(GOLD_LIGHT, pt(sign * .018, .037, .015), [.0024, .0024, .0024]),
        );
    }
    parts.push(
        f.bead("#5c4330", pt(0, .006, .006), [.0052, .012, .0055]),
        f.bead(GOLD_DEEP, pt(0, -.012, .005), [.004, .011, .0042]),
        f.bead(GOLD, pt(0, .015, .007), [.0045, .0045, .0045]),
    );
    return parts;
}

function wildflower(f: Frame, color: string, side: -1 | 1): RigMesh[] {
    const parts: RigMesh[] = [];
    const petalRim = (angle: number, len: number, width: number, zBase: number): [Vec3, Vec3[]] => {
        const shape: readonly (readonly [number, number, number])[] = [
            [0, .005, zBase], [width * .68, len * .34, zBase + .005], [width, len * .70, zBase + .007],
            [width * .48, len * .96, zBase + .005], [0, len, zBase + .004],
            [-width * .48, len * .96, zBase + .005], [-width, len * .70, zBase + .007], [-width * .68, len * .34, zBase + .005],
        ];
        const map = ([x, y, z]: readonly [number, number, number]): Vec3 => {
            const [rx, ry] = rot2(x, y, angle);
            return [rx, ry, z];
        };
        return [map([0, len * .54, zBase + .006]), shape.map(map)];
    };

    for (const [angle, shade] of [[side * 2.25, "#637b52"], [side * 2.82, "#4f6641"]] as const) {
        const [center, rim] = petalRim(angle, .046, .013, -.002);
        parts.push(f.shell(shade, center, rim, .003, .002));
    }
    for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5 + side * .25;
        const [center, rim] = petalRim(angle, .041, .017, .003 + (i % 2) * .002);
        parts.push(f.shell(i % 2 === 0 ? color : tint(color, 1.12), center, rim, .0045, .0025));
    }
    parts.push(f.bead(GOLD_DEEP, [0, 0, .011], [.0105, .0105, .0075]));
    for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        parts.push(f.bead(GOLD_LIGHT, [Math.cos(a) * .0085, Math.sin(a) * .0085, .015], [.003, .003, .0026]));
    }
    return parts;
}

function ribbonBow(f: Frame, color: string, side: -1 | 1): RigMesh[] {
    const parts: RigMesh[] = [];
    const tilt = -side * .16;
    const pt = (x: number, y: number, z: number): Vec3 => {
        const [rx, ry] = rot2(x, y, tilt);
        return [rx, ry, z];
    };
    const loopPts: readonly (readonly [number, number, number])[] = [
        [.005, -.004, .006], [.026, -.016, .011], [.045, -.011, .007],
        [.048, .006, .005], [.037, .020, .009], [.018, .016, .010], [.005, .006, .006],
    ];
    for (const sign of [-1, 1] as const) {
        const mapped = loopPts.map(([x, y, z]) => pt(sign * x, y, z));
        if (sign < 0) mapped.reverse();
        parts.push(
            f.shell(color, pt(sign * .027, .003, .012), mapped, .0075, .003),
            f.wire(tint(color, .68), [pt(sign * .008, .001, .012), pt(sign * .028, .002, .016), pt(sign * .040, .002, .011)], .0022),
            f.wire(GOLD, [pt(sign * .014, .014, .013), pt(sign * .034, .017, .012), pt(sign * .044, .006, .008)], .0014),
        );
    }
    const tails: readonly [number, number, string][] = [[-1, .052, tint(color, .86)], [1, .058, color]];
    for (const [sign, len, shade] of tails) {
        const tail: readonly (readonly [number, number, number])[] = [
            [sign * .003, -.004, .005], [sign * .013, -.006, .007], [sign * .024, -len * .58, .008],
            [sign * .031, -len, .004], [sign * .019, -len * .86, .005], [sign * .011, -len * .98, .003], [sign * .008, -len * .52, .007],
        ];
        const mapped = tail.map(([x, y, z]) => pt(x, y, z));
        if (sign > 0) mapped.reverse();
        parts.push(
            f.shell(shade, pt(sign * .016, -len * .46, .008), mapped, .0035, .002),
            f.wire(GOLD, [pt(sign * .014, -.010, .009), pt(sign * .024, -len * .55, .010), pt(sign * .029, -len * .94, .006)], .0013),
        );
    }
    parts.push(
        f.bead(tint(color, .84), pt(0, .001, .012), [.010, .0115, .0085]),
        f.wire(GOLD_LIGHT, [pt(-.006, -.009, .016), pt(0, .001, .020), pt(.006, .010, .016)], .0018),
    );
    return parts;
}

function decorativePin(f: Frame, color: string, side: -1 | 1): RigMesh[] {
    const parts: RigMesh[] = [];
    const tilt = -side * .28;
    const pt = (x: number, y: number, z: number): Vec3 => {
        const [rx, ry] = rot2(x, y, tilt);
        return [rx, ry, z];
    };
    const bar = [-.040, -.022, 0, .022, .040].map((x) => pt(x, .005 * Math.cos(x * 38), .006 + .004 * Math.cos(x * 28)));
    parts.push(
        f.wire(GOLD, bar, .0034),
        f.wire(GOLD_DEEP, [-.036, -.016, .016, .036].map((x) => pt(x, -.006 + .004 * Math.cos(x * 40), .004)), .002),
        f.bead(GOLD_DEEP, pt(0, .004, .010), [.015, .012, .0055]),
        f.bead(color, pt(0, .004, .013), [.0115, .009, .006]),
        f.bead(tint(color, 1.3), pt(-side * .003, .006, .0175), [.0045, .0035, .0025]),
    );
    for (const sign of [-1, 1] as const) {
        parts.push(
            f.bead(GOLD, pt(sign * .020, .004, .010), [.007, .006, .0045]),
            f.bead(tint(color, 1.15), pt(sign * .020, .004, .0125), [.005, .0042, .0035]),
            f.bead(PEARL, pt(sign * .033, .002, .009), [.0048, .0048, .0042]),
            f.bead(GOLD_LIGHT, pt(sign * .042, 0, .007), [.0032, .0032, .003]),
        );
    }
    // Petite teardrop charm hanging beneath the outer tip.
    const ox = side * .030;
    parts.push(
        f.wire(GOLD, [pt(ox, -.001, .008), pt(ox, -.011, .009)], .0014),
        f.bead(GOLD_LIGHT, pt(ox, -.016, .009), [.004, .0065, .0038]),
    );
    return parts;
}

/** Build an illustrated upper-temple hair ornament bound to the head. */
export function hairOrnament(kind: number, color: string, side: -1 | 1, anchor?: Temple): RigMesh[] {
    const make = [butterfly, wildflower, ribbonBow, decorativePin][kind - 1];
    if (!make) return [];
    const frame = templeFrame(side, anchor);
    const comb = frame.wire(GOLD_DEEP, [[-.011, 0, -.031], [0, 0, .003], [.011, 0, -.031]], .003);
    return [comb, ...make(frame, color, side)];
}
