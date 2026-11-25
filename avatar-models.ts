import { characters, defaultWardrobe, wardrobe, type Wardrobe } from "./characters";
import { overlaysFor, signatureDyes, signatureFor, signatureMesh, surfaceWardrobe } from "./avatar-signatures";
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

function smooth(low: number, high: number, value: number) {
    const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
}

function rgb(hex: string): Vec3 {
    const channel = (offset: number) => parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return [channel(1), channel(3), channel(5)];
}

const fittings = {
    rowan: { eyes: [[-.057, 2.898], [.065, 2.898]], boot: .40, scalp: 2.99, neck: 2.70, cut: 2.73, complexion: [211, 153, 109] },
    jun: { eyes: [[-.051, 2.895], [.067, 2.895]], boot: .43, scalp: 3.005, neck: 2.72, cut: 2.746, complexion: [194, 136, 91] },
    mira: { eyes: [[-.049, 2.903], [.075, 2.903]], boot: .66, scalp: 3.014, neck: 2.72, cut: 2.75, complexion: [187, 124, 88] },
    ren: { eyes: [[-.059, 2.900], [.062, 2.900]], boot: .36, scalp: 3.002, neck: 2.70, cut: 2.736, complexion: [216, 163, 123] },
    mei: { eyes: [[-.054, 2.889], [.064, 2.889]], boot: .36, scalp: 3.002, neck: 2.70, cut: 2.731, complexion: [227, 174, 139] },
    kit: { eyes: [[-.056, 2.861], [.079, 2.867]], boot: .72, scalp: 2.987, neck: 2.63, cut: 2.691, complexion: [241, 183, 143] },
} as const;

