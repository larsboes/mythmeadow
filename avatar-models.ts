import { characters, defaultWardrobe, wardrobe, type Wardrobe } from "./characters";
import { signatureFor, signatureMesh } from "./avatar-signatures";
import { ellipsoid, faceNormal, type Mesh, type Vec3 } from "./creature-models";

type Ring = readonly [height: number, width: number, depth: number, offsetZ?: number, offsetX?: number];

function rings(color: string, profile: Ring[], segments = 14): Mesh {
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    for (const [y, width, depth, offsetZ = 0, offsetX = 0] of profile) {
        for (let step = 0; step < segments; step++) {
            const angle = step * 2 * Math.PI / segments;
            vertices.push([offsetX + Math.cos(angle) * width, y, offsetZ + Math.sin(angle) * depth]);
        }
    }
    for (let row = 0; row < profile.length - 1; row++) {
        for (let i = 0; i < segments; i++) {
            const a = row * segments + i;
            const b = row * segments + (i + 1) % segments;
            faces.push([a, a + segments, b], [b, a + segments, b + segments]);
        }
    }
    const normals = vertices.map((_, index) => {
        const row = Math.floor(index / segments);
        const step = index % segments;
        const before = Math.max(0, row - 1) * segments + step;
        const after = Math.min(profile.length - 1, row + 1) * segments + step;
        const along = row * segments + (step + 1) % segments;
        const behind = row * segments + (step + segments - 1) % segments;
        const [x, y, z] = vertices[before]!;
        const [ax, ay, az] = vertices[after]!;
        const [bx, by, bz] = vertices[behind]!;
        const [cx, cy, cz] = vertices[along]!;
        return faceNormal([0, 0, 0], [ax - x, ay - y, az - z], [cx - bx, cy - by, cz - bz]);
    });
    // Duplicate the rim vertices so the side normals do not round over a flat cap.
    for (const row of [0, profile.length - 1]) {
        const cap = vertices.length;
        const bottom = row === 0;
        vertices.push(...vertices.slice(row * segments, (row + 1) * segments));
        for (let i = 0; i < segments; i++) normals.push([0, bottom ? -1 : 1, 0]);
        for (let i = 1; i < segments - 1; i++) {
            faces.push(bottom ? [cap, cap + i, cap + i + 1] : [cap, cap + i + 1, cap + i]);
        }
    }
    return { vertices, faces, normals, color };
}

function hairCap(color: string): Mesh {
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    const segments = 28, rows = 8;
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

function thread(color: string, points: Vec3[], radius: number): Mesh {
    const vertices: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    const sides = 6;
    for (const [index, [x, y, z]] of points.entries()) {
        const before = points[Math.max(0, index - 1)]!;
        const after = points[Math.min(points.length - 1, index + 1)]!;
        const dx = after[0] - before[0], dy = after[1] - before[1], dz = after[2] - before[2];
        const planar = Math.hypot(dx, dy);
        const length = Math.hypot(dx, dy, dz);
        if (!planar) throw new Error("Detail thread needs a planar direction");
        const u: Vec3 = [-dy / planar, dx / planar, 0];
        const v: Vec3 = [-dx * dz / (length * planar), -dy * dz / (length * planar), planar / length];
        for (let side = 0; side < sides; side++) {
            const angle = side * 2 * Math.PI / sides;
            const a = Math.cos(angle) * radius, b = Math.sin(angle) * radius;
            vertices.push([x + a * u[0] + b * v[0], y + a * u[1] + b * v[1], z + b * v[2]]);
        }
        if (index === 0) continue;
        for (let side = 0; side < sides; side++) {
            const next = (side + 1) % sides;
            const row = index * sides;
            faces.push([row - sides + side, row - sides + next, row + side],
                [row - sides + next, row + next, row + side]);
        }
    }
    return { vertices, faces, color };
}

function tint(hex: string, multiplier: number) {
    return "#" + [1, 3, 5].map((i) =>
        Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * multiplier)).toString(16).padStart(2, "0"),
    ).join("");
}

