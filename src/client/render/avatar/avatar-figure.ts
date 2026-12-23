/**
 * The figure field of the modular characters (#32): one garment, many figures.
 *
 * A port of `shape_figure` in scripts/character/figure.py. Garments export at the neutral figure, and assembly
 * moves every vertex of a shaped part by this field with the wearer's settings. The field is a function of the
 * rest position, the part's Blender binding and the settings, so every layer moves alike and keeps its stacking.
 * Normals turn with the field's Jacobian, as Blender's normals follow the shaped mesh.
 */
import type { Vec3 } from "../mesh";

/** The recipe settings that only feed the figure field. Zero everywhere is the neutral figure. */
type Figure = {
    readonly hourglass: number; readonly bust: number; readonly seat: number; readonly build: number;
    readonly chest: number; readonly trunk_width: number; readonly soft_contours: boolean;
};

/** The figure settings of a recipe's `shape`; missing settings are zero, as in figure.py's Look. */
export function figureOf(shape: Readonly<Record<string, unknown>>): Figure {
    const value = (key: keyof Figure) => typeof shape[key] === "number" ? shape[key] as number : 0;
    return { hourglass: value("hourglass"), bust: value("bust"), seat: value("seat"), build: value("build"),
        chest: value("chest"), trunk_width: value("trunk_width"), soft_contours: shape.soft_contours === true };
}

// Bindings that hang off the torso column and keep their own line (figure.py UNSHAPED).
const unshaped = new Set(["arm", "sleeves", "studs", "hair", "tresses", "waves", "shaft", "boot", "hat", "pins", "holster", "pouch"]);
// Leg layers take only the seat (figure.py SEAT_ONLY).
const seatOnly = new Set(["leg", "stocking"]);

const bell = (y: number, center: number, width: number) => Math.exp(-(((y - center) / width) ** 2));
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const side = (z: number, sign: number) => clamp((sign * z + .01) / .07);

function bust(soft: boolean, x: number, y: number) {
    if (soft) {
        const dy = y - 2.393;
        const height = Math.exp(-((dy / (dy > 0 ? .126 : .094)) ** 2));
        const fullness = .46 + .54 * Math.exp(-(((Math.abs(x) - .080) / .078) ** 2));
        return height * fullness * Math.max(0, 1 - (x / .205) ** 2) ** 1.5;
    }
    const dy = y - 2.405;
    const height = Math.exp(-((dy / (dy > 0 ? .095 : .058)) ** 2));
    const lobes = .15 + .85 * Math.exp(-(((Math.abs(x) - .082) / .056) ** 2));
    return height * lobes * Math.max(0, 1 - (x / .19) ** 2);
}

function chestPlate(x: number, y: number) {
    const dy = y - 2.43;
    return Math.exp(-((dy / (dy > 0 ? .125 : .095)) ** 2)) * Math.max(0, 1 - (x / .2) ** 4);
}

/** True when the field moves nothing, as `shape_figure` returns early. */
const isNeutral = (f: Figure) => !(f.hourglass || f.bust || f.seat || f.build || f.chest || f.trunk_width);

/** Move one rest point (game space: X across, Y up, Z forward) of a part with this Blender binding. */
export function figurePoint([px, py, pz]: Vec3, binding: string, f: Figure): Vec3 {
    if (isNeutral(f)) return [px, py, pz];
    if (f.build && binding === "sleeves") {
        // Round the outer deltoid. In figure.py's Blender axes, y is -Z and z is Y.
        const lateral = clamp((Math.abs(px) - .227) / .086);
        const cap = f.build * lateral * bell(py, 2.487, .153), arm = f.build * lateral * bell(py, 2.361, .134);
        return [px * (1 + .096 * cap + .034 * arm), py + .005 * cap, pz * (1 + .091 * cap + .045 * arm)];
    }
    if (unshaped.has(binding)) return [px, py, pz];
    let x = px, z = pz;
    const y = py;
    const reach = clamp((.31 - Math.abs(x)) / .05);
    if (!reach) return [px, py, pz];
    const [waistSpan, hipCenter, hipSpan] = f.soft_contours ? [.128, 1.82, .155] : [.085, 1.92, .09];
    if (!seatOnly.has(binding)) {
        const waist = bell(y, 2.15, waistSpan), hips = bell(y, hipCenter, hipSpan);
        let sx = 1 - f.hourglass * (.11 * waist - .05 * hips) * reach;
        const sz = 1 - f.hourglass * (.06 * waist - .03 * hips) * reach;
        sx *= 1 + f.build * (.105 * bell(y, 2.422, .19) - .007 * bell(y, 2.08, .14) - .072 * bell(y, 1.9, .1)) * reach;
        x *= sx;
        z = (z - .005) * sz + .005;
        z += f.bust * .026 * bust(f.soft_contours, x, y) * side(z, 1) * reach;
        z += f.chest * .018 * chestPlate(x, y) * side(z, 1) * reach;
        z -= f.build * .012 * bell(y, 2.42, .1) * side(z, -1) * reach;
    } else {
        x *= 1 - f.build * .072 * bell(y, 1.9, .1) * clamp((y - 1.72) / .1) * reach;
    }
    if (f.trunk_width) {
        const girth = f.trunk_width * bell(y, 2.104, .29) * reach * clamp((y - 1.72) / .12);
        x *= 1 + girth;
        z *= 1 + .72 * girth;
    }
    const seat = f.soft_contours
        ? bell(y, 1.725, .148) * (.66 + .34 * bell(Math.abs(x), .103, .080)) * Math.max(0, 1 - (x / .295) ** 4)
        : bell(y, 1.80, .085) * Math.max(0, 1 - (x / .21) ** 2);
    z -= f.seat * .024 * seat * side(z, -1) * reach;
    return [x, y, z];
}

/** Turn a rest normal by the field's Jacobian at the point (inverse transpose, by central differences). */
export function figureNormal(point: Vec3, normal: Vec3, binding: string, f: Figure): Vec3 {
    if (isNeutral(f)) return normal;
    const h = 1e-4;
    const column = (axis: 0 | 1 | 2) => {
        const a: [number, number, number] = [...point], b: [number, number, number] = [...point];
        a[axis] -= h; b[axis] += h;
        const pa = figurePoint(a, binding, f), pb = figurePoint(b, binding, f);
        return [0, 1, 2].map(i => (pb[i]! - pa[i]!) / (2 * h));
    };
    const [c0, c1, c2] = [column(0), column(1), column(2)];
    // J has columns c0..c2. The normal maps by cofactor(J) = det(J) J^-T, whose rows are the column cross products.
    const cross = (u: number[], v: number[]) => [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const r0 = cross(c1, c2), r1 = cross(c2, c0), r2 = cross(c0, c1);
    const n = [0, 1, 2].map(i => r0[i]! * normal[0] + r1[i]! * normal[1] + r2[i]! * normal[2]);
    const length = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    return [n[0]! / length, n[1]! / length, n[2]! / length];
}
