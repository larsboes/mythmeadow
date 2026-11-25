import { characters, defaultWardrobe, wardrobe, type Wardrobe } from "./characters";
import { ellipsoid, type Mesh, type Vec3 } from "./creature-models";

type Ring = readonly [height: number, width: number, depth: number, offsetZ?: number];

function rings(color: string, profile: Ring[], segments = 14): Mesh {
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    for (const [y, width, depth, offsetZ = 0] of profile) {
        for (let step = 0; step < segments; step++) {
            const angle = step * 2 * Math.PI / segments;
            vertices.push([Math.cos(angle) * width, y, offsetZ + Math.sin(angle) * depth]);
        }
    }
    for (let row = 0; row < profile.length - 1; row++) {
        for (let i = 0; i < segments; i++) {
            const a = row * segments + i;
            const b = row * segments + (i + 1) % segments;
            faces.push([a, a + segments, b], [b, a + segments, b + segments]);
        }
    }
    for (let i = 1; i < segments - 1; i++) {
        const top = (profile.length - 1) * segments;
        faces.push([0, i, i + 1], [top, top + i + 1, top + i]);
    }
    return { vertices, faces, color };
}

function hairCap(color: string): Mesh {
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    const segments = 16, rows = 5;
    vertices.push([0, 2.558, .025]);
    for (let row = 1; row <= rows; row++) {
        for (let i = 0; i < segments; i++) {
            const azimuth = i * Math.PI * 2 / segments;
            const front = Math.sin(azimuth);
            const polar = (front > 0 ? 1.24 - front * .25 : 1.49 - front * .54) * row / rows;
            vertices.push([
                Math.cos(azimuth) * Math.sin(polar) * .447,
                2.13 + Math.cos(polar) * .428,
                .025 + front * Math.sin(polar) * .399,
            ]);
        }
    }
    for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        faces.push([0, next + 1, i + 1]);
        for (let row = 0; row < rows - 1; row++) {
            const upper = 1 + row * segments;
            const lower = upper + segments;
            faces.push([upper + i, upper + next, lower + i], [upper + next, lower + next, lower + i]);
        }
    }
    return { color, vertices, faces };
}

function lensRim(color: string, [x, y, z]: Vec3): Mesh {
    const steps = 18, sides = 5;
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    for (let i = 0; i < steps; i++) {
        const angle = i * Math.PI * 2 / steps;
        for (let j = 0; j < sides; j++) {
            const cross = j * Math.PI * 2 / sides;
            const rim = .011 * Math.cos(cross);
            vertices.push([
                x + (.077 + rim) * Math.cos(angle),
                y + (.067 + rim) * Math.sin(angle),
                z + .011 * Math.sin(cross),
            ]);
        }
    }
    for (let i = 0; i < steps; i++) {
        const next = ((i + 1) % steps) * sides;
        const row = i * sides;
        for (let j = 0; j < sides; j++) {
            const across = (j + 1) % sides;
            faces.push([row + j, next + j, row + across], [next + j, next + across, row + across]);
        }
    }
    return { color, vertices, faces };
}

