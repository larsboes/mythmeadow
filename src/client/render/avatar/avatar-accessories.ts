import { wardrobeFields, type Wardrobe, type WardrobeField } from "../../../domain/characters";
import type { RigMesh } from "./avatar-rig";
import type { ArmBand } from "./avatar-clothing";
import type { AvatarFitting } from "./avatar-hair";
import { ellipsoid, lensRim, rings, thread, type Mesh, type Ring, type Vec3 } from "../mesh";

// Each entry maps a saved choice to a fitting. The older accessory slot can
// also select jewelry, so resolve both spellings before adding any meshes.
type Fittings = Partial<Record<number, "pendant" | "choker" | "drops" | "studs" | "none">>;
const fittings: Partial<Record<WardrobeField, Fittings>> = {
    accessory: { 1: "none", 2: "pendant", 8: "drops", 9: "choker" },
    earrings: { 1: "drops", 2: "studs" },
    neckwear: { 2: "pendant", 3: "choker" },
};

/** Reject overlays cut for the illustrated body, including unsupported neckwear. */
export function fitsMiraStudy(style: Wardrobe): boolean {
    return wardrobeFields.every(field => !style[field] || field === "coat" || field === "hair" || field === "skin" ||
        fittings[field]?.[style[field]] !== undefined);
}

/** Fit separate jewelry to the study's earlobes and open collar, in rest-pose coordinates. */
export function studyJewelry(style: Wardrobe): RigMesh[] {
    const pieces: RigMesh[] = [];
    const bead = (color: string, center: Vec3, radii: Vec3) =>
        pieces.push({ ...ellipsoid([color, center, radii], { rings: 6, sides: 10 }), binding: "body" });
    const cord = (color: string, path: Vec3[], radius: number) =>
        pieces.push({ ...thread(color, path, radius), binding: "body" });
    const accessory = fittings.accessory?.[style.accessory];
    const jewel = fittings.earrings?.[style.earrings] ?? accessory;
    if (jewel === "drops" || jewel === "studs") {
        for (const sign of [-1, 1]) {
            const x = sign * .114;
            bead(jewel === "studs" ? "#f4efe6" : "#e3bc68", [x, 2.846, .041], [.005, .005, .004]);
            if (jewel === "drops") bead("#f4d88c", [x, 2.837, .042], [.004, .006, .004]);
        }
    }
    const neck = fittings.neckwear?.[style.neckwear] ?? accessory;
    if (neck === "pendant") {
        cord("#674029", [[-.069, 2.672, .037], [-.055, 2.656, .069], [-.036, 2.645, .092],
            [0, 2.638, .106], [.036, 2.645, .092], [.055, 2.656, .069], [.069, 2.672, .037]], .0025);
        bead("#edb658", [0, 2.63, .108], [.007, .01, .005]);
    } else if (neck === "choker") {
        const path: Vec3[] = [];
        for (let k = -8; k <= 8; k++) {
            const a = k * .19;
            const point: Vec3 = [Math.sin(a) * .069, 2.678 - .009 * Math.cos(a), .004 + Math.cos(a) * .092];
            path.push(point);
            if (Math.abs(k) <= 4) bead("#f4efe6", point, [.0055, .0055, .0055]);
        }
        cord("#e3bc68", path, .0025);
    }
    return pieces;
}

