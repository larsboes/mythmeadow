import type { Wardrobe } from "../../../domain/characters";
import { ellipsoid, mapVec3s, rings, smooth, thread, tint, vec3At, type Mesh, type Ring, type Vec3 } from "../mesh";
import { headCenter } from "./avatar-clip-fit";

export type AvatarFitting = {
    eyes: readonly [readonly [number, number], readonly [number, number]];
    boot: number;
    scalp: number;
    neck: number;
    cut: number;
    /** Inset of a replacement lock where it meets a continuous painted curl. */
    curlInset?: number;
    /** Long illustrated locks share their surface with the face and the shoulders. */
    drapedHair?: boolean;
    complexion: readonly [number, number, number];
};

export function appendAvatarHairAndHats(
    parts: Mesh[],
    style: Wardrobe,
    fit: AvatarFitting,
    options: {
        hair: string;
        hairTone: Vec3;
        accent: string;
        hatColor: string;
        customHair: boolean;
        hairstyle: number;
        shoulderLength: boolean;
        hat: number;
    },
) {
    const { hair, hairTone, accent, hatColor, customHair, hairstyle, hat } = options;
    const soft = (color: string, center: Vec3, radii: Vec3) =>
        parts.push(ellipsoid([color, center, radii], { rings: 9, sides: 16 }));
    const fitRing = (color: string, profile: Ring[]) => parts.push(rings(color, profile, 24));
    const line = (color: string, points: Vec3[], width = .006) => parts.push(thread(color, points, width));

    const scalp = fit.scalp - .045;
    const tucked = hat >= 2;
    const crownRoom = hat === 3 ? .61 : .39;
    const crownY = (y: number) => tucked && y > scalp ? scalp + (y - scalp) * crownRoom : y;
    // Clear the back of procedural tops, gowns, coats, and capes so long hair drapes over them.
    const shoulderRoom = style.outerwear ? .105 : style.top ? .078 : .022;
    const trim = tint(hair, 1.32);

    const hairLock = (profile: Ring[], segments = 20) => {
        const fitted = profile.map(([y, xRadius, zRadius, z = 0, x = 0]): Ring => {
            const collar = (1 - smooth(scalp - .48, scalp - .08, y)) * shoulderRoom;
            const side = x < 0 ? -1 : 1;
            const crownTuck = tucked && y > scalp ? (hat === 3 ? .92 : .80) : 1;
            return [crownY(y), xRadius * crownTuck, zRadius * crownTuck, z < -.06 ? z - collar : z,
                Math.abs(x) > .085 ? x + side * collar : x];
        });
        const mesh = rings(hair, fitted, segments);
        mesh.vertexColors = mapVec3s(mesh.vertices, (_x, y, _z, index): Vec3 => {
            const [nx, ny, nz] = vec3At(mesh.normals!, index);
            const strand = Math.sin(17 * Math.atan2(nx, nz) + (y - fit.scalp) * 5);
            const sheen = Math.max(0, -.55 * nx + .68 * ny + .48 * nz);
            const shade = fit.curlInset ? .74 + .58 * sheen + strand * .21 + .15 * Math.sin(66 * y + nx * 2) :
                .76 + .32 * sheen + strand * .042;
            return [Math.min(1, hairTone[0] * shade), Math.min(1, hairTone[1] * shade), Math.min(1, hairTone[2] * shade)];
        });
        parts.push(mesh);
    };

    if (customHair) {
        if (fit.drapedHair && [1, 2, 3, 7, 8].includes(hairstyle)) {
            // Let the painting supply the crown. Taper separate locks from behind the ears
            // instead of laying a second, flat fringe over the portrait.
            const bob = hairstyle === 3;
            const fall = options.shoulderLength ? .74 : bob ? .24 : hairstyle === 2 ? .35 : .47;
            for (const sign of [-1, 1]) for (const layer of [0, 1, 2]) {
                const path: Ring[] = [];
                for (let i = 0; i <= 16; i++) {
                    const t = i / 16;
                    const wave = Math.sin(t * (hairstyle === 2 ? 11 : 6) + layer + sign*.4);
                    const root = smooth(.46, 1, t);
                    const width = .001 + .025 * smooth(0, .45, t) * (1 - .8 * root);
                    const x = .117 + .032 * Math.sin(t * Math.PI) + wave * (bob ? .009 : .018) - .045 * root;
                    const z = -.021 - .044 * layer + .017 * wave + .018 * root;
                    path.push([scalp + .048 - (1-t)*(fall + .03*layer), width, width*1.14, z, sign*x]);
                }
                hairLock(path, 12);
            }
        } else if (hairstyle === 1 || hairstyle === 2 || hairstyle === 7 || hairstyle === 8) {
            const long = hairstyle !== 2;
            const wave = hairstyle === 2 ? .028 : hairstyle === 1 ? .016 : .005;
            const drop = options.shoulderLength ? .69 : long ? .48 : .34;
            for (const sign of [-1, 1]) {
                hairLock([
                    [scalp - .12, .024, .028, .122, sign * .115],
                    [scalp - .04, .036, .036, .118, sign * .092],
                    [scalp + .03, .042, .040, .092, sign * .058],
                    [scalp + .07, .032, .036, .045, sign * .025],
                ], 14);
                const inset = fit.curlInset ?? 0;
                const sideDrop = inset && !options.shoulderLength ? .30 : drop;
                hairLock([
                    inset ? [scalp - sideDrop, .003, .005, -.105, sign * (.121 - inset)] :
                        [scalp - sideDrop, .018, .022, .020, sign * (.145 + wave)],
                    [scalp - sideDrop * .65, .044, .048, inset ? -.063 : -.005, sign * (.152 + wave * .6 - inset)],
                    [scalp - sideDrop * .32, .052, .056, -.028, sign * .148],
                    [scalp + .01, .048, .055, -.035, sign * .118],
                ], 16);
            }
            if (fit.curlInset) {
                // Extend the painted ends with overlapping locks, not a flat hem behind the neck.
                for (let i = -3; i <= 3; i++) {
                    const path: Ring[] = [];
                    const length = drop - .008 * i * i + .018 * Math.sin(i * 2);
                    for (let j = 0; j <= 14; j++) {
                        const t = j / 14;
                        const phase = 17 * t + 1.7 * i;
                        const radius = .002 + .031 * smooth(0, .42, t);
                        const x = .038 * i + wave * Math.sin(phase);
                        const z = -.166 + .003 * i * i + wave * Math.cos(phase);
                        path.push([scalp - length * (1 - t), radius, radius, z, x]);
                    }
                    hairLock(path, 12);
                }
            } else {
                hairLock([
                    [scalp - drop * .96, .118, .042, -.142],
                    [scalp - drop * .50, .150, .058, -.152],
                    [scalp - drop * .15, .156, .064, -.142],
                    [scalp + .05, .132, .058, -.104],
                ], 22);
            }
        } else if (hairstyle === 3) {
            for (const sign of [-1, 1]) {
                hairLock([
                    [scalp - .221, .028, .038, .046, sign * .150],
                    [scalp - .195, .051, .050, .055, sign * .151],
                    [scalp - .100, .060, .061, .016, sign * .141],
                    [scalp - .010, .056, .067, -.011, sign * .127],
                    [scalp + .057, .038, .051, -.009, sign * .088],
                ], 16);
            }
            hairLock([
                [scalp - .01, .095, .026, .122],
                [scalp + .04, .105, .034, .102],
                [scalp + .07, .085, .032, .065],
            ], 16);
            hairLock([
                [scalp - .244, .126, .039, -.101],
                [scalp - .214, .165, .059, -.104],
                [scalp - .111, .160, .073, -.116],
                [scalp + .058, .138, .063, -.080],
            ], 20);
        } else if (hairstyle === 4 || hairstyle === 6) {
            const slick = hairstyle === 6;
            hairLock([
                [scalp + .035, .105, .108, .015, slick ? 0 : .016],
                [scalp + .078, .095, .112, .030, slick ? 0 : .018],
                [scalp + .108, .068, .088, .028, slick ? 0 : .010],
                [scalp + .120, .030, .045, .012, 0],
            ], 20);
            if (!slick) {
                hairLock([
                    [scalp + .018, .022, .024, .128, -.068],
                    [scalp + .052, .038, .036, .115, -.018],
                    [scalp + .082, .042, .040, .085, .038],
                ], 14);
            }
        }
        if (hairstyle === 5) {
            hairLock([
                [scalp + .02, .112, .104, -.018],
                [scalp + .075, .092, .092, -.025],
                [scalp + .105, .045, .050, -.030],
            ], 18);
            const tuck = tucked ? .035 : 0;
            soft(accent, [0, crownY(scalp + .055) - tuck, -.180], [.063, .028, .044]);
            const ponyProfile: Ring[] = [[scalp - .64, .009, .011, -.237, .051],
                [scalp - .56, .035, .027, -.253, .035], [scalp - .47, .052, .047, -.281, .016],
                [scalp - .36, .066, .057, -.292, -.002], [scalp - .25, .078, .065, -.293, -.014],
                [scalp - .16, .077, .066, -.279, -.016], [scalp - .077, .073, .061, -.245, -.013],
                [scalp - .017, .064, .055, -.210, -.006], [scalp + .034, .055, .051, -.183]];
            const pony = rings(hair, ponyProfile.map(([y, xRadius, zRadius, z = 0, x = 0]): Ring =>
                [crownY(y) - tuck, xRadius, zRadius, z - shoulderRoom * (1 - smooth(scalp - .45, scalp - .18, y)), x]), 48);
            pony.vertexColors = mapVec3s(pony.vertices, (_x, y, _z, index): Vec3 => {
                const [nx, ny, nz] = vec3At(pony.normals!, index);
                const strand = Math.sin(19 * Math.atan2(nx, nz) + (y - scalp) * 4);
                const sweep = Math.max(0, -.73 * nx + .52 * ny - .35 * nz);
                const shade = .78 + .33 * sweep + strand * .036;
                return [Math.min(1, hairTone[0] * shade), Math.min(1, hairTone[1] * shade),
                    Math.min(1, hairTone[2] * shade)];
            });
            parts.push(pony);
            const strand: Vec3[] = [[-.033, scalp + .008, -.227], [-.057, scalp - .106, -.280],
                [-.059, scalp - .232, -.339], [-.034, scalp - .363, -.343], [-.008, scalp - .477, -.319]];
            line(trim, strand.map(([x, y, z]) =>
                [crownY(y) === y ? x : x * .94, crownY(y) - tuck, z - shoulderRoom * (1 - smooth(scalp - .45, scalp - .18, y))]), .0034);
        }
        if (hairstyle >= 9) {
            // Keep the crown cap above cheek/ear level and cover the back of the head with a separate nape shell.
            hairLock([
                [scalp - .015, .138, .124, -.028],
                [scalp + .022, .154, .136, -.016],
                [scalp + .062, .122, .110, -.010],
                [scalp + .086, .038, .042, -.008],
            ]);
            hairLock([
                [scalp - .105, .106, .044, -.108],
                [scalp - .040, .132, .056, -.104],
                [scalp + .025, .136, .058, -.084],
            ], 18);
            if (hairstyle === 9) {
                const puffTuck = tucked ? .82 : 1;
                for (let i = 0; i < 13; i++) {
                    const angle = i / 13 * Math.PI * 2, wave = Math.sin(i * 2.68);
                    const edge = Math.abs(Math.sin(angle));
                    soft(i % 3 === 0 ? tint(hair, 1.18) : hair,
                        [Math.sin(angle) * (.126 + wave * .006) * puffTuck, crownY(scalp + .063 - edge * .025 + wave * .008), Math.cos(angle) * .112 * puffTuck],
                        [.048 - wave * .005, tucked ? .025 : .048 + wave * .008, .046 * puffTuck]);
                }
                for (const [x, z, y] of [[-.065, .035, .095], [.008, -.009, .107], [.060, .016, .092]] as const) {
                    soft(tint(hair, 1.08), [x * puffTuck, crownY(scalp + y), z * puffTuck], [.055 * puffTuck, tucked ? .024 : .044, .054 * puffTuck]);
                }
            } else if (hairstyle === 13) {
                for (let i = -3; i <= 3; i++) {
                    const x = i * .031;
                    hairLock([[scalp + .018, .026, .037, .081, x],
                        [scalp + .091 - x*x*3, .035, .064, .088, x - .017],
                        [scalp + .144 - x*x*4, .024, .061, .041, x - .029],
                        [scalp + .134 - x*x*4, .006, .012, -.022, x - .036]], 12);
                }
            } else if (hairstyle === 10) {
                soft(hair, [0, scalp - .055, -.185], [.096, .085, .085]);
                fitRing(accent, [[scalp - .094, .051, .062, -.173], [scalp - .080, .063, .070, -.173]]);
            } else if (hairstyle === 12) {
                for (const sign of [-1, 1]) {
                    const curve = (t: number) => [.146 + .067 * t + shoulderRoom * t, -.041 + .15 * t] as const;
                    for (let strand = 0; strand < 3; strand++) {
                        // Profile proceeds upward; broad roots taper toward each tie.
                        const braid = Array.from({ length: 21 }, (_, i): Ring => {
                            const t = 1 - i / 20, [x, z] = curve(t);
                            const gauge = .031 - t * .019, spiral = t * 16 + strand * Math.PI * 2 / 3;
                            return [scalp - .091 - t * .444, gauge, gauge * .94,
                                z + gauge * .74 * Math.cos(spiral), (x + gauge * .79 * Math.sin(spiral)) * sign];
                        });
                        parts.push(rings(strand === 1 ? tint(hair, 1.21) : hair, braid, 9));
                    }
                    const [x, z] = curve(.94);
                    soft(accent, [sign * x, scalp - .514, z], [.025, .013, .021]);
                }
            }
        }
        if (hairstyle === 8) {
            soft(accent, [0, scalp - .034, -.207], [.047, .026, .017]);
            line(accent, [[-.023, scalp - .032, -.211], [-.059, scalp - .067, -.224],
                [-.066, scalp - .132, -.230]], .009);
            line(accent, [[.022, scalp - .035, -.213], [.051, scalp - .078, -.222],
                [.042, scalp - .124, -.231]], .008);
        }
    }

    const hairEnd = parts.length;
    if (hat >= 2) {
        const [headX, headZ] = headCenter(parts[0], fit.scalp);
        const crown = scalp + .102;
        if (hat === 2) {
            fitRing(hatColor, [[crown - .022, .235, .195, .008], [crown - .010, .250, .210, .008],
                [crown + .005, .162, .148]]);
            fitRing(hatColor, [[crown + .005, .158, .144], [crown + .075, .156, .141], [crown + .082, .035, .035]]);
            fitRing("#252328", [[crown + .008, .162, .148], [crown + .028, .161, .147]]);
            for (const sign of [-1, 1]) {
                soft("#f4efe6", [sign * .054, crown + .052, .152], [.040, .022, .014]);
                soft("#272b34", [sign * .054, crown + .052, .162], [.031, .016, .008]);
            }
            line("#f4efe6", [[-.02, crown + .056, .160], [.02, crown + .056, .160]], .007);
        } else if (hat === 3) {
            const beret = crown - .020;
            fitRing(hatColor, [[beret - .040, .178, .148, -.010], [beret + .010, .225, .192, -.018, .025],
                [beret + .062, .202, .174, -.018, .032], [beret + .095, .040, .036, -.015, .028]]);
            soft(tint(hatColor, .65), [.028, beret + .105, -.015], [.016, .022, .016]);
        } else if (hat === 4) {
            fitRing(tint(hatColor, .73), [[crown - .054, .193, .159, .009],
                [crown - .031, .203, .173, .017], [crown + .032, .187, .173, .014],
                [crown + .081, .103, .127, -.006], [crown + .088, .021, .046, -.012]]);
            soft(tint(hatColor, .57), [0, crown - .043, .140], [.151, .024, .110]);
            line(tint(hatColor, 1.22), [[-.142, crown + .022, .102], [-.075, crown + .061, .133],
                [0, crown + .077, .141], [.079, crown + .058, .136], [.143, crown + .020, .105]], .005);
        } else if (hat === 5) {
            const brim = style.hatDye ? hatColor : "#a8292b";
            fitRing(brim, [[crown - .042, .375, .315, .010, -.015], [crown - .026, .395, .332, .012, -.015],
                [crown + .005, .172, .156, -.004, -.010]]);
            fitRing(tint(brim, .85), [[crown + .005, .168, .152, -.004, -.010],
                [crown + .075, .154, .142, -.006, -.010], [crown + .086, .035, .035, -.006, -.010]]);
            fitRing(tint(brim, .58), [[crown + .008, .174, .158, -.004, -.010], [crown + .026, .171, .155, -.004, -.010]]);
            line(tint(brim, 1.15), [[.14, crown + .015, .04], [.27, crown + .035, .01], [.36, crown + .025, -.04]], .007);
        } else if (hat === 6) {
            const straw = style.hatDye ? hatColor : "#1c1b20";
            fitRing(straw, [[crown - .030, .295, .255, .012, .018], [crown - .015, .315, .270, .012, .018],
                [crown + .006, .165, .150, -.002, .012]]);
            fitRing(tint(straw, 1.20), [[crown + .006, .162, .147, -.002, .012],
                [crown + .076, .148, .136, -.004, .012], [crown + .085, .032, .032, -.004, .012]]);
            fitRing("#c8a862", [[crown + .010, .166, .151, -.002, .012], [crown + .022, .165, .150, -.002, .012]]);
        }
        // Center procedural headwear on the illustrated head's actual (x, z) center so hats sit evenly in profile.
        if (headX || headZ) {
            for (let i = hairEnd; i < parts.length; i++) {
                const mesh = parts[i]!;
                mesh.vertices = mapVec3s(mesh.vertices, (vx, vy, vz): Vec3 => [vx + headX, vy, vz + headZ]);
            }
        }
    }
    return { hairLock, hairEnd };
}
