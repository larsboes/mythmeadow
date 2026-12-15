import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { appendAvatarFieldwear, appendAvatarMantle } from "./avatar-fieldwear";
import { ellipsoid, faceNormal, rgb, rings, smooth, smoothNormals, thread, tint, type Mesh, type Ring, type Vec3 } from "../mesh";

export type ArmBand = { x: number; z: number; rx: number; rz: number };

export function appendAvatarClothing(
    parts: Mesh[],
    style: Wardrobe,
    options: {
        coat: string;
        coatTone: Vec3;
        accent: string;
        lower: Vec3;
        shoeHex: string;
        front: (x: number, y: number) => number;
        armBand: (y: number, sign: -1 | 1) => ArmBand;
    },
) {
    const { coat, coatTone, accent, lower, shoeHex, front, armBand } = options;
    const soft = (color: string, center: Vec3, radii: Vec3) =>
        parts.push(ellipsoid([color, center, radii], { rings: 9, sides: 16 }));
    const fitRing = (color: string, profile: Ring[]) => parts.push(rings(color, profile, 24));
    const line = (color: string, points: Vec3[], width = .006) => parts.push(thread(color, points, width));

    if (style.top === 6) {
        const blouse = "#292a32";
        const skirt = coat;
        const skirtTone = coatTone;
        fitRing(blouse, [[1.92, .262, .212, .008], [2.16, .282, .228, .010],
            [2.44, .302, .208, -.005], [2.60, .142, .132, -.008]]);
        // Follow the shoulder slope. An inset neck band and a straight thread disappear into this loft.
        fitRing("#f4eee4", [[2.54, .208, .166, -.007], [2.59, .159, .143, -.008],
            [2.605, .144, .136, -.008], [2.63, .112, .114, -.008]]);
        for (const sign of [-1, 1]) {
            line("#1e1f24", [[.012 * sign, 2.532, .165], [.025 * sign, 2.479, .189],
                [.035 * sign, 2.43, .205]], .006);
        }
        soft("#d8ae64", [0, 2.535, .165], [.019, .018, .008]);
        const around = 64, rows = 20;
        const hem = 1.44, waist = 1.97;
        const pleats: Mesh = { color: skirt, vertices: [], faces: [], vertexColors: [] };
        for (let h = 0; h <= rows; h++) {
            const t = h / rows;
            const y = hem + (waist - hem) * t;
            const radiusW = .385 - t * .115;
            const radiusD = .268 - t * .054;
            for (let s = 0; s <= around; s++) {
                const angle = (s / around) * Math.PI * 2;
                const pleat = Math.sin(angle * 16) * .020 * (1 - t * .75);
                const x = Math.sin(angle) * (radiusW + pleat);
                const z = .012 + Math.cos(angle) * (radiusD + pleat);
                pleats.vertices.push([x, y, z]);
                const shade = .86 + .16 * Math.max(0, -.3 * Math.sin(angle) + .8 * Math.cos(angle)) + pleat * 2.5;
                pleats.vertexColors!.push([
                    Math.min(1, skirtTone[0] * shade),
                    Math.min(1, skirtTone[1] * shade),
                    Math.min(1, skirtTone[2] * shade),
                ]);
                if (h > 0 && s > 0) {
                    const d = h * (around + 1) + s;
                    const c = d - 1, b = d - around - 1, a = b - 1;
                    pleats.faces.push([a, b, c], [b, d, c]);
                }
            }
        }
        parts.push(smoothNormals(pleats));
        fitRing(tint(skirt, .75), [[1.91, .276, .222, .010], [1.99, .272, .218, .010]]);
        soft("#e0b96d", [-.055, 1.95, .232], [.013, .013, .008]);
        soft("#e0b96d", [.055, 1.95, .232], [.013, .013, .008]);
    } else if (style.top === 7) {
        fitRing(coat, [[1.73, .284, .213, .008], [1.81, .284, .222, .01],
            [1.99, .245, .201, .008], [2.12, .225, .185, .008], [2.31, .264, .204, .015],
            [2.46, .286, .209, .007], [2.54, .273, .168, -.002], [2.64, .125, .122, -.008],
            [2.75, .105, .106, -.006]]);
        for (const [y, w, d, z] of [[1.72, .29, .224, .008], [2.64, .124, .121, -.006]] as const) {
            fitRing(tint(coat, .87), [[y, w, d, z], [y + .053, w, d, z],
                [y + .068, w + .002, d + .002, z], [y + .074, w, d, z]]);
            for (let j = 0; j < 42; j++) {
                const x = w * Math.sin(j * Math.PI / 21), depth = z + d * Math.cos(j * Math.PI / 21);
                line(tint(coat, 1.09), [[x, y + .003, depth], [x, y + .065, depth]], .0025);
            }
        }
    } else if (style.top === 9) {
        const shirt = "#b7cee2";
        fitRing(shirt, [[1.72, .272, .206, .008], [2.46, .282, .196, -.006], [2.63, .122, .118, -.008]]);
        fitRing(tint(shirt, .92), [[2.59, .126, .122, -.008], [2.66, .114, .112, -.008]]);
        line("#6b2732", [[0, 2.58, .135], [0, 2.38, .210], [0, 2.16, .235]], .020);
        const vestRows = 22, vestAround = 48;
        const vest: Mesh = { color: coat, vertices: [], faces: [], vertexColors: [] };
        const sage = rgb("#5d6a4c"), cream = rgb("#d8d0be"), plum = rgb("#6d465a"), sky = rgb("#6f99ab");
        for (let h = 0; h <= vestRows; h++) {
            const t = h / vestRows;
            const y = 1.78 + t * .76;
            const shoulderTaper = smooth(.68, 1, t);
            const w = (.286 + Math.sin(t * Math.PI) * .020) * (1 - shoulderTaper * .22);
            const d = (.218 + Math.sin(t * Math.PI) * .016) * (1 - shoulderTaper * .26);
            const gap = t > .62 ? (t - .62) * .28 : .004;
            const start = Math.asin(Math.min(.95, gap / w));
            for (let s = 0; s <= vestAround; s++) {
                const angle = start + (2 * Math.PI - 2 * start) * s / vestAround;
                const x = Math.sin(angle) * w;
                const z = .008 - shoulderTaper * .014 + Math.cos(angle) * d;
                vest.vertices.push([x, y, z]);
                const band = Math.floor(t * 10);
                const motif = Math.abs(((s + band * 2) % 6) - 3) < 1.5;
                const pattern = band % 4 === 1 && motif ? plum : band % 4 === 2 ? sky : band % 4 === 3 && motif ? cream : sage;
                const shade = .84 + .16 * Math.max(0, -.3 * Math.sin(angle) + .8 * Math.cos(angle));
                vest.vertexColors!.push([pattern[0] * shade, pattern[1] * shade, pattern[2] * shade]);
                if (h > 0 && s > 0) {
                    const dd = h * (vestAround + 1) + s;
                    const c = dd - 1, b = dd - vestAround - 1, a = b - 1;
                    vest.faces.push([a, b, c], [b, dd, c]);
                }
            }
        }
        parts.push(smoothNormals(vest));
        fitRing("#4e5940", [[1.76, .289, .222, .008], [1.83, .288, .221, .008]]);
    } else if (style.top === 11 || style.top === 12 || style.top === 13) {
        const ivory = style.top === 11 || style.top === 12;
        const baseCloth = style.top === 13 ? "#1e1d22" : ivory ? "#ece6dc" : coat;
        const baseTone = rgb(baseCloth);
        const around = 56, rows = 26;
        const hem = 1.38, topY = style.top === 11 ? 2.52 : 2.38;
        const gown: Mesh = { color: baseCloth, vertices: [], faces: [], vertexColors: [] };
        for (let h = 0; h <= rows; h++) {
            const t = h / rows;
            const y = hem + (topY - hem) * t;
            const skirt = 1 - smooth(0, .56, t);
            const hip = Math.exp(-(((t - .30) / .16) ** 2));
            const bust = smooth(.58, .92, t);
            const w = .225 + .178 * skirt + .052 * hip + .054 * bust;
            const d = .19 + .083 * skirt + .027 * hip + .026 * bust;
            for (let s = 0; s <= around; s++) {
                const angle = (s / around) * Math.PI * 2;
                const fold = Math.cos(12 * angle + .42 * t);
                const x = Math.sin(angle) * (w + .015 * fold * skirt);
                const z = .010 + Math.cos(angle) * (d + .012 * fold * skirt);
                const neckline = style.top === 11 ? x * .26 : -.045 * Math.cos(angle) ** 2;
                gown.vertices.push([x, y + smooth(.87, 1, t) * neckline + .009 * skirt * fold, z]);
                let rgbColor = baseTone;
                if (style.top === 13) {
                    const gx = Math.abs(Math.sin(angle * 7 + (h % 2) * 1.5));
                    const gy = Math.abs(Math.sin(t * Math.PI * 6));
                    if (gx > .86 && gy > .72) rgbColor = [0.92, 0.89, 0.82];
                } else if (style.top === 12 && Math.abs(Math.sin(angle * 4)) > .94) {
                    rgbColor = [0.78, 0.74, 0.69];
                }
                const shade = .86 + .14 * Math.max(0, -.35 * Math.sin(angle) + .8 * Math.cos(angle)) + .10 * skirt * fold;
                gown.vertexColors!.push([rgbColor[0] * shade, rgbColor[1] * shade, rgbColor[2] * shade]);
                if (h > 0 && s > 0) {
                    const dd = h * (around + 1) + s;
                    const c = dd - 1, b = dd - around - 1, a = b - 1;
                    gown.faces.push([a, b, c], [b, dd, c]);
                }
            }
        }
        parts.push(smoothNormals(gown));
        const sash = style.top === 11 ? "#934441" : style.top === 12 ? "#b49360" : "#b34c43";
        fitRing(sash, [[1.995, .239, .207, .011], [2.021, .237, .202, .011], [2.05, .236, .201, .011]]);
        soft("#d8ae64", [.087, 2.024, .20], [.026, .021, .009]);
        if (style.top === 11) {
            for (let k = 0; k < 5; k++) {
                const f = k / 4;
                const fx = -.19 + f * .13, fy = 2.457 - f * .275, fz = .16 + f * .048;
                soft(k % 2 === 0 ? "#8e2226" : "#c89d4c", [fx, fy, fz], [.046, .042, .024]);
            }
        } else if (style.top === 12) {
            fitRing("#d8cfc2", [[2.35, .276, .212, .012], [2.40, .274, .210, .012]]);
            soft("#c89d4c", [0, 2.22, .236], [.014, .014, .008]);
        }
    } else if (style.top === 1 || style.top === 2 || style.top === 3 || style.top === 5 ||
        style.top === 8 || style.top === 10 || style.top === 14) {
        const long = style.top === 1;
        const evening = style.top === 3 || style.top === 5;
        const doubleBreasted = style.top === 5;
        const gentleman = style.top === 8;
        const denim = style.top === 10;
        const field = style.top === 14;
        const jacketHex = denim ? "#465d7a" : coat;
        const jacketTone = rgb(jacketHex);
        const hem = long ? 1.37 : doubleBreasted ? 1.56 : 1.65;
        const edge = tint(jacketHex, .60);
        const collar = doubleBreasted ? tint(jacketHex, .88) : evening ? "#2e222a" : tint(jacketHex, long ? 1.20 : .82);
        const shirt = gentleman ? "#b7cee2" : denim ? "#2e3139" : field ? "#d8d1c2" :
            doubleBreasted ? tint(jacketHex, .72) : long ? "#393735" : "#e6d6b6";
        const profile = [
            [hem, long ? .363 : .309, long ? .242 : .224, .003, long ? .059 : .024],
            [hem + .065, long ? .350 : .316, .237, .009, long ? .038 : .011],
            [1.87, .305, .241, .010, .004],
            [2.01, long ? .257 : .280, .253, .012, .002],
            [2.18, .287, .250, .012, .017],
            [2.32, .306, .236, .008, evening ? .072 : .054],
            [2.47, doubleBreasted ? .338 : .318, .215, -.009, evening ? .119 : .102],
            [2.55, doubleBreasted ? .292 : .276, .163, -.009, .125],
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
        const shell: Mesh = { color: jacketHex, vertices: [], faces: [], vertexColors: [] };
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
                const weave = (style.top === 2 || gentleman)
                    ? Math.cos(x * 60 + y * 64) * Math.sin(z * 61 - y * 47) * .040 : 0;
                const falloff = .89 + .11 * smooth(hem, 2.36, y);
                const shade = (light + weave) * falloff;
                shell.vertexColors!.push([jacketTone[0] * shade, jacketTone[1] * shade, jacketTone[2] * shade]);
                if (h > 0 && side > 0) {
                    const d = h * (around + 1) + side;
                    const c = d - 1, b = d - around - 1, a = b - 1;
                    shell.faces.push([a, b, c], [b, d, c]);
                }
            }
        }
        parts.push(smoothNormals(shell));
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
        if (gentleman) {
            patch("#6e1f27", [[-.088, 2.48, .178], [-.056, 2.02, .258], [.056, 2.02, .258], [.088, 2.48, .178]]);
            patch(shirt, [[-.056, 2.59, .128], [0, 2.36, .228], [.056, 2.59, .128]]);
            patch("#1f283b", [[-.020, 2.57, .158], [-.020, 2.35, .232], [0, 2.31, .240], [.020, 2.35, .232], [.020, 2.57, .158]]);
            for (const by of [2.10, 2.20, 2.30]) soft("#c8c2b8", [0, by, .260], [.009, .009, .005]);
            patch("#ede5d6", [[.145, 2.28, .225], [.205, 2.31, .206], [.198, 2.26, .209]]);
        } else if (denim) {
            patch("#262b35", [[-.095, 2.52, .162], [-.050, 2.10, .248], [.050, 2.10, .248], [.095, 2.52, .162]]);
            for (const x of [-.035, 0, .035]) line("#7a2d36", [[x, 2.48, .180], [x * .7, 2.14, .246]], .004);
            for (const y of [2.22, 2.34, 2.44]) line("#b8a882", [[-.06, y, .212], [.06, y, .212]], .0035);
        } else if (field) {
            for (const sign of [-1, 1]) {
                const chest = [[.10, 2.27], [.20, 2.28], [.20, 2.36], [.10, 2.35]] as const;
                patch(tint(jacketHex, .82), chest.map(([x, y]) => facingPoint(x * sign, y, .014)));
                soft("#b89552", facingPoint(.15 * sign, 2.31, .019), [.008, .008, .005]);
            }
        } else if (!long) {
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
            patch(tint(jacketHex, .78), pocket.map(([x, y]) => facingPoint(x * sign, y, .014)));
            line(tint(jacketHex, 1.16), pocket.slice(2).map(([x, y]) => facingPoint(x * sign, y, .018)), .004);
            line(edge, [hem + .01, hem + .10, 1.90, 2.03, 2.15].map((y) =>
                facingPoint(dimensions(y).gap * sign, y, .008)), .004);
        }
        if (long || doubleBreasted) {
            parts.push(rings(edge, [[1.959, .272, .255, .012], [2.013, .271, .259, .012]], 40));
            soft(doubleBreasted ? "#e2be6c" : "#cca06b", [0, 1.988, .281], [.036, .030, .011]);
            soft("#584033", [0, 1.988, .289], [.022, .016, .006]);
        }
        fitRing(collar, [[2.58, .134, .130, -.010], [2.65, .122, .122, -.012]]);
        for (const sign of [-1, 1] as const) {
            const arm = armBand(1.98, sign);
            fitRing(tint(jacketHex, .84), [[1.95, arm.rx, arm.rz, arm.z, arm.x], [2.01, arm.rx + .002, arm.rz + .002, arm.z, arm.x]]);
            soft(evening ? "#bd9a66" : "#966743", [arm.x + sign * (arm.rx + .002), 1.98, arm.z + arm.rz * .45], [.008, .008, .006]);
        }
        for (const y of long ? [1.69, 1.82, 2.10] : [1.83, 1.96, 2.09]) {
            const buttons = (long || doubleBreasted) ? [-.073, .073] : [.031];
            for (const x of buttons) soft(evening ? "#bd9a66" : "#966743", facingPoint(x, y, .014), [.012, .013, .007]);
        }
    }

    appendAvatarFieldwear(parts, style, coat, accent);
    appendAvatarMantle(parts, style, accent);
    if (style.bottom === 1) {
        const fabric = wardrobe.trousers[style.trousers] === "Signature" ? "#495c67" :
            `#${lower.map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("")}`;
        fitRing(fabric, [[.88, .404, .268], [1.26, .352, .250], [1.61, .277, .222], [1.72, .251, .203]]);
        fitRing(tint(fabric, .70), [[.88, .403, .270], [.93, .397, .269]]);
    } else if (style.bottom === 2) {
        for (const sign of [-1, 1]) fitRing("#626049",
            [[.92, .118, .127, .022, sign * .151], [1.18, .135, .156, .020, sign * .146],
                [1.50, .143, .169, .030, sign * .140]]);
    }
    if (style.footwear >= 1) {
        const plain = style.footwear === 3 ? "#46434d"
            : style.footwear === 4 ? "#d8b468"
            : "#b58d64";
        for (const sign of [-1, 1]) {
            const fx = sign * .148;
            fitRing("#221b18", [[.025, .074, .118, .038, fx], [.055, .072, .114, .036, fx]]);
            soft(tint(shoeHex, 1.15), [fx, .092, .095], [.054, .038, .068]);
            if (style.footwear >= 2) {
                const rows = style.footwear === 3 ? [.106, .151, .88] : style.footwear === 4 ? [.195] : [.106, .151, .195];
                for (const y of rows) {
                    const x = sign * .147;
                    line(plain, [[x - .030, y, front(x - .030, y)],
                        [x + .031, y + .011, front(x + .031, y + .011)]], .005);
                }
            }
        }
    }
}