export function avatarModel(appearance: number, style: Wardrobe = defaultWardrobe): Mesh[] {
    const base = characters[appearance] ?? characters[0];
    const coat = wardrobe.coat[style.coat]?.color || base.coat;
    const hair = wardrobe.hair[style.hair]?.color || base.hair;
    const skin = wardrobe.skin[style.skin]?.color || base.skin;
    const eyes = wardrobe.eyes[style.eyes]?.color ?? "#71523a";
    const trousers = ["#40484a", "#ad9575", "#4e6452", "#4f567b"][style.trousers] ?? "#40484a";
    const footwear = ["#3c2924", "#6e4937", "#e0ceb4"][style.footwear] ?? "#3c2924";
    const accent = base.accent;
    const parts: Mesh[] = [];
    const soft = (color: string, center: Vec3, radii: Vec3, roll = 0) => {
        const mesh = ellipsoid([color, [0, 0, 0], radii]);
        const c = Math.cos(roll), s = Math.sin(roll);
        mesh.vertices = mesh.vertices.map(([x, y, z]) => [
            center[0] + x * c - y * s, center[1] + x * s + y * c, center[2] + z,
        ]);
        parts.push(mesh);
    };
    const jewel = (color: string, x: number, y: number, z: number, size: number) =>
        soft(color, [x, y, z], [size, size, size * .46]);

    for (const sign of [-1, 1]) {
        const x = .145 * sign;
        soft(trousers, [x, .53, 0], [.136, .43, .139], sign * -.055);
        soft(footwear, [x, .131, .077], [.145, .129, .214]);
        soft("#3d3834", [x, .044, .067], [.153, .04, .225]);
        if (style.footwear !== 2) {
            soft(footwear, [x, .218, -.029], [.140, style.footwear === 0 ? .143 : .100, .151]);
        }
    }

    if (style.top === 2) {
        parts.push(rings(coat, [[.86, .48, .235], [1.09, .43, .239], [1.41, .325, .205], [1.61, .175, .16]]));
        parts.push(rings(accent, [[.87, .486, .24], [.93, .474, .242]]));
    } else {
        parts.push(rings(coat, [[.82, .278, .17], [.94, .289, .192], [1.31, .334, .206], [1.56, .302, .187], [1.64, .16, .133]]));
        if (style.top === 1) {
            soft(trousers, [0, .972, .196], [.225, .139, .048]);
            soft(trousers, [0, 1.20, .199], [.178, .205, .037]);
            for (const sign of [-1, 1]) {
                soft(trousers, [sign * .12, 1.437, .17], [.032, .176, .049]);
                jewel(accent, sign * .115, 1.34, .222, .023);
            }
        } else {
            soft(accent, [0, 1.34, .193], [.087, .215, .022]);
            soft(coat, [-.093, 1.34, .198], [.069, .22, .027], -.21);
            soft(coat, [.093, 1.34, .198], [.069, .22, .027], .21);
            jewel("#cfac73", .23, 1.08, .153, .022);
        }
    }

    for (const sign of [-1, 1]) {
        const sleeve = style.top === 3 ? "#dfd0ad" : coat;
        soft(sleeve, [sign * .365, 1.30, .02], [.123, .305, .12], sign * .23);
        soft(accent, [sign * .422, 1.067, .040], [.083, .081, .097], sign * .2);
        soft(skin, [sign * .449, .97, .058], [.087, .108, .086], sign * .15);
    }
    soft(skin, [0, 1.68, .036], [.142, .154, .123]);

    const head: Vec3 = style.face === 1 ? [.43, .384, .347] : style.face === 2 ? [.384, .419, .335] : [.4, .414, .342];
    soft(skin, [0, 2.065, .034], head);
    if (style.face === 2) soft(skin, [0, 1.921, .18], [.29, .219, .21]);
    for (const sign of [-1, 1]) {
        soft(skin, [sign * .374, 2.04, .025], [.079, .119, .066]);
        soft("#a76f59", [sign * .391, 2.04, .051], [.032, .064, .025]);
        soft("#fff5df", [sign * .141, 2.102, .343], [.077, .062, .026]);
        soft(eyes, [sign * .142, 2.101, .368], [.043, .052, .014]);
        jewel("#262628", sign * .141, 2.101, .381, .023);
        jewel("#fff7dc", sign * .141 - .011, 2.118, .39, .008);
        soft(hair, [sign * .147, 2.192, .331], [.075, .018, .022], sign * .13);
        if (style.marks === 1) {
            for (const dx of [-.037, 0, .039]) jewel("#9b674f", sign * .211 + dx, 1.998, .335 - Math.abs(dx) * .35, .011);
        } else if (style.marks === 2) {
            soft(accent, [sign * .228, 2.006, .319], [.067, .023, .019], sign * .24);
        }
    }
    soft(skin, [0, 2.026, .368], [.051, .048, .045]);
    soft("#8a514a", [0, 1.948, .345], [.057, .014, .014]);

    if (style.hairStyle !== 5) {
        parts.push(hairCap(hair));
        if (style.hairStyle === 1) {
            for (const [x, y, z] of [
                [-.29, 2.35, .23], [-.15, 2.435, .228], [.02, 2.454, .241],
                [.17, 2.43, .24], [.28, 2.355, .20], [0, 2.49, -.04],
            ]) soft(hair, [x, y, z], [.13, .104, .124]);
        } else if (style.hairStyle === 2 || (style.headwear === 0 && base.headwear === "braids")) {
            for (let braid = 0; braid < 5; braid++) {
                soft(braid === 4 ? accent : hair, [-.34 - braid * .009, 2.25 - braid * .099, -.13 + braid * .047],
                    [.087 - braid * .007, .1, .075]);
            }
        } else if (style.hairStyle === 3) {
            for (const sign of [-1, 1]) soft(hair, [sign * .328, 2.414, -.055], [.156, .145, .142]);
        } else if (style.hairStyle === 4) {
            soft(hair, [-.18, 2.355, .258], [.23, .077, .09], .42);
            soft(hair, [.175, 2.386, .236], [.166, .076, .079], -.35);
        } else {
            soft(hair, [-.071, 2.363, .284], [.287, .073, .079], .20);
        }
    }

    const hat = [base.headwear, "hat", "band", "braids", "cap", "none", "beanie"][style.headwear];
    if (hat === "hat") {
        parts.push(rings("#c6a068", [[2.386, .525, .449], [2.418, .531, .453], [2.438, .417, .371]]));
        soft("#b89059", [0, 2.475, .008], [.35, .128, .301]);
        parts.push(rings(accent, [[2.423, .343, .3], [2.451, .345, .302]]));
    } else if (hat === "band") {
        parts.push(rings(accent, [[2.279, .411, .346, .022], [2.327, .416, .35, .022]]));
        soft(accent, [-.351, 2.267, -.133], [.088, .062, .056], -.25);
    } else if (hat === "cap") {
        soft(coat, [0, 2.438, -.018], [.417, .159, .35]);
        soft(accent, [0, 2.31, .352], [.34, .038, .249]);
        jewel(accent, 0, 2.427, .328, .053);
    } else if (hat === "beanie") {
        soft(coat, [0, 2.461, -.018], [.416, .187, .352]);
        parts.push(rings(accent, [[2.335, .424, .361], [2.393, .425, .363]]));
        soft(accent, [0, 2.65, -.023], [.076, .076, .074]);
    } else if (hat === "braids") {
        jewel(accent, -.385, 1.965, .004, .049);
    }

    if (style.accessory === 1) {
        soft("#6c503d", [0, 1.357, .218], [.027, .317, .025], .69);
        soft("#815d3c", [.262, 1.07, -.16], [.16, .221, .143]);
        soft("#b78558", [.266, 1.154, -.245], [.155, .105, .061]);
    } else if (style.accessory === 2) {
        for (const sign of [-1, 1]) parts.push(lensRim("#39423f", [sign * .142, 2.103, .394]));
        soft("#39423f", [0, 2.115, .396], [.08, .013, .012]);
    } else if (style.accessory === 3) {
        soft(accent, [0, 1.666, .06], [.2, .078, .161]);
        soft(accent, [.046, 1.524, .201], [.09, .143, .032], -.25);
        soft(accent, [.02, 1.559, -.167], [.043, .135, .025], .44);
    } else if (style.accessory === 4) {
        jewel("#ead28a", -.193, 1.437, .166, .056);
        jewel("#fff0bc", -.196, 1.444, .187, .023);
    }

    return parts;
}
