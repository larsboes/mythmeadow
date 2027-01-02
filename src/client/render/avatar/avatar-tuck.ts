/**
 * Tuck a borrowed bottom under the top (#1).
 *
 * A tunic, a knit or a belt lies outside the bottom of its own outfit. It must lie outside a borrowed one too. Around
 * the waist, the nearest such surface limits how far the borrowed bottom reaches. A top that its own outfit tucks in
 * sets no limit, so the borrowed bottom covers it in the same way.
 */
import { mapVec3s, type Mesh } from "../mesh";
import { lower } from "./avatar-bottom";
import type { FittedMesh } from "./avatar-study";

/** The waist zone as a grid of angles around the body by heights. */
const around = 72, floor = 1.5, rows = 36, rise = .02;
/** The bottom stays this far inside the top. */
const clearance = .01;
/** How fast the limit opens away from the top: per unit of height and per angle step. Faster than any skirt flares. */
const openDown = 1.5, openAround = .03;

const column = (x: number, z: number) => Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * around) % around;
const row = (y: number) => Math.floor((y - floor) / rise);

/** Visit the cell and radius of points across every triangle in the zone, closer together than the grid. */
function eachPoint({ vertices: v, faces }: Mesh, visit: (cell: number, radius: number) => void) {
    for (let f = 0; f < faces.length; f += 3) {
        const a = 3 * faces[f]!, b = 3 * faces[f + 1]!, c = 3 * faces[f + 2]!;
        const ay = v[a + 1]!, by = v[b + 1]!, cy = v[c + 1]!;
        if (Math.max(ay, by, cy) < floor || Math.min(ay, by, cy) >= floor + rows * rise) continue;
        const span = Math.max(Math.hypot(v[a]! - v[b]!, ay - by, v[a + 2]! - v[b + 2]!),
            Math.hypot(v[a]! - v[c]!, ay - cy, v[a + 2]! - v[c + 2]!), Math.hypot(v[b]! - v[c]!, by - cy, v[b + 2]! - v[c + 2]!));
        const steps = Math.max(1, Math.ceil(span / (rise / 2)));
        for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
            const s = i / steps, t = j / steps, u = 1 - s - t;
            const h = row(ay * u + by * s + cy * t);
            if (h < 0 || h >= rows) continue;
            const x = v[a]! * u + v[b]! * s + v[c]! * t, z = v[a + 2]! * u + v[b + 2]! * s + v[c + 2]! * t;
            visit(h * around + column(x, z), Math.hypot(x, z));
        }
    }
}

/** How far a borrowed bottom may reach at each cell, given the pieces of the outfit that it replaces the bottom of. */
function waistLimits(outfit: readonly FittedMesh[]) {
    const own = new Float32Array(around * rows), limits = new Float32Array(around * rows).fill(Infinity);
    for (const part of outfit) {
        if (lower.has(part.binding)) eachPoint(part, (cell, radius) => { own[cell] = Math.max(own[cell]!, radius); });
    }
    const top = outfit.filter(part => part.binding === "body"), outer = new Float32Array(around * rows);
    for (const part of top) eachPoint(part, (cell, radius) => { outer[cell] = Math.max(outer[cell]!, radius); });
    // Where the top is the outermost layer, its surface is what reaches the own bottom or beyond.
    for (const part of top) eachPoint(part, (cell, radius) => {
        if (outer[cell]! > own[cell]! && radius > own[cell]! - clearance) limits[cell] = Math.min(limits[cell]!, radius - clearance);
    });
    // Cloth under the top's hem stays under it. Next to the hem there is room for what the outfit's own bottom fills.
    const hem = new Float32Array(around);
    for (const [cell, limit] of limits.entries()) if (limit < Infinity) hem[cell % around] ||= Math.floor(cell / around) + 1;
    // Let the limit open gradually around each covered cell, so the cloth bends instead of stepping.
    for (let pass = 0; pass < rows; pass++) {
        let changed = false;
        for (let cell = 0; cell < limits.length; cell++) {
            const h = Math.floor(cell / around), a = cell % around;
            const next = Math.min(limits[h * around + (a + 1) % around]! + openAround, limits[h * around + (a + around - 1) % around]! + openAround,
                h ? limits[cell - around]! + openDown * rise : Infinity, h < rows - 1 ? limits[cell + around]! + openDown * rise : Infinity);
            if (next < limits[cell]! - 1e-6) { limits[cell] = next; changed = true; }
        }
        if (!changed) break;
    }
    return limits.map((limit, cell) => {
        const low = hem[cell % around]!;
        return low && cell / around >= low - 1 ? limit : Math.max(limit, own[cell]!);
    });
}

/** Limits by the outfit's first piece. They do not depend on the bottom, the dyes or the sliders. */
const measured = new WeakMap<FittedMesh, Float32Array>();

/** Pull the parts of a borrowed bottom inside the top of this outfit. */
export function tuckBottom(outfit: readonly FittedMesh[], bottom: readonly FittedMesh[]): FittedMesh[] {
    const limits = measured.get(outfit[0]!) ?? waistLimits(outfit);
    measured.set(outfit[0]!, limits);
    return bottom.map(part => {
        if (part.binding === "boot") return part;
        let moved = false;
        const vertices = mapVec3s(part.vertices, (x, y, z) => {
            const radius = Math.hypot(x, z), h = (y - floor) / rise - .5;
            if (h <= 0 || h >= rows - 1) return [x, y, z];
            // Blend the four nearest cells, so neighbors move alike.
            const a = (Math.atan2(x, z) / (2 * Math.PI) + 1) * around - .5;
            const h0 = Math.floor(h), a0 = Math.floor(a), s = h - h0, t = a - a0;
            const at = (i: number, j: number) => limits[(h0 + i) * around + (a0 + j) % around]!;
            const limit = (at(0, 0) * (1 - t) + at(0, 1) * t) * (1 - s) + (at(1, 0) * (1 - t) + at(1, 1) * t) * s;
            if (!(radius > limit)) return [x, y, z];
            moved = true;
            return [x * limit / radius, y, z * limit / radius];
        });
        return moved ? { ...part, vertices } : part;
    });
}