export function avatarModel(appearance: number, selection: Wardrobe = defaultWardrobe): Mesh[] {
    const base = characters[appearance] ?? characters[0];
    const name = signatureFor(appearance) ?? "rowan";
    const signature = signatureFor(appearance, selection) ?? name;
    const original = signatureMesh(signature, surfaceWardrobe(appearance, selection, signature));
    const style = overlaysFor(appearance, selection, signature);
    if (!(style.top || style.headwear || style.face || style.hairStyle || style.eyes || style.marks ||
        style.trousers || style.footwear || (style.accessory > 0 && style.accessory < 5))) return [original];

    const fit = fittings[name];
    const coat = wardrobe.coat[style.coat]?.color || base.coat;
    const hair = wardrobe.hair[style.hair]?.color || base.hair;
    const skin = wardrobe.skin[style.skin]?.color || base.skin;
    const accent = base.accent;
    const hat = style.headwear || ({ hat: 1, band: 2, braids: 3, cap: 4, none: 5 }[base.headwear]);
    const hairstyle = style.hairStyle || base.hairStyle;
    const reshapeHead = Boolean(style.hairStyle || style.headwear);
    const coatTone = rgb(coat);
    const complexion = signatureDyes(name, style)[2];
    const skinTone: Vec3 = [Math.min(1, fit.complexion[0] * complexion[0] / 255),
        Math.min(1, fit.complexion[1] * complexion[1] / 255), Math.min(1, fit.complexion[2] * complexion[2] / 255)];
    const lower = rgb(["#35353b", "#ab9370", "#4a5844", "#43486a"][style.trousers] || "#35353b");
    const eye = rgb(wardrobe.eyes[style.eyes]?.color || "#71523a");
    const shoe = rgb(style.footwear === 2 ? "#8a735d" : style.footwear === 3 ? "#372524" : "#55382d");
    const colors: Vec3[] = [];
    const weights: number[] = [];
    const vertices = original.vertices.map(([x, y, z], i): Vec3 => {
        const normal = original.normals![i]!;
        const source = original.vertexColors![i]!;
        const light = .72 + .28 * Math.max(0, -.36 * normal[0] + .74 * normal[1] + .56 * normal[2]);
        let color = source;
        let weight = 1;
        const paint = (target: Vec3, strength: number, shade = light) => {
            if (strength < .001) return;
            color = [
                color[0] * (1 - strength) + target[0] * shade * strength,
                color[1] * (1 - strength) + target[1] * shade * strength,
                color[2] * (1 - strength) + target[2] * shade * strength,
            ];
            weight *= 1 - strength;
        };
        const faceBand = smooth(fit.neck, fit.neck + .12, y) * (1 - smooth(2.99, 3.05, y));
        const awayFromEyes = 1 - smooth(2.89, 2.97, y);
        let nextX = x * (1 + (style.face === 1 ? .12 : style.face === 2 ? -.13 : 0) * faceBand * awayFromEyes);
        const nextY = y;
        let nextZ = z;
        if (reshapeHead) {
            // Tuck the cut edge of the painted neck behind the fitted neck.
            const collar = smooth(fit.cut - .057, fit.cut, y);
            nextX += (Math.max(-.071, Math.min(.071, nextX)) - nextX) * collar;
            nextZ += (Math.max(-.076, Math.min(.085, nextZ)) - nextZ) * collar;
        }
        if (reshapeHead && name === "mira" && style.hairStyle) {
            const braid = smooth(.030, .10, x) * smooth(2.04, 2.19, y) * (1 - smooth(2.61, 2.75, y));
            const bakedHair = original.paintMasks![i]![1];
            paint(coatTone, braid * .92 * smooth(.05, .27, bakedHair), light * (.76 + source[1] * .34));
        }
        if (style.eyes && z > .075 && Math.abs(x) < .10 && Math.abs(y - 2.89) < .07) {
            const iris = Math.max(...fit.eyes.map(([cx, cy]) =>
                1 - smooth(.34, 1, Math.hypot((x - cx) / .017, (y - cy) / .016))));
            const brightness = (source[0] + source[1] + source[2]) / 3;
            paint(eye, iris * smooth(.16, .28, brightness) * (1 - smooth(.49, .68, brightness)), light);
        }
        if (style.top >= 5) {
            // Keep the fitted arms, hands and neck. Draw the tailored torso in
            // its own layer and use matching cloth on the original sleeve shape.
            const core = 1 - smooth(.26, .36, Math.abs(x));
            const torso = (style.top === 5 ? smooth(1.34, 1.53, y) : smooth(1.54, 1.75, y)) *
                (1 - smooth(2.48, 2.66, y));
            nextX *= 1 - core * torso * .22;
            nextZ *= 1 - core * torso * .56;
            const sleeveEnd = 1.97 + Math.max(0, Math.abs(x) - .42) * .18;
            const sleeve = smooth(sleeveEnd - .02, sleeveEnd + .045, y) * (1 - smooth(2.53, 2.68, y));
            const clothLight = .82 + .17 * Math.max(0, -.38 * normal[0] + .61 * normal[1] + .65 * normal[2]);
            // An opaque material on the sleeves keeps straps and rolled shirt
            // cuffs from the signature costume from bleeding into the new coat.
            paint(coatTone, sleeve * .995, clothLight);
            paint(lower, core * smooth(1.31, 1.49, y) * (1 - smooth(1.72, 1.87, y)), light);
        } else if (style.top) {
            const torso = smooth(1.57, 1.74, y) * (1 - smooth(2.51, 2.66, y));
            const width = 1 - smooth(style.top === 3 ? .22 : .31, style.top === 3 ? .32 : .47, Math.abs(x));
            const garment = style.top === 1 ? lower : coatTone;
            const stitches = .79 + .13 * Math.min(1, source[0] + source[1] + source[2]);
            paint(garment, torso * width * (style.top === 2 ? .24 : .79), light * stitches);
        }
        if (style.trousers || style.footwear) {
            const sole = style.footwear === 3 ? .205 : style.footwear === 2 ? .24 : style.footwear === 1 ? .38 : fit.boot;
            const leg = smooth(sole - .02, sole + .045, y) * (1 - smooth(1.34, 1.55, y));
            if (style.trousers) paint(lower, leg * .90, light * (.72 + source[1] * .48));
            else if (style.footwear) paint(lower, leg * (1 - smooth(fit.boot, fit.boot + .07, y)) * .89);
            if (style.footwear) {
                const boot = (1 - smooth(sole, sole + .036, y));
                paint(shoe, boot * .92, light * (.69 + source[0] * .58));
                const side = x < 0 ? -1 : 1;
                const inset = (style.footwear === 2 ? .20 : .10) * boot;
                nextX += (side * .15 - x) * inset;
                nextZ *= 1 - inset * .48;
            }
        }
        colors.push(color);
        weights.push(weight);
        return [nextX, nextY, nextZ];
    });
    const cut = fit.cut;
    const bodyFaces = reshapeHead ? original.faces.filter(([a, b, c]) =>
        original.vertices[a]![1] <= cut && original.vertices[b]![1] <= cut && original.vertices[c]![1] <= cut) :
        original.faces;
    const parts: Mesh[] = [{ ...original, vertices, faces: bodyFaces, vertexColors: colors,
        textureVertices: original.vertices, textureWeights: weights }];
    const soft = (color: string, center: Vec3, radii: Vec3) =>
        parts.push(ellipsoid([color, center, radii], { rings: 9, sides: 16 }));
    const fitRing = (color: string, profile: Ring[]) => parts.push(rings(color, profile, 24));
    const line = (color: string, points: Vec3[], width = .006) => parts.push(thread(color, points, width));
    const trim = tint(hair, 1.32);
    const scalp = fit.scalp - .045;

    const surfaceDepth = (x: number, y: number, surface: Mesh) => {
        let nearest = -.15;
        for (const [vx, vy, vz] of surface.vertices) {
            if (Math.abs(vx - x) <= .026 && Math.abs(vy - y) <= .024 && vz <= .31) nearest = Math.max(nearest, vz);
        }
        return nearest + .007;
    };
    const headDepth = (x: number, y: number) =>
        surfaceDepth(x, y, reshapeHead ? parts[1]! : parts[0]!);

    if (reshapeHead) {
        const width = name === "kit" ? .135 : name === "mira" ? .139 : .142;
        const eyeY = (fit.eyes[0][1] + fit.eyes[1][1]) * .5;
        const side = style.face === 1 ? 1.085 : style.face === 2 ? .91 : 1;
        const shape: Ring[] = [
            [cut - .065, .081, .081, -.015], [cut - .026, .088, .094, -.009],
            [cut + .026, .082 * side, .105, .010],
            [eyeY - .104, .105 * side, .118, .023],
            [eyeY - .066, .119 * side, .131, .024],
            [eyeY - .025, width, .135, .022],
            [eyeY + .021, width, .139, .014],
            [eyeY + .062, width * .98, .137, .008],
            [scalp + .061, width * .94, .130, -.002],
            [scalp + .106, width * .75, .104, -.010],
            [scalp + .140, width * .41, .053, -.012],
            [scalp + .151, .012, .016, -.012],
        ];
        shape.sort((a, b) => a[0] - b[0]);
        const steps: Ring[] = [];
        for (let index = 0; index < shape.length - 1; index++) {
            const current = shape[index]!, after = shape[index + 1]!;
            for (let i = 0; i < 4; i++) {
                const t = i / 4;
                const at = (channel: 0 | 1 | 2 | 3) => (current[channel] ?? 0) * (1 - t) + (after[channel] ?? 0) * t;
                steps.push([at(0), at(1), at(2), at(3)]);
            }
        }
        steps.push(shape.at(-1)!);
        const fitted = rings(skin, steps, 48);
        const frontArt = original.vertices.flatMap(([x, y, z], index) =>
            y > cut && y < eyeY + .064 && Math.abs(x) < .147 && z > .09 ? [{ x, y, index }] : []);
        fitted.vertexColors = [];
        fitted.paintMasks = [];
        fitted.textureWeights = [];
        for (const [index, [x, y, z]] of fitted.vertices.entries()) {
            const [nx, ny, nz] = fitted.normals![index]!;
            const light = .80 + .20 * Math.max(0, -.38 * nx + .64 * ny + .61 * nz);
            const neutral: Vec3 = [skinTone[0] * light, skinTone[1] * light, skinTone[2] * light];
            const front = smooth(.10, .62, nz) * smooth(.055, .122, z);
            const temple = (1 - smooth(.083, .131, Math.abs(x))) * smooth(cut - .017, cut + .032, y);
            const forehead = 1 - smooth(eyeY + .020, eyeY + .048, y);
            let weight = front * temple * forehead;
            let texel: Vec3 = neutral;
            let skinMask = 0;
            if (weight > .001) {
                let distance = Infinity;
                for (const sample of frontArt) {
                    const delta = (sample.x - x) ** 2 + (sample.y - y) ** 2;
                    if (delta >= distance) continue;
                    distance = delta;
                    texel = original.vertexColors![sample.index]!;
                    skinMask = original.paintMasks![sample.index]![2];
                }
                const shade = (texel[0] + texel[1] + texel[2]) / 3;
                const faceCenter = smooth(.037, .068, Math.abs(x));
                const feature = 1 - smooth(.024, .048, Math.abs(y - eyeY));
                const ink = Math.max(feature * faceCenter, 0.82 * (1 - smooth(eyeY - .067, eyeY - .033, y)));
                weight *= Math.max(ink, smooth(.27, .43, shade));
            }
            if (style.eyes && weight > .5) {
                const iris = Math.max(...fit.eyes.map(([cx, cy]) =>
                    1 - smooth(.37, 1, Math.hypot((x - cx) / .016, (y - cy) / .015))));
                const luminance = (texel[0] + texel[1] + texel[2]) / 3;
                const amount = iris * smooth(.14, .26, luminance) * (1 - smooth(.52, .67, luminance));
                texel = [texel[0] * (1 - amount) + eye[0] * amount, texel[1] * (1 - amount) + eye[1] * amount,
                    texel[2] * (1 - amount) + eye[2] * amount];
                weight *= 1 - amount * .75;
            }
            fitted.vertexColors.push([neutral[0] * (1 - weight) + texel[0] * weight,
                neutral[1] * (1 - weight) + texel[1] * weight, neutral[2] * (1 - weight) + texel[2] * weight]);
            fitted.paintMasks.push([0, 0, skinMask]);
            fitted.textureWeights.push(weight);
        }
        parts.push(fitted);
        for (const sign of [-1, 1]) {
            const y = eyeY - .043;
            soft(skin, [sign * (width - .004), y, -.001], [.028, .043, .024]);
            soft(tint(skin, .83), [sign * (width + .009), y, .018], [.013, .026, .010]);
        }
    }

    if (reshapeHead && hairstyle !== 5) {
        // A fitted crown and sculpted locks sit over the original illustrated face.
        fitRing(hair, [[scalp - .13, .136, .099, -.063], [scalp - .058, .178, .135, -.050],
            [scalp + .023, .183, .151, -.029], [scalp + .103, .145, .142, -.004],
            [scalp + .145, .091, .102, -.006], [scalp + .164, .024, .039, -.008]]);
        if (hairstyle === 9 || hairstyle === 12) {
            line(trim, [[-.135, scalp + .035, .110], [-.081, scalp + .120, .112],
                [.010, scalp + .147, .072], [.083, scalp + .115, .012]], .005);
        }
        const wisp = (direction: number, shift: number, shade: string) => {
            fitRing(shade, [[scalp - .083 + shift, .012, .010, .119, direction * .131],
                [scalp - .011 + shift, .046, .023, .142, direction * .105],
                [scalp + .050 + shift, .067, .044, .119, direction * .062],
                [scalp + .083 + shift, .035, .033, .074, direction * .020]]);
            line(trim, [[direction * .131, scalp - .035 + shift, .151],
                [direction * .082, scalp + .036 + shift, .163],
                [direction * .051, scalp + .064 + shift, .128]], .0045);
        };
        if (hairstyle === 1) {
            for (let i = -3; i <= 3; i++) {
                const yy = scalp + .07 - Math.abs(i) * .015;
                const zz = .113 - i ** 2 * .003;
                soft(i % 2 ? hair : tint(hair, 1.13), [i * .048, yy, zz], [.054, .049, .048]);
                line(trim, [[i * .048 - .022, yy + .022, zz + .035],
                    [i * .048 + .008, yy + .039, zz + .027]], .0045);
            }
        } else {
            const forward = hairstyle === 4 || hairstyle === 11 ? 1 : -1;
            wisp(forward, hairstyle >= 11 ? .066 : hairstyle === 6 ? .027 : 0, hair);
            wisp(-forward, hairstyle === 12 ? .079 : .041, tint(hair, 1.12));
        }
        if (hairstyle === 2) {
            for (let i = 0; i < 10; i++) {
                const t = i / 9, x = -.129 - .075 * t, y = scalp - .071 - .69 * t, z = -.09 + .275 * t;
                const width = .064 - t * .035;
                soft(hair, [x, y, z], [width, .068, width]);
                soft(tint(hair, 1.17), [x + (i % 2 ? .023 : -.017), y + .016, z + width * .54],
                    [width * .56, .046, width * .58]);
            }
            soft(accent, [-.204, scalp - .74, .190], [.032, .021, .027]);
        }
        if (hairstyle === 3) {
            for (const sign of [-1, 1]) {
                soft(hair, [sign * .172, scalp + .008, -.108], [.083, .078, .080]);
                soft(tint(hair, 1.10), [sign * .201, scalp + .024, -.083], [.044, .052, .053]);
                for (const offset of [-.017, .005, .021]) {
                    line(trim, [[sign * .159, scalp + .068 + offset, -.071],
                        [sign * .203, scalp + .043 + offset, -.043],
                        [sign * .236, scalp + .012 + offset, -.059]], .0042);
                }
            }
        }
    }
    if (reshapeHead && ((hairstyle >= 7 && hairstyle <= 10) || hairstyle === 13)) {
        if (hairstyle === 9) {
            soft(accent, [0, scalp + .055, -.180], [.063, .028, .044]);
            const pony = rings(hair, [[scalp - .64, .009, .011, -.237, .051],
                [scalp - .56, .035, .027, -.253, .035], [scalp - .47, .052, .047, -.281, .016],
                [scalp - .36, .066, .057, -.292, -.002], [scalp - .25, .078, .065, -.293, -.014],
                [scalp - .16, .077, .066, -.279, -.016], [scalp - .077, .073, .061, -.245, -.013],
                [scalp - .017, .064, .055, -.210, -.006], [scalp + .034, .055, .051, -.183]], 48);
            const hairTone = rgb(hair);
            pony.vertexColors = pony.vertices.map(([x, y, z], index): Vec3 => {
                const [nx, ny, nz] = pony.normals![index]!;
                const strand = Math.sin(19 * Math.atan2(nx, nz) + (y - scalp) * 4);
                const sweep = Math.max(0, -.73 * nx + .52 * ny - .35 * nz);
                const light = .78 + .33 * sweep + strand * .036;
                return [Math.min(1, hairTone[0] * light), Math.min(1, hairTone[1] * light),
                    Math.min(1, hairTone[2] * light)];
            });
            parts.push(pony);
            line(trim, [[-.033, scalp + .008, -.227], [-.057, scalp - .106, -.280],
                [-.059, scalp - .232, -.339], [-.034, scalp - .363, -.343],
                [-.008, scalp - .477, -.319]], .0034);
        } else {
            const drop = hairstyle === 10 ? .39 : hairstyle === 13 ? .92 : hairstyle === 8 ? .79 : .69;
            const wave = hairstyle === 7 ? .068 : .022;
            for (const sign of [-1, 1]) {
                for (let strand = 0; strand < 3; strand++) {
                    const x = sign * (.094 + strand * .038);
                    const z = -.151 + strand * .099;
                    const end = scalp - drop + strand * .036 + (sign > 0 ? .032 : 0);
                    const shade = tint(hair, .91 + strand * .075);
                    fitRing(shade, [[end, .012, .013, z + .026, x * 1.41],
                        [end + .115, .061, .044, z + .043, x + sign * wave],
                        [scalp - drop * .57, .066, .048, z + .054, x * 1.07],
                        [scalp - drop * .24, .064, .050, z + .019, x + sign * wave * .78],
                        [scalp + .051, .051, .041, z, x * .72]]);
                    if (strand === 2) line(trim, [[x * .73, scalp + .025, z + .044],
                        [x + sign * wave * .78, scalp - drop * .26, z + .067],
                        [x * 1.09, scalp - drop * .57, z + .102],
                        [x + sign * wave * .92, end + .119, z + .084]], .006);
                }
            }
        }
    }

    if (reshapeHead && hairstyle === 13) {
        soft(hair, [0, scalp + .013, -.167], [.094, .068, .044]);
        soft(accent, [0, scalp - .034, -.207], [.047, .026, .017]);
        line(accent, [[-.023, scalp - .032, -.211], [-.059, scalp - .067, -.224],
            [-.066, scalp - .132, -.230]], .009);
        line(accent, [[.022, scalp - .035, -.213], [.051, scalp - .078, -.222],
            [.042, scalp - .124, -.231]], .008);
    }

    if (reshapeHead && (hat === 1 || hat === 4 || hat === 6 || hat === 7)) {
        const crown = scalp + .102;
        if (hat === 1) {
            fitRing("#bb8957", [[crown - .029, .225, .177, .008], [crown - .019, .276, .234, .011],
                [crown + .006, .259, .221, .012], [crown + .031, .166, .152]]);
            fitRing("#d5a467", [[crown + .013, .151, .141], [crown + .068, .151, .136], [crown + .102, .106, .105]]);
            fitRing("#784a34", [[crown + .026, .155, .144], [crown + .045, .153, .141]]);
            line(accent, [[-.167, crown + .005, .172], [0, crown + .009, .229], [.166, crown + .005, .173]]);
        } else if (hat === 7) {
            fitRing(tint(coat, .73), [[crown - .054, .193, .159, .009],
                [crown - .031, .203, .173, .017], [crown + .032, .187, .173, .014],
                [crown + .081, .103, .127, -.006], [crown + .088, .021, .046, -.012]]);
            soft(tint(coat, .57), [0, crown - .043, .140], [.151, .024, .110]);
            line(tint(coat, 1.22), [[-.142, crown + .022, .102], [-.075, crown + .061, .133],
                [0, crown + .077, .141], [.079, crown + .058, .136], [.143, crown + .020, .105]], .005);
        } else if (hat === 4) {
            soft(coat, [0, crown - .008, -.01], [.185, .085, .161]);
            soft(tint(coat, .69), [0, crown - .047, .150], [.152, .016, .133]);
            line(accent, [[-.106, crown - .036, .218], [0, crown - .035, .271], [.105, crown - .036, .217]], .004);
        } else {
            soft(coat, [0, crown + .01, -.006], [.185, .113, .156]);
            fitRing(tint(coat, .79), [[crown - .066, .186, .151], [crown - .033, .187, .154]]);
            soft(accent, [0, crown + .119, -.014], [.039, .041, .038]);
        }
    } else if (reshapeHead && (hat === 2 || (hat === 3 && style.headwear))) {
        const yy = scalp + (hat === 2 ? -.035 : -.086);
        if (hat === 2) {
            fitRing(accent, [[yy, .180, .128, -.020], [yy + .025, .194, .142, -.017]]);
            soft(tint(accent, .75), [.10, yy - .013, -.155], [.036, .028, .033]);
        } else soft(accent, [-.211, scalp - .45, .092], [.044, .026, .035]);
    }

    // Find the front surface of the fitted character to place small details
    // against the artwork, including after a face or shoe adjustment.
    const front = (x: number, y: number) => surfaceDepth(x, y, parts[0]!);

    if (style.marks) {
        for (const sign of [-1, 1]) {
            const y = fit.eyes[0][1] - .066;
            const x = .108 * sign;
            if (style.marks === 1) {
                for (const dx of [-.017, 0, .017]) {
                    const xx = x + dx, yy = y + Math.abs(dx) * .24;
                    soft(tint(skin, .56), [xx, yy, headDepth(xx, yy)], [.005, .004, .0045]);
                }
            } else {
                line(accent, [[x - .024, y, headDepth(x - .024, y)],
                    [x, y + .006, headDepth(x, y + .006)],
                    [x + .021, y + .012, headDepth(x + .021, y + .012)]], .007);
            }
        }
    }

    if (style.top >= 5) {
        const long = style.top === 5;
        const evening = style.top === 7;
        const hem = long ? 1.37 : 1.65;
        const edge = tint(coat, .60);
        const collar = evening ? "#2e222a" : tint(coat, long ? 1.20 : .82);
        const shirt = long ? "#393735" : "#e6d6b6";
        // Each row describes height, half width, depth, center, and the
        // opening between the front panels. The back stays continuous.
        const profile = [
            [hem, long ? .363 : .309, long ? .242 : .224, .003, long ? .059 : .024],
            [hem + .065, long ? .350 : .316, .237, .009, long ? .038 : .011],
            [1.87, .305, .241, .010, .004],
            [2.01, long ? .257 : .280, .253, .012, .002],
            [2.18, .287, .250, .012, .017],
            [2.32, .306, .236, .008, evening ? .072 : .054],
            [2.47, .318, .215, -.009, evening ? .119 : .102],
            [2.55, .276, .163, -.009, .125],
            [2.61, .124, .128, -.010, .094],
        ] as const;
        function dimensions(y: number) {
            let i = profile.findIndex((row) => row[0] >= y);
            if (i <= 0) i = i === 0 ? 1 : profile.length - 1;
            const a = profile[i - 1]!, b = profile[i]!;
            const t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
            const at = (channel: 1 | 2 | 3 | 4) => a[channel] + (b[channel] - a[channel]) * t;
            return { width: at(1), depth: at(2), center: at(3), gap: at(4) };
        }
        const shell: Mesh = { color: coat, vertices: [], faces: [], vertexColors: [] };
        const around = 72, rows = 42;
        for (let h = 0; h <= rows; h++) {
            const y = hem + (2.61 - hem) * h / rows;
            const { width, depth, center, gap } = dimensions(y);
            const start = Math.asin(gap / width);
            for (let side = 0; side <= around; side++) {
                const angle = start + (2 * Math.PI - 2 * start) * side / around;
                const x = Math.sin(angle) * width;
                const z = center + Math.cos(angle) * depth;
                const fold = long ? Math.cos(angle * 7 + h * .11) * .016 * (1 - smooth(1.64, 2.00, y)) : 0;
                shell.vertices.push([x + Math.sin(angle) * fold, y, z + Math.cos(angle) * fold]);
                const facing = -.48 * Math.sin(angle) + .88 * Math.cos(angle);
                const light = facing > .49 ? 1 : facing > -.25 ? .91 : .75;
                const weave = style.top === 6 ? Math.cos(x * 60 + y * 64) * Math.sin(z * 61 - y * 47) * .036 : 0;
                const falloff = .89 + .11 * smooth(hem, 2.36, y);
                const shade = (light + weave) * falloff;
                shell.vertexColors!.push([coatTone[0] * shade, coatTone[1] * shade, coatTone[2] * shade]);
                if (h > 0 && side > 0) {
                    const d = h * (around + 1) + side;
                    const c = d - 1, b = d - around - 1, a = b - 1;
                    shell.faces.push([a, b, c], [b, d, c]);
                }
            }
        }
        parts.push(shell);
        const facingPoint = (x: number, y: number, lift = .009): Vec3 => {
            const { width, depth, center } = dimensions(y);
            return [x, y, center + depth * Math.sqrt(Math.max(0, 1 - (x / width) ** 2)) + lift];
        };
        const patch = (shade: string, outline: Vec3[]) => {
            const face: Mesh = { color: shade, vertices: outline, faces: [] };
            for (let i = 1; i < outline.length - 1; i++) {
                const normal = faceNormal(outline[0]!, outline[i]!, outline[i + 1]!);
                face.faces.push(normal[2] >= 0 ? [0, i, i + 1] : [0, i + 1, i]);
            }
            parts.push(face);
        };
        patch(shirt, [[-.135, 2.603, .105], [0, 2.14, .236], [.135, 2.603, .105]]);
        if (!long) {
            patch(evening ? "#684053" : "#705240", [[-.022, 2.57, .158], [-.022, 2.31, .229],
                [0, 2.26, .240], [.022, 2.31, .229], [.022, 2.57, .158]]);
        }
        for (const sign of [-1, 1]) {
            const points = [[.101, 2.59], [.198, 2.47], [.145, 2.42], [.177, 2.37],
                [.075, 2.235], [.025, 2.18]] as const;
            const lapel = points.map(([x, y]) => facingPoint(x * sign, y, .017));
            patch(collar, [lapel[4]!, lapel[0]!, lapel[1]!, lapel[2]!]);
            patch(collar, [lapel[4]!, lapel[2]!, lapel[3]!]);
            patch(collar, [lapel[4]!, lapel[5]!, lapel[0]!]);
            line(edge, [lapel[0]!, lapel[1]!, lapel[2]!, lapel[3]!, lapel[4]!], .004);
            const pocketY = long ? 1.78 : 1.94;
            const pocket = [[.117, pocketY], [.223, pocketY + .017],
                [.226, pocketY + .048], [.115, pocketY + .033]] as const;
            patch(tint(coat, .78), pocket.map(([x, y]) => facingPoint(x * sign, y, .014)));
            line(tint(coat, 1.16), pocket.slice(2).map(([x, y]) => facingPoint(x * sign, y, .018)), .004);
            line(edge, [hem + .01, hem + .10, 1.90, 2.03, 2.15].map((y) =>
                facingPoint(dimensions(y).gap * sign, y, .008)), .004);
        }
        if (long) {
            const belt = rings(edge, [[1.959, .272, .255, .012], [2.013, .271, .259, .012]], 40);
            parts.push(belt);
            soft("#cca06b", [0, 1.988, .281], [.036, .030, .011]);
            soft("#584033", [0, 1.988, .289], [.022, .016, .006]);
        }
        for (const y of long ? [1.69, 1.82, 2.10] : [1.83, 1.96, 2.09]) {
            const buttons = long ? [-.073, .073] : [.031];
            for (const x of buttons) soft(evening ? "#bd9a66" : "#966743", facingPoint(x, y, .014), [.012, .013, .007]);
        }
    } else if (style.top === 2) {
        const edge = tint(coat, .72);
        const wool = rings(coat, [[1.75, .421, .275], [1.88, .410, .276], [2.12, .409, .268],
            [2.36, .398, .240, .008], [2.51, .291, .194, .006], [2.62, .128, .133]], 48);
        wool.vertexColors = wool.vertices.map(([x, y, z], index): Vec3 => {
            const [nx, ny, nz] = wool.normals![index]!;
            const arc = Math.atan2(z, x);
            const fold = .052 * Math.sin(arc * 11 + y * 2.7) * (1 - smooth(2.28, 2.58, y));
            const light = .80 + .20 * Math.max(0, -.3 * nx + .8 * ny + .51 * nz) + fold;
            return [coatTone[0] * light, coatTone[1] * light, coatTone[2] * light];
        });
        parts.push(wool);
        fitRing(edge, [[1.75, .425, .278], [1.793, .424, .280], [1.823, .420, .278]]);
        for (let i = -4; i <= 4; i++) {
            const x = i * .077, z = .282 * Math.sqrt(1 - (x / .425) ** 2);
            line(accent, [[x - .026, 1.785, z], [x, 1.815, z + .006], [x + .024, 1.785, z]], .006);
        }
        const foldShade = tint(coat, .74);
        line(foldShade, [[-.281, 2.395, .182], [-.160, 2.302, .233], [-.062, 2.213, .267],
            [0, 2.171, .275], [.102, 2.242, .256], [.248, 2.374, .187]], .010);
        line(accent, [[-.266, 2.419, .176], [-.151, 2.328, .232], [-.052, 2.245, .267],
            [0, 2.205, .275], [.091, 2.268, .255], [.234, 2.393, .188]], .0045);
        soft("#ad814c", [0, 2.286, .273], [.035, .037, .013]);
        soft("#dec382", [0, 2.290, .284], [.021, .023, .007]);
    } else if (style.top) {
        const edge = style.top === 1 ? "#ceb586" : tint(coat, 1.37);
        const stitch = (points: [number, number][], width = .01) =>
            line(edge, points.map(([x, y]) => [x, y, front(x, y)]), width);
        if (style.top === 1) {
            for (const sign of [-1, 1]) {
                stitch([[sign * .174, 2.49], [sign * .142, 2.31], [sign * .116, 2.13]], .016);
                soft("#e4bd73", [sign * .116, 2.13, front(sign * .116, 2.13) + .01], [.021, .021, .011]);
            }
            stitch([[-.105, 2.03], [-.086, 1.91], [.085, 1.91], [.107, 2.03], [-.105, 2.03]], .008);
        } else if (style.top === 3) {
            for (const sign of [-1, 1]) {
                stitch([[sign * .143, 2.55], [sign * .104, 2.38], [sign * .029, 2.18]], .016);
                stitch([[sign * .065, 1.87], [sign * .185, 1.899]], .009);
            }
            for (const y of [1.94, 2.04, 2.14]) soft("#d1aa68", [.01, y, front(.01, y)], [.014, .014, .009]);
        } else {
            stitch([[-.057, 1.73], [-.032, 2.13], [.061, 2.45], [.121, 2.56]], .014);
            stitch([[-.203, 2.13], [-.082, 2.12]], .012);
            soft("#d8ba79", [.059, 2.44, front(.059, 2.44)], [.019, .013, .010]);
        }
    }

    if (style.footwear >= 2) {
        const plain = style.footwear === 2 ? "#e5d5ad" : "#b58d64";
        for (const sign of [-1, 1]) {
            for (const y of [.106, .151, .195]) {
                const x = sign * .147;
                line(plain, [[x - .030, y, front(x - .030, y)],
                    [x + .031, y + .011, front(x + .031, y + .011)]], .005);
            }
        }
    }

    if (style.accessory === 1) {
        line("#825333", [[-.175, 2.49, front(-.175, 2.49)], [-.079, 2.26, front(-.079, 2.26)],
            [.107, 1.99, front(.107, 1.99)], [.256, 1.726, front(.256, 1.726)]], .020);
        fitRing("#966240", [[1.38, .074, .076, .020, .295], [1.43, .106, .096, .020, .300],
            [1.67, .109, .093, .018, .300], [1.715, .080, .074, .017, .293]]);
        soft("#b78351", [.301, 1.645, .099], [.101, .065, .025]);
        soft("#e6be74", [.301, 1.594, .125], [.019, .020, .011]);
    } else if (style.accessory === 2) {
        const [[lx, ly], [rx, ry]] = fit.eyes;
        const z = Math.max(headDepth(lx, ly), headDepth(rx, ry)) + .021;
        const frame = name === "kit" ? "#a17b54" : "#554239";
        for (const [x, y] of fit.eyes) {
            const rim = lensRim(frame, [0, 0, 0]);
            rim.vertices = rim.vertices.map(([a, b, c]) => [x + a * .70, y + b * .62, z + c * .65]);
            parts.push(rim);
        }
        line(frame, [[lx + .04, ly, z], [0, (ly + ry) / 2 + .009, z + .009], [rx - .04, ry, z]], .006);
    } else if (style.accessory === 3) {
        const neck = fit.neck;
        const burgundy = "#6d3741";
        fitRing(burgundy, [[neck - .069, .119, .113], [neck - .039, .133, .125],
            [neck + .012, .116, .104], [neck + .032, .100, .095]]);
        line("#a46b71", [[-.086, neck - .032, .096], [0, neck - .042, .127],
            [.075, neck - .029, .101]], .004);
        soft(burgundy, [.038, neck - .049, .121], [.034, .026, .020]);
        fitRing("#59303b", [[neck - .155, .021, .010, .143, .053],
            [neck - .115, .027, .016, .141, .045], [neck - .050, .021, .012, .128, .037]]);
    } else if (style.accessory === 4) {
        const x = -.156, y = 2.31, z = front(x, y);
        soft("#70533b", [x, y, z], [.037, .043, .013]);
        soft("#e6be74", [x, y, z + .009], [.022, .028, .012]);
        soft("#fff2ba", [x, y + .004, z + .021], [.010, .012, .004]);
    }
    return parts;
}
