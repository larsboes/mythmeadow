import { characters, defaultWardrobe, wardrobe, type Wardrobe } from "../../../domain/characters";
import type { RigMesh } from "./avatar-rig";
import { longCut } from "./avatar-cuts";
import { castStudy } from "./avatar-cast";
import { appendAvatarAccessories } from "./avatar-accessories";
import { tailorIllustration } from "./avatar-illustration-fit";
import { tailorFigure } from "./avatar-tailoring";
import { bottomColor, illustratedPair, shoeFit } from "./avatar-separates";
import { appendAvatarClothing } from "./avatar-clothing";
import { appendAvatarHairAndHats, type AvatarFitting } from "./avatar-hair";
import { fitUnderlyingHair } from "./avatar-hair-fit";
import { hairProjection, overlaysFor, signatureFor, type SignatureMeshes, signatureParts } from "./avatar-signatures";
import { ellipsoid, mapVec3s, packVec3s, rgb, smooth, thread, tint, vec3At, type Mesh, type Positions, type Vec3 } from "../mesh";

/** Registration points for each illustrated base mesh and its variants. */
export const fittings = {
    linnea: { eyes: [[-.057, 2.898], [.057, 2.898]], boot: .21, scalp: 2.984, neck: 2.70, cut: 2.73, complexion: [241, 195, 161] },
    rowan: { eyes: [[-.057, 2.898], [.065, 2.898]], boot: .40, scalp: 2.99, neck: 2.70, cut: 2.73, complexion: [211, 153, 109] },
    jun: { eyes: [[-.051, 2.895], [.067, 2.895]], boot: .43, scalp: 3.005, neck: 2.72, cut: 2.746, complexion: [194, 136, 91] },
    mira: { eyes: [[-.049, 2.903], [.075, 2.903]], boot: .66, scalp: 3.014, neck: 2.72, cut: 2.75, complexion: [187, 124, 88] },
    ren: { eyes: [[-.059, 2.900], [.062, 2.900]], boot: .36, scalp: 3.002, neck: 2.70, cut: 2.736, complexion: [216, 163, 123] },
    mei: { eyes: [[-.054, 2.889], [.064, 2.889]], boot: .36, scalp: 3.002, neck: 2.70, cut: 2.731, complexion: [227, 174, 139] },
    kit: { eyes: [[-.056, 2.861], [.079, 2.867]], boot: .72, scalp: 2.987, neck: 2.63, cut: 2.691, complexion: [241, 183, 143] },
} as const;

function someVertex(points: Positions, test: (x: number, y: number, z: number) => boolean) {
    for (let o = 0; o < points.length; o += 3) if (test(points[o]!, points[o + 1]!, points[o + 2]!)) return true;
    return false;
}