export function appendAvatarAccessories(
    parts: Mesh[],
    style: Wardrobe,
    fit: AvatarFitting,
    name: string,
    front: (x: number, y: number) => number,
    headDepth: (x: number, y: number) => number,
    armBand: (y: number, sign: -1 | 1) => ArmBand,
) {
    const soft = (color: string, center: Vec3, radii: Vec3) =>
        parts.push(ellipsoid([color, center, radii], { rings: 9, sides: 16 }));
    const fitRing = (color: string, profile: Ring[]) => parts.push(rings(color, profile, 24));
    const line = (color: string, points: Vec3[], width = .006) => parts.push(thread(color, points, width));

    if (style.accessory === 2 || style.neckwear === 2) {
        const neck = fit.neck;
        line("#e3bc68", [[-.11, neck - .01, .088], [-.05, neck - .11, .165], [0, neck - .15, .185],
            [.05, neck - .11, .165], [.11, neck - .01, .088]], .0065);
        soft("#f1cf7c", [0, neck - .16, .190], [.018, .022, .009]);
        line("#e3bc68", [[-.13, neck + .01, .076], [0, neck - .05, .135], [.13, neck + .01, .076]], .005);
    }
    if (style.accessory === 3 || style.bag > 0) {
        line("#c8a35c", [[-.175, 2.49, front(-.175, 2.49)], [-.079, 2.26, front(-.079, 2.26)],
            [.107, 1.99, front(.107, 1.99)], [.256, 1.726, front(.256, 1.726)]], .012);
        fitRing(style.bag === 2 ? "#5c5940" : "#8b3b42", [[1.40, .068, .068, .020, .295], [1.45, .098, .088, .020, .300],
            [1.66, .100, .085, .018, .300], [1.70, .072, .068, .017, .293]]);
        soft("#e6c274", [.301, 1.585, .118], [.022, .018, .010]);
    }
    if (style.accessory === 4 || style.eyewear === 2) {
        const [[lx, ly], [rx, ry]] = fit.eyes;
        const z = Math.max(headDepth(lx, ly), headDepth(rx, ry)) + .021;
        for (const [x, y] of fit.eyes) {
            soft("#492c21", [x, y, z], [.050, .036, .012]);
            soft("#241b1b", [x, y, z + .008], [.040, .027, .008]);
        }
        line("#492c21", [[lx + .04, ly + .005, z + .003], [0, (ly + ry) / 2 + .011, z + .010],
            [rx - .04, ry + .005, z + .003]], .007);
    }
    if (style.accessory === 5 || style.neckwear === 1) {
        const neck = fit.neck;
        const burgundy = "#6d3741";
        fitRing(burgundy, [[neck - .069, .119, .113], [neck - .039, .133, .125],
            [neck + .012, .116, .104], [neck + .032, .100, .095]]);
        line("#a46b71", [[-.086, neck - .032, .096], [0, neck - .042, .127],
            [.075, neck - .029, .101]], .004);
        soft(burgundy, [.038, neck - .049, .121], [.034, .026, .020]);
        fitRing("#59303b", [[neck - .155, .021, .010, .143, .053],
            [neck - .115, .027, .016, .141, .045], [neck - .050, .021, .012, .128, .037]]);
    }
    if (style.accessory === 6 || style.eyewear === 1) {
        const [[lx, ly], [rx, ry]] = fit.eyes;
        const z = Math.max(headDepth(lx, ly), headDepth(rx, ry)) + .021;
        const frame = name === "kit" ? "#a17b54" : "#554239";
        for (const [x, y] of fit.eyes) {
            const rim = lensRim(frame, [0, 0, 0]);
            rim.vertices = rim.vertices.map(([a, b, c]) => [x + a * .70, y + b * .62, z + c * .65]);
            parts.push(rim);
        }
        line(frame, [[lx + .04, ly, z], [0, (ly + ry) / 2 + .009, z + .009], [rx - .04, ry, z]], .006);
    }
    if (style.accessory === 7) {
        const x = -.156, y = 2.31, z = front(x, y);
        soft("#70533b", [x, y, z], [.037, .043, .013]);
        soft("#e6be74", [x, y, z + .009], [.022, .028, .012]);
        soft("#fff2ba", [x, y + .004, z + .021], [.010, .012, .004]);
    }
    if (style.accessory === 8 || style.earrings > 0) {
        for (const sign of [-1, 1]) {
            soft(style.earrings === 2 ? "#f4efe6" : "#e3bc68", [sign * .152, fit.eyes[0][1] - .052, .004], [.013, .016, .011]);
            if (style.earrings !== 2) soft("#f4d88c", [sign * .154, fit.eyes[0][1] - .072, .006], [.010, .014, .009]);
        }
    }
    if (style.accessory === 9 || style.neckwear === 3) {
        const neck = fit.neck + .018;
        line("#e3bc68", [[-.10, neck + .01, .075], [0, neck - .015, .112], [.10, neck + .01, .075]], .0055);
        for (let k = -3; k <= 3; k++) {
            const a = k * .24;
            soft("#f4efe6", [Math.sin(a) * .095, neck - .005, Math.cos(a) * .112], [.009, .009, .009]);
        }
    }
    if (style.accessory === 10) {
        const wrist = armBand(1.89, 1);
        fitRing("#b8c0c8", [[1.87, wrist.rx, wrist.rz, wrist.z, wrist.x], [1.91, wrist.rx, wrist.rz, wrist.z, wrist.x]]);
        soft("#242a34", [wrist.x + wrist.rx * .3, 1.89, wrist.z + wrist.rz + .004], [.018, .022, .010]);
    }
}