export function avatarModel(appearance: number, style: Wardrobe = defaultWardrobe): Mesh[] {
    const signature = signatureFor(appearance, style);
    if (signature) return [signatureMesh(signature, style)];
    const base = characters[appearance] ?? characters[0];
    const coat = wardrobe.coat[style.coat]?.color || base.coat;
    const hair = wardrobe.hair[style.hair]?.color || base.hair;
    const skin = wardrobe.skin[style.skin]?.color || base.skin;
    const eyes = wardrobe.eyes[style.eyes]?.color ?? "#71523a";
    const trousers = ["#40484a", "#ad9575", "#4e6452", "#4f567b"][style.trousers] ?? "#40484a";
    const footwear = ["#3c2924", "#6e4937", "#e0ceb4"][style.footwear] ?? "#3c2924";
    const accent = base.accent;
    const outfit = style.top === 0 ? base.outfit : style.top;
    const hairStyle = style.hairStyle === 0 ? base.hairStyle : style.hairStyle;
    const parts: Mesh[] = [];
    const soft = (color: string, center: Vec3, radii: Vec3, roll = 0) => {
        const broad = Math.max(...radii);
        const detail = broad >= .37 ? { rings: 14, sides: 28 } :
            broad >= .115 ? { rings: 9, sides: 18 } : undefined;
        const mesh = ellipsoid([color, [0, 0, 0], radii], detail);
        const c = Math.cos(roll), s = Math.sin(roll);
        mesh.vertices = mesh.vertices.map(([x, y, z]) => [
            center[0] + x * c - y * s, center[1] + x * s + y * c, center[2] + z,
        ]);
        if (mesh.normals) mesh.normals = mesh.normals.map(([x, y, z]) => [x * c - y * s, x * s + y * c, z]);
        parts.push(mesh);
    };
    const line = (color: string, points: Vec3[], radius = .009) =>
        parts.push(thread(color, points, radius));
    const jewel = (color: string, x: number, y: number, z: number, size: number) =>
        soft(color, [x, y, z], [size, size, size * .46]);

    const clothShadow = tint(coat, .69);
    const clothEdge = tint(coat, 1.22);
    const lining = "#f5ddad";
    const brass = "#e8ba6f";
    const build = base.build;
    const sleeve = outfit === 1 || outfit === 3 ? lining : coat;
    const waist = .248 * build;
    const shoulder = .31 * build;
    const arm = shoulder + .015;
    const snugRing = (color: string, profile: Ring[]) => parts.push(rings(color, profile, 20));

    snugRing(trousers, [[1.18, .245, .141], [1.31, .277, .156], [1.51, waist + .02, .157]]);
    for (const sign of [-1, 1]) {
        const x = .157 * sign;
        snugRing(trousers, [
            [.20, .082, .088, -.02, x * 1.26], [.42, .093, .103, -.025, x * 1.25],
            [.66, .094, .110, .012, x * 1.19], [.76, .108, .119, .025, x * 1.15],
            [.89, .109, .125, -.005, x * 1.1], [1.08, .123 * build, .144, .005, x],
            [1.31, .135 * build, .146, .004, x * .86], [1.46, .12, .125, -.006, x * .72],
        ]);
        line(tint(trousers, 1.37), [[x * 1.54, .33, .046], [x * 1.51, .62, .089],
            [x * 1.55, .77, .096], [x * 1.67, 1.06, .100], [x * 1.42, 1.30, .12]], .006);
        line(tint(trousers, .73), [[x * .90, .727, .119], [x * 1.15, .706, .143],
            [x * 1.49, .718, .127]], .008);
        if (outfit === 1) {
            soft(tint(trousers, .8), [x * 1.38, .954, .088], [.088, .117, .045], .1 * sign);
            line(lining, [[x * 1.14, 1.004, .143], [x * 1.45, 1.012, .136], [x * 1.73, 1.018, .117]], .007);
        }

        const shoeX = x * 1.26;
        const bootTop = [.39, .275, .175][style.footwear] ?? .39;
        snugRing("#392f30", [[.016, .115, .172, .077, shoeX], [.052, .125, .190, .085, shoeX],
            [.082, .122, .183, .085, shoeX]]);
        snugRing(footwear, [[.064, .119, .18, .081, shoeX], [.113, .119, .175, .079, shoeX],
            [.172, .097, .137, .047, shoeX], [.21, .092, .112, .01, shoeX],
            [bootTop + .047, .091, .092, -.012, shoeX]]);
        snugRing(tint(footwear, 1.32), [[bootTop, .104, .11, -.01, shoeX],
            [bootTop + .047, .105, .105, -.01, shoeX], [bootTop + .065, .098, .095, -.01, shoeX]]);
        const laceHeight = Math.min(bootTop, .32);
        for (let knot = 0; knot < 4; knot++) {
            const y = laceHeight - knot * (laceHeight - .145) / 3;
            const z = .111 + (.32 - y) * .46;
            line(lining, [[shoeX - .041, y, z], [shoeX, y - .012, z + .016],
                [shoeX + .041, y + .006, z]], .0065);
        }
        line(tint(footwear, 1.38), [[shoeX - .092, .13, .174], [shoeX - .037, .135, .218],
            [shoeX + .046, .135, .212], [shoeX + .089, .13, .174]], .007);
    }

    if (outfit === 2) {
        snugRing(coat, [[1.40, .44, .24, .008], [1.50, .43, .242], [1.66, .40, .22],
            [1.86, .365, .206], [2.08, shoulder, .179], [2.24, .146, .125]]);
        snugRing(clothShadow, [[1.40, .445, .243, .008], [1.445, .445, .248, .006],
            [1.48, .438, .248]]);
        snugRing(accent, [[1.452, .446, .251, .006], [1.471, .442, .25, .003]]);
        snugRing(clothShadow, [[1.562, .419, .241], [1.605, .416, .232]]);
        for (let fold = -3; fold <= 3; fold++) {
            const x = fold * .101;
            const z = .248 * Math.sqrt(1 - (x / .446) ** 2);
            line(clothEdge, [[x, 1.50, z], [x * .89, 1.63, z - .010],
                [x * .8, 1.72, z - .019]], .008);
            line(accent, [[x - .023, 1.582, z - .004], [x, 1.600, z - .001],
                [x + .023, 1.582, z - .006]], .009);
        }
        for (const sign of [-1, 1]) line(accent, [[sign * .122, 2.175, .126],
            [sign * .152, 2.045, .17], [sign * .083, 1.92, .218]], .013);
        jewel(brass, 0, 1.909, .221, .035);
    } else {
        const torso = outfit === 3 ? clothShadow : coat;
        snugRing(torso, [[1.29, waist + .034, .177], [1.37, waist + .036, .182],
            [1.53, waist, .175], [1.69, waist - .012, .183, .012],
            [1.91, shoulder, .206, .014], [2.086, shoulder, .176, -.004],
            [2.199, .157, .114]]);
        snugRing(clothShadow, [[1.29, waist + .04, .182], [1.345, waist + .043, .188],
            [1.376, waist + .032, .184]]);
        if (outfit === 1) {
            snugRing(trousers, [[1.329, waist + .05, .194], [1.51, waist + .008, .195]]);
            snugRing(trousers, [[1.414, .233 * build, .059, .145], [1.515, .222 * build, .064, .159],
                [1.705, .186 * build, .068, .169], [1.818, .151 * build, .052, .185],
                [1.844, .139 * build, .041, .17]]);
            snugRing(tint(trousers, 1.14), [[1.565, .127, .031, .219], [1.597, .147, .034, .226],
                [1.697, .147, .036, .228], [1.712, .143, .032, .229]]);
            for (const sign of [-1, 1]) {
                line(trousers, [[sign * .198, 2.11, .052], [sign * .168, 2.074, .150],
                    [sign * .141, 1.887, .209], [sign * .132, 1.80, .234]], .037);
                line(trousers, [[sign * .198, 2.11, -.032], [sign * .179, 2.05, -.145],
                    [sign * .111, 1.87, -.181], [sign * .08, 1.59, -.184]], .033);
                jewel(brass, sign * .134, 1.827, .251, .025);
            }
            line(lining, [[-.119, 1.697, .250], [0, 1.679, .268], [.119, 1.697, .250]], .0065);
            jewel(brass, 0, 1.632, .262, .018);
        } else {
            soft(lining, [0, 1.99, .164], [.132, .16, .048]);
            for (const sign of [-1, 1]) {
                soft(clothEdge, [sign * .097, 2.057, .171], [.063, .137, .029], -sign * .48);
                const x = sign * (waist - .062);
                snugRing(outfit === 3 ? coat : clothShadow, [
                    [1.433, .073, .053, .12, x], [1.459, .094, .061, .127, x],
                    [1.554, .10, .071, .128, x], [1.588, .092, .066, .131, x],
                ]);
                line(clothEdge, [[x - .076, 1.588, .159], [x, 1.602, .195], [x + .073, 1.588, .160]], .012);
                jewel(brass, x, 1.562, .204, .017);
            }
            line(outfit === 3 ? accent : clothShadow, [[-.014, 2.026, .217], [0, 1.891, .227],
                [.011, 1.668, .202], [.010, 1.435, .196], [.01, 1.338, .19]], .014);
            for (const height of [1.416, 1.54, 1.65, 1.78]) {
                jewel(brass, .043, height, height >= 1.65 ? .212 : .196, .014);
            }
            if (outfit === 4) {
                soft(clothShadow, [-.186, 1.889, .164], [.052, .057, .018]);
                line(accent, [[-.214, 1.868, .181], [-.185, 1.914, .189],
                    [-.157, 1.869, .181]], .0075);
            }
            line(clothShadow, [[0, 2.08, -.179], [0, 1.92, -.196],
                [0, 1.65, -.179], [0, 1.34, -.194]], .009);
        }
    }

    for (const sign of [-1, 1]) {
        const x = sign * arm;
        const elbowZ = sign === 1 ? .036 : -.034;
        const wristZ = sign === 1 ? .127 : .005;
        snugRing(sleeve, [[1.375, .066, .069, wristZ, x * 1.34], [1.526, .078, .081, wristZ * .74, x * 1.29],
            [1.70, .091, .097, elbowZ, x * 1.29], [1.76, .105, .102, elbowZ, x * 1.23],
            [1.98, .107, .116, -.006, x * 1.07], [2.105, .082, .08, -.011, x * .93]]);
        snugRing(outfit === 2 ? clothShadow : accent, [[1.363, .075, .077, wristZ, x * 1.34],
            [1.415, .084, .081, wristZ * .98, x * 1.33], [1.441, .076, .078, wristZ * .95, x * 1.32]]);
        line(outfit === 1 || outfit === 3 ? "#ccb799" : clothEdge,
            [[x * 1.42, 1.505, wristZ * .78 + .068], [x * 1.47, 1.73, elbowZ + .063],
                [x * 1.29, 1.95, .075]], .008);
        soft(skin, [x * 1.37, 1.299, wristZ + .008], [.062, .092, .057], sign * .10);
        soft(tint(skin, .94), [x * 1.23, 1.299, wristZ + .038], [.027, .048, .030], -sign * .25);
        jewel(brass, x * 1.36, 1.406, wristZ + .078, .017);
    }
    soft(skin, [0, 2.234, .02], [.114, .156, .108]);
    snugRing(outfit === 1 ? lining : clothShadow,
        [[2.143, .154, .129], [2.208, .128, .116], [2.23, .122, .107]]);

    const headStart = parts.length;
    const head: Vec3 = style.face === 1 ? [.421, .389, .343] : style.face === 2 ? [.392, .433, .336] : [.4, .418, .345];
    soft(skin, [0, 2.065, .029], head);
    const skull = parts[headStart]!;
    // Narrow the jaw without shrinking the temples or moving the eyes and nose.
    for (const [index, [x, y, z]] of skull.vertices.entries()) {
        const taper = style.face === 1 ? .13 : .27;
        const jaw = Math.max(0, Math.min(1, (2.03 - y) / .37));
        skull.vertices[index] = [x * (1 - taper * jaw), y, z];
        if (skull.normals) {
            const [nx, ny, nz] = skull.normals[index]!;
            const adjustedX = nx / (1 - taper * jaw);
            const adjustedY = ny - (jaw > 0 && jaw < 1 ? adjustedX * x * taper / .37 : 0);
            const length = Math.hypot(adjustedX, adjustedY, nz);
            skull.normals[index] = [adjustedX / length, adjustedY / length, nz / length];
        }
    }
    for (const sign of [-1, 1]) {
        soft(skin, [sign * .37, 2.04, .025], [.079, .119, .066]);
        soft("#a76f59", [sign * .39, 2.04, .051], [.032, .064, .025]);
        soft("#69483f", [sign * .145, 2.103, .348], [.083, .075, .031], sign * .075);
        soft("#fff7e5", [sign * .145, 2.101, .365], [.074, .068, .022], sign * .075);
        const x = sign * .145;
        line("#46312e", [[x - .078, 2.128, .369], [x - .034, 2.170, .378],
            [x + .029, 2.168, .377], [x + .079, 2.129, .366]], .009);
        line("#714f43", [[x - .064, 2.064, .365], [x, 2.041, .380],
            [x + .060, 2.061, .365]], .0055);
        soft(eyes, [sign * .142, 2.101, .382], [.046, .059, .015]);
        soft(tint(eyes, 1.3), [sign * .142, 2.083, .393], [.032, .028, .008]);
        jewel("#262628", sign * .141, 2.106, .397, .024);
        jewel("#fff7dc", sign * .141 - .011, 2.125, .407, .009);
        line(hair, [[x - .071, 2.205, .333], [x - .027, 2.225, .345],
            [x + .023, 2.222, .344], [x + .070, 2.203, .328]], .012);
        if (style.marks === 1) {
            for (const dx of [-.037, 0, .039]) jewel("#9b674f", sign * .211 + dx, 1.998, .335 - Math.abs(dx) * .35, .011);
        } else if (style.marks === 2) {
            soft(accent, [sign * .228, 2.006, .319], [.067, .023, .019], sign * .24);
        }
    }
    soft(skin, [0, 2.026, .368], [.051, .048, .045]);
    soft(tint(skin, .78), [0, 1.944, .353], [.047, .013, .012]);
    line("#854d46", [[-.052, 1.951, .345], [-.020, 1.942, .359],
        [.024, 1.942, .359], [.054, 1.951, .345]], .006);

    if (hairStyle !== 5) {
        parts.push(hairCap(hair));
        const lock = (color: string, shape: Ring[]) => parts.push(rings(color, shape, 12));
        const streak = tint(hair, 1.25);
        if (hairStyle === 1) {
            for (let i = -3; i <= 3; i++) {
                const x = i * .103;
                const y = 2.414 - Math.abs(i) * .026;
                const z = .32 - i ** 2 * .012;
                soft(i % 2 === 0 ? hair : streak, [x, y, z], [.092, .091, .091], i * .13);
            }
            for (const sign of [-1, 1]) {
                soft(hair, [sign * .316, 2.337, -.170], [.125, .135, .119]);
                soft(streak, [sign * .237, 2.423, -.229], [.104, .118, .107]);
            }
        } else if (hairStyle === 2) {
            lock(hair, [[2.02, .021, .027, -.17, .34], [2.13, .095, .10, -.18, .34],
                [2.32, .102, .114, -.17, .31], [2.44, .102, .07, -.12, .25]]);
            for (let braid = 0; braid < 8; braid++) {
                const x = -.33 - braid * .009;
                const y = 2.277 - braid * .078;
                const z = -.16 + braid * .037;
                const width = .09 - braid * .006;
                soft(hair, [x, y, z], [width, .066, width], -.4);
                soft(streak, [x - .026, y + .017, z + .027], [width * .74, .049, width * .8], .52);
            }
            soft(accent, [-.396, 1.72, .102], [.062, .026, .064], -.14);
            lock(hair, [[1.607, .008, .012, .148, -.427], [1.67, .052, .052, .13, -.411],
                [1.716, .044, .043, .109, -.40]]);
            lock(hair, [[2.219, .012, .032, .294, .279], [2.327, .134, .081, .306, .157],
                [2.45, .219, .072, .235, .063], [2.50, .12, .06, .16, .006]]);
        } else if (hairStyle === 3) {
            for (const sign of [-1, 1]) {
                soft(hair, [sign * .355, 2.416, -.073], [.15, .147, .145]);
                line(streak, [[sign * .36, 2.527, .005], [sign * .425, 2.498, .035],
                    [sign * .442, 2.45, .035]], .015);
            }
        } else {
            const side = hairStyle === 4 ? 1 : -1;
            lock(hair, [[2.188, .013, .024, .251, side * .345], [2.257, .079, .048, .305, side * .271],
                [2.358, .187, .080, .308, side * .107], [2.435, .241, .072, .245, side * .02],
                [2.487, .153, .064, .175, 0]]);
            lock(tint(hair, 1.10), [[2.294, .014, .024, .270, -side * .357], [2.36, .075, .068, .258, -side * .303],
                [2.45, .13, .071, .21, -side * .213], [2.51, .087, .062, .125, -side * .103]]);
            line(streak, [[side * .258, 2.322, .360], [side * .169, 2.392, .367],
                [side * .042, 2.427, .339], [-side * .084, 2.46, .273]], .009);
            for (const sign of [-1, 1]) {
                lock(hair, [[2.015, .014, .022, .126, sign * .367], [2.165, .061, .064, .125, sign * .393],
                    [2.31, .08, .089, .105, sign * .36], [2.405, .062, .072, .084, sign * .287]]);
            }
        }
    }

    const hat = [base.headwear, "hat", "band", "braids", "cap", "none", "beanie"][style.headwear];
    if (hat === "hat") {
        snugRing("#c6a068", [[2.442, .319, .285], [2.465, .515, .443], [2.495, .525, .447],
            [2.524, .482, .415], [2.536, .357, .302]]);
        snugRing("#bb915b", [[2.516, .365, .322], [2.552, .362, .315], [2.665, .294, .263],
            [2.697, .223, .207]]);
        snugRing(accent, [[2.542, .362, .316], [2.584, .354, .311]]);
        jewel("#d5ac69", .265, 2.55, .217, .044);
        for (const sign of [-1, 1]) {
            line("#e0bf86", [[sign * .11, 2.500, .430], [sign * .24, 2.501, .396],
                [sign * .36, 2.501, .323], [sign * .45, 2.499, .219]], .009);
        }
    } else if (hat === "band") {
        parts.push(rings(accent, [[2.279, .411, .346, .022], [2.327, .416, .35, .022]]));
        soft(accent, [-.351, 2.267, -.133], [.088, .062, .056], -.25);
    } else if (hat === "cap") {
        soft(coat, [0, 2.465, -.023], [.414, .187, .363]);
        soft(clothShadow, [0, 2.35, .340], [.313, .044, .247]);
        line(accent, [[-.22, 2.344, .483], [-.118, 2.337, .561], [.01, 2.336, .584],
            [.125, 2.337, .563], [.219, 2.344, .491]], .009);
        jewel(accent, 0, 2.480, .336, .043);
    } else if (hat === "beanie") {
        soft(coat, [0, 2.461, -.018], [.416, .187, .352]);
        parts.push(rings(accent, [[2.335, .424, .361], [2.393, .425, .363]]));
        soft(accent, [0, 2.65, -.023], [.076, .076, .074]);
    } else if (hat === "braids") {
        jewel(accent, -.385, 1.965, .004, .049);
    }

    if (style.accessory === 2) {
        for (const sign of [-1, 1]) parts.push(lensRim("#39423f", [sign * .145, 2.103, .420]));
        soft("#39423f", [0, 2.115, .42], [.08, .013, .012]);
    }
    const headScale = .86;
    for (const part of parts.slice(headStart)) {
        part.vertices = part.vertices.map(([x, y, z]) => [
            x * headScale, (y - 2.065) * headScale + 2.615, z * headScale,
        ]);
    }

    if (style.accessory === 1 || (style.accessory === 0 && base.fieldBag)) {
        const strap: Vec3[] = [[-.202, 2.11, .141], [-.102, 1.976, .212], [.076, 1.78, .246],
            [.22, 1.604, .208], [.317, 1.461, .109]];
        line("#664630", strap, .036);
        line("#ac805a", strap.map(([x, y, z]) => [x - .013, y + .007, z + .031]), .006);
        line("#664630", [[-.202, 2.11, .141], [-.215, 2.143, -.026], [-.158, 2.039, -.175],
            [.055, 1.751, -.224], [.24, 1.497, -.227]], .031);
        snugRing("#875e3a", [[1.16, .12, .113, -.122, .292], [1.212, .155, .135, -.121, .308],
            [1.482, .153, .131, -.121, .312], [1.535, .108, .106, -.12, .318]]);
        soft("#bd8b59", [.312, 1.45, -.23], [.15, .088, .058]);
        line("#e1b88c", [[.204, 1.467, -.262], [.223, 1.416, -.28], [.394, 1.416, -.280],
            [.416, 1.467, -.26]], .007);
        jewel(brass, .312, 1.414, -.289, .024);
    } else if (style.accessory === 3) {
        snugRing(accent, [[2.16, .171, .135], [2.209, .134, .135], [2.251, .119, .107]]);
        soft(accent, [.053, 2.069, .174], [.069, .115, .035], -.32);
        soft(tint(accent, .87), [.03, 2.079, -.155], [.047, .12, .025], .44);
    } else if (style.accessory === 4) {
        jewel("#ead28a", -.184, 1.928, .181, .048);
        jewel("#fff0bc", -.185, 1.932, .203, .020);
    }

    return parts;
}