export function avatarModel(appearance: number, selection: Wardrobe = defaultWardrobe, sources?: SignatureMeshes): RigMesh[] {
    const base = characters[appearance] ?? characters[0];
    const name = signatureFor(appearance) ?? "rowan";
    const signature = signatureFor(appearance, selection) ?? name;
    const baseParts = signatureParts(signature, selection, sources);
    // The illustrated overlay path below reshapes a single mesh. Keep all fitted rig groups intact.
    const study = castStudy(signature);
    if (study) return tailorFigure(study, baseParts, selection);
    // The alternate drawings wear ankle shoes, even on characters whose field boots reach the knee.
    const fit: AvatarFitting = signature === name ? fittings[name] : { ...fittings[name], boot: .32,
        drapedHair: (name === "mira" || name === "linnea") && hairProjection(signature) === "long",
        curlInset: hairProjection(signature) === "curls" ? .025 : 0 };
    const style = overlaysFor(appearance, selection, signature);
    if (style.onePiece) {
        style.top = [0, 11, 13, 17][style.onePiece]!;
        style.bottom = 0;
        style.trousers = 0;
    }
    if (!(style.top || style.headwear || style.face || style.hairStyle || style.eyes || style.marks ||
        style.trousers || style.footwear || style.accessory > 1 || style.bottom || style.outerwear ||
        style.eyewear || style.earrings || style.neckwear || style.bag || style.shoeDye || style.brows)) {
        return tailorIllustration(baseParts, style, fit);
    }

    const original = baseParts[0]!;

    const coat = wardrobe.coat[style.coat]?.color || base.coat;
    const hair = wardrobe.hair[style.hair]?.color || base.hair;
    const skin = wardrobe.skin[style.skin]?.color || base.skin;
    const accent = base.accent;
    const hat = style.headwear;
    const hatColor = wardrobe.hatDye[style.hatDye]?.color || coat;
    const cut = longCut(base.name, style.hairStyle);
    const hairstyle = cut?.illustration ?? style.hairStyle;
    const customHair = Boolean(style.hairStyle);
    const coatTone = rgb(coat);
    const hairTone = rgb(hair);
    const lower = style.onePiece === 3 ? rgb(wardrobe.coat[style.coat]?.color || "#4e6779") :
        rgb(bottomColor(style.trousers));
    const eye = rgb(wardrobe.eyes[style.eyes]?.color || "#71523a");
    const shoes = illustratedPair(style, fit.boot);
    const shoe = rgb(shoes.color);
    const alignFoot = style.footwear ? shoeFit(original) : undefined;
    const trousers = wardrobe.bottom[style.bottom] === "Trousers";
    const fullHem = style.bottom && someVertex(original.vertices, (x, y) => y > 1.24 && y < 1.34 && Math.abs(x) > .4);
    const sleevelessTop = style.top === 11 || style.top === 13;
    const armAxis = (sign: -1 | 1) => {
        let wx = 0, wz = 0, wn = 0, sx = 0, sz = 0, sn = 0;
        const points = original.vertices;
        for (let o = 0; o < points.length; o += 3) {
            const vx = points[o]!, vy = points[o + 1]!, vz = points[o + 2]!;
            if (vx * sign > .32 && vy >= 1.46 && vy <= 1.56) { wx += vx; wz += vz; wn++; }
            if (vx * sign > .24 && vy >= 2.38 && vy <= 2.48 && Math.abs(vz) < .10) { sx += vx; sz += vz; sn++; }
        }
        return {
            wx: wn ? wx / wn : sign * .48, wz: wn ? wz / wn : .05,
            sx: sn ? sx / sn : sign * .30, sz: sn ? sz / sn : -.01,
        };
    };
    const leftArm = sleevelessTop ? armAxis(-1) : undefined;
    const rightArm = sleevelessTop ? armAxis(1) : undefined;
    const colors: Vec3[] = [];
    const weights: number[] = [];
    const vertices = mapVec3s(original.vertices, (x, y, z, i): Vec3 => {
        const normal = vec3At(original.normals!, i);
        const source = vec3At(original.vertexColors!, i);
        const light = .72 + .28 * Math.max(0, -.36 * normal[0] + .74 * normal[1] + .56 * normal[2]);
        let color = source;
        let weight = original.textureWeights?.[i] ?? 1;
        const paint = (target: Vec3, strength: number, shade = light) => {
            if (strength < .001) return;
            color = [
                color[0] * (1 - strength) + target[0] * shade * strength,
                color[1] * (1 - strength) + target[1] * shade * strength,
                color[2] * (1 - strength) + target[2] * shade * strength,
            ];
            weight *= 1 - strength;
        };
        const [coatMask, hairMask, skinMask] = vec3At(original.paintMasks!, i);
        const cheek = smooth(fit.neck + .035, fit.neck + .13, y) * (1 - smooth(fit.eyes[0][1] - .04, fit.eyes[0][1] + .036, y));
        const jaw = smooth(fit.neck + .008, fit.neck + .06, y) * (1 - smooth(fit.neck + .07, fit.neck + .126, y));
        const faceWeight = smooth(.18, .62, skinMask) * smooth(.001, .09, z);
        const faceDelta = style.face === 1 ? .13 * cheek + .064 * jaw
            : style.face === 2 ? -.10 * cheek + .085 * jaw : 0;
        let [nextX, nextY, nextZ] = customHair ? fitUnderlyingHair([x, y, z], hairMask, fit, hairstyle) : [x, y, z];
        nextX *= 1 + faceDelta * faceWeight;
        if (style.face === 1) nextZ += (.012 * cheek - .008 * jaw) * faceWeight;
        if (style.face === 2) {
            nextZ += (.018 * jaw - .015 * cheek * smooth(.041, .09, Math.abs(x))) * faceWeight;
            nextY -= .014 * jaw * faceWeight;
        }
        if (customHair) {
            // Lower the illustration's original locks into the fitted silhouette without repainting skin.
            const fringe = smooth(fit.neck - .18, fit.neck + .06, y);
            const strength = fit.curlInset || fit.drapedHair ? .18 : .88;
            paint(hairTone, hairMask * fringe * strength, light * (.80 + source[1] * .26));
        }
        if ((style.marks === 2 || style.marks === 3) && z > .03) {
            const jawY = fit.neck + .065;
            const beardMask = smooth(jawY - .03, jawY + .018, y) * (1 - smooth(jawY + .065, jawY + .105, y)) *
                (1 - smooth(.072, .112, Math.abs(x))) * smooth(.03, .085, z);
            const lipMask = (1 - smooth(.010, .026, Math.abs(y - (fit.eyes[0][1] - .095)))) *
                (1 - smooth(.028, .052, Math.abs(x))) * smooth(.09, .14, z);
            const facial = Math.max(beardMask, lipMask * .85);
            const strength = style.marks === 3 ? .62 : .28;
            paint(hairTone, facial * strength, light * .85);
        }
        if (style.eyes && z > .075 && Math.abs(x) < .10 && Math.abs(y - 2.89) < .07) {
            const iris = Math.max(...fit.eyes.map(([cx, cy]) =>
                1 - smooth(.34, 1, Math.hypot((x - cx) / .017, (y - cy) / .016))));
            const brightness = (source[0] + source[1] + source[2]) / 3;
            paint(eye, iris * smooth(.16, .28, brightness) * (1 - smooth(.49, .68, brightness)), light);
        }
        if (style.top) {
            // Keep the fitted arms, hands and neck. Draw the tailored torso in
            // its own layer and use matching cloth on the original sleeve shape.
            const core = 1 - smooth(.26, .36, Math.abs(x));
            const gownOrSkirt = style.top === 6 || style.top >= 11 && style.top <= 13;
            const torso = (style.top === 1 || gownOrSkirt
                ? smooth(1.34, 1.53, y) : smooth(1.54, 1.75, y)) *
                (1 - smooth(2.50, 2.66, y));
            nextX *= 1 - core * torso * .22;
            nextZ *= 1 - core * torso * .56;
            const shortTop = style.top >= 15 || style.top === 7 || style.top === 9 || style.top === 10 || style.top === 14;
            if (shortTop) {
                const oldHem = core * smooth(.52, .86, coatMask) * smooth(1.17, 1.35, y) * (1 - smooth(1.53, 1.76, y));
                nextX *= 1 - oldHem * .14;
                nextZ *= 1 - oldHem * .28;
                paint(lower, oldHem * .91, light);
            }
            const sleeveless = sleevelessTop;
            const sleeveEnd = sleeveless
                ? 1.59 + Math.max(0, Math.abs(x) - .42) * .10
                : style.top === 9 || style.top === 10 || style.top === 12
                ? 1.66 + Math.max(0, Math.abs(x) - .42) * .12
                : 1.97 + Math.max(0, Math.abs(x) - .42) * .18;
            const sleeveTop = style.top === 9 || style.top === 10 || style.top === 12 ? 2.71 : 2.66;
            const sleeve = smooth(sleeveEnd - .02, sleeveEnd + .045, y) * (1 - smooth(sleeveTop - .10, sleeveTop, y));
            const armStart = y < 2.00 ? .34 : .24;
            const armSlim = sleeveless
                ? smooth(armStart, armStart + .07, Math.abs(x)) * smooth(1.56, 1.64, y) * (1 - smooth(2.50, 2.62, y))
                : 0;
            if (armSlim > .001) {
                const axis = x < 0 ? leftArm! : rightArm!;
                const t = Math.max(0, Math.min(1, (y - 1.51) / .92));
                const ax = axis.wx + (axis.sx - axis.wx) * t;
                const az = axis.wz + (axis.sz - axis.wz) * t;
                const dx = nextX - ax, dz = nextZ - az;
                const r = Math.hypot(dx, dz);
                const maxR = .044 + .014 * t;
                if (r > maxR) {
                    const pull = 1 - armSlim * (1 - maxR / r);
                    nextX = ax + dx * pull;
                    nextZ = az + dz * pull;
                }
            }
            const clothLight = .82 + .17 * Math.max(0, -.38 * normal[0] + .61 * normal[1] + .65 * normal[2]);
            const sleeveColor =
                sleeveless ? rgb(skin) :
                style.top === 6 ? rgb("#292a32") :
                style.top === 9 ? rgb("#b7cee2") :
                style.top === 10 ? rgb("#465d7a") :
                style.top === 12 ? rgb("#ece6dc") :
                style.top === 16 ? rgb("#dfd4bf") :
                style.top === 17 ? rgb("#b5ab88") : coatTone;
            const sleeveMask = sleeveless
                ? Math.max(smooth(.25, .65, coatMask), armSlim * (1 - smooth(.45, .85, skinMask)))
                : sleeveEnd < 1.9 ? smooth(.25, .65, coatMask) : 1;
            paint(sleeveColor, sleeve * sleeveMask * (sleeveless ? .96 : .995), clothLight);
            paint(lower, core * smooth(1.31, 1.49, y) * (1 - smooth(1.72, 1.87, y)), light);
        }
        if (style.trousers || style.footwear || style.bottom || style.shoeDye || style.onePiece) {
            const sole = shoes.height;
            const leg = smooth(sole - .02, sole + .045, y) * (1 - smooth(1.34, 1.55, y));
            if (style.trousers || style.onePiece === 3) paint(lower, leg * .90, light * (.72 + source[1] * .48));
            else if (style.footwear) paint(lower, leg * (1 - smooth(fit.boot, fit.boot + .07, y)) * .89);
            if (style.bottom) {
                // Tuck the old illustrated hem into the new waist. Keep hands outside the garment.
                const flare = fullHem ? smooth(1.76, 1.38, y) : 0;
                const edge = smooth(.43 + .09 * flare, .32 + .15 * flare, Math.abs(x));
                const tuck = smooth(.92, 1.22, y) * smooth(2.07, 1.9, y) * edge;
                nextX *= 1 - .35 * tuck;
                nextZ *= 1 - .53 * tuck;
                if (trousers || style.bottom === 2) {
                    paint(lower, tuck, light);
                    nextY += Math.max(0, 1.52 - y) * .9 * smooth(.15, .043, Math.abs(x)) * smooth(1, 1.18, y);
                }
            }
            if (trousers && y > sole) {
                const inside = smooth(sole, sole + .09, y) * smooth(1.22, .94, y);
                nextX += ((x < 0 ? -.165 : .165) - nextX) * .54 * inside;
                nextZ *= 1 - inside * .5;
                paint(lower, leg);
            } else if ((style.bottom || style.onePiece === 1 || style.onePiece === 2) && y > sole) {
                const bareLeg = smooth(sole - .02, sole + .05, y) * (1 - smooth(1.08, 1.17, y));
                paint(rgb(skin), bareLeg, .48 + .5 * light);
            }
            if (style.footwear || style.shoeDye) {
                const boot = (1 - smooth(sole, sole + .036, y));
                paint(shoe, boot * .92, light * (.69 + source[0] * .58));
                if (alignFoot && y < 1.08) [nextX, nextY, nextZ] = alignFoot(x, y, z);
            }
        }
        colors.push(color);
        weights.push(weight);
        return [nextX, nextY, nextZ];
    });
    const parts: Mesh[] = [{ ...original, vertices, faces: original.faces, vertexColors: packVec3s(colors),
        textureVertices: original.vertices, textureWeights: Float64Array.from(weights) }];
    const soft = (color: string, center: Vec3, radii: Vec3) =>
        parts.push(ellipsoid([color, center, radii], { rings: 9, sides: 16 }));
    const line = (color: string, points: Vec3[], width = .006) => parts.push(thread(color, points, width));
    const surfaceDepth = (x: number, y: number, surface: Mesh) => {
        let nearest = -.15;
        const points = surface.vertices;
        for (let o = 0; o < points.length; o += 3) {
            const vx = points[o]!, vy = points[o + 1]!, vz = points[o + 2]!;
            if (Math.abs(vx - x) <= .026 && Math.abs(vy - y) <= .024 && vz <= .31) nearest = Math.max(nearest, vz);
        }
        return nearest + .007;
    };
    const headDepth = (x: number, y: number) => surfaceDepth(x, y, parts[0]!);

    const { hairLock, hairEnd } = appendAvatarHairAndHats(parts, style, fit, {
        hair, hairTone, accent, hatColor, customHair, hairstyle, hat, shoulderLength: !!cut,
    });

    const armBand = (y: number, sign: -1 | 1) => {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        const points = parts[0]!.vertices;
        for (let o = 0; o < points.length; o += 3) {
            const vx = points[o]!, vy = points[o + 1]!, vz = points[o + 2]!;
            if (Math.abs(vy - y) <= .055 && vx * sign >= .25) {
                if (vx < minX) minX = vx;
                if (vx > maxX) maxX = vx;
                if (vz < minZ) minZ = vz;
                if (vz > maxZ) maxZ = vz;
            }
        }
        if (!Number.isFinite(minX)) return { x: sign * .42, z: -.01, rx: .064, rz: .064 };
        return {
            x: (minX + maxX) / 2,
            z: (minZ + maxZ) / 2,
            rx: Math.max(.048, (maxX - minX) / 2 + .007),
            rz: Math.max(.048, (maxZ - minZ) / 2 + .007),
        };
    };

    if (style.marks === 1) {
        for (const sign of [-1, 1]) {
            const y = fit.eyes[0][1] - .066;
            const x = .108 * sign;
            for (const dx of [-.017, 0, .017]) {
                const xx = x + dx, yy = y + Math.abs(dx) * .24;
                soft(tint(skin, .56), [xx, yy, headDepth(xx, yy)], [.0045, .0035, .004]);
            }
        }
    } else if (style.marks === 3) {
        // Sculpted trimmed gentleman's beard & mustache
        const jaw = fit.neck + .055;
        hairLock([
            [jaw - .038, .048, .048, .092],
            [jaw - .015, .076, .068, .078],
            [jaw + .012, .088, .074, .062],
        ], 18);
        line(hair, [[-.044, fit.eyes[0][1] - .092, headDepth(-.044, fit.eyes[0][1] - .092)],
            [0, fit.eyes[0][1] - .085, headDepth(0, fit.eyes[0][1] - .085) + .004],
            [.044, fit.eyes[0][1] - .092, headDepth(.044, fit.eyes[0][1] - .092)]], .0095);
    } else if (style.marks === 4) {
        const mx = -.072, my = fit.eyes[0][1] - .082;
        soft("#2d1f1c", [mx, my, headDepth(mx, my)], [.005, .005, .003]);
    }
    if (style.brows) {
        for (const [ex, ey] of fit.eyes) {
            const y = ey + .043;
            const arch = style.brows === 2 ? .004 : .012;
            const ends = [ex - .026, ex + .026] as const;
            line(tint(hair, .78), [[ends[0], y, headDepth(ends[0], y)], [ex, y + arch, headDepth(ex, y + arch)],
                [ends[1], y, headDepth(ends[1], y)]], style.brows === 3 ? .008 : .0045);
        }
    }
    if (style.eyes) {
        for (const [ex, ey] of fit.eyes) {
            const ez = headDepth(ex, ey) + .004;
            soft("#fff9ee", [ex - .007, ey + .007, ez], [.0045, .0045, .003]);
        }
    }

    const garmentStart = parts.length;
    appendAvatarClothing(parts, style, { coat, accent, lower, shoes, armBand });
    const garmentEnd = parts.length;
    const clothedFront = (x: number, y: number) => Math.max(...parts.map((part) => surfaceDepth(x, y, part)));
    appendAvatarAccessories(parts, style, fit, name, clothedFront, headDepth, armBand);
    return tailorIllustration(parts, style, fit, { hairEnd, garmentStart, garmentEnd });
}
