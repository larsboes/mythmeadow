import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { adjustment } from "../../../domain/tailoring";
import { ellipsoid, faceCount, mapVec3s, rgb, rings, smooth, smoothNormals, vec3At, type Mesh, type Ring, type Vec3 } from "../mesh";
import type { Study } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";

const hairPanels = new Set(["smooth", "ringlets", "braid", "clip", "pins", "waves", "tresses"]);

/** Hair dye identifies whole triangles on the fitted exports, never a painted region of the face.
 * Keep the original buffers for UVs and undo. Only the visible index list changes. */
function removeHair(mesh: FittedMesh): FittedMesh {
    const { paintMasks, hairTrim } = mesh;
    const kept: number[] = [];
    for (let i = 0; i < faceCount(mesh); i++) {
        if (paintMasks![3 * mesh.faces[3 * i]! + 1] || hairTrim?.some(([start, end]) => i >= start && i < end)) continue;
        kept.push(mesh.faces[3 * i]!, mesh.faces[3 * i + 1]!, mesh.faces[3 * i + 2]!);
    }
    return { ...mesh, faces: Uint32Array.from(kept) };
}

/** Loose lengths use the same shoulder clearance and motion as the authored tresses. */
export function hasLengths(cut: number) {
    return [1, 2, 5, 7, 8, 12].includes(cut);
}

export function salonFit(study: Study, parts: FittedMesh[], style: Wardrobe): FittedMesh[] {
    const kept: FittedMesh[] = [];
    for (const mesh of parts) {
        if (mesh.panel && hairPanels.has(mesh.panel)) continue;
        if (study.key === "mira-festival" && mesh.panel === "sprigs") continue;
        kept.push(!mesh.panel && mesh.binding === "body" || mesh.panel === "hat" ? removeHair(mesh) : mesh);
    }
    const brim = kept.some(part => part.panel === "hat") || study.key === "rowan-keeper" || study.key === "rowan-linen";
    const cut = style.hairStyle;
    const dye = wardrobe.hair[style.hair]?.color;
    const tone = dye ? rgb(dye) : study.recipe.pigments.hair.map(value => value / 255);
    const shine = adjustment(style.highlights);
    const crop = cut === 11;
    const quiff = cut === 13;
    const long = hasLengths(cut);
    const scale = study.recipe.shape.head_scale / .62;
    const radius = crop || quiff ? .173 : cut === 6 ? .177 : .184;
    const height = crop || quiff ? 3.116 : 3.14;
    function add(mesh: Mesh, brightness = 1, binding: FittedMesh["binding"] = "body") {
        const vertexColors = mapVec3s(mesh.vertices, (x, y, z, i): Vec3 => {
            const [nx, ny, nz] = vec3At(mesh.normals!, i);
            const wave = 22 * Math.atan2(x, z) + y * 6;
            const sheen = Math.max(0, .66 * ny - .45 * nx + .48 * nz);
            const light = brightness * (.82 + .34 * sheen + .078 * Math.sin(wave) + .05 * Math.cos(2.7 * wave));
            const band = (1 + shine * .17) * Math.pow(sheen, 4) * .075;
            const channel = (i: number) => Math.min(1, tone[i]! * light + band);
            return [channel(0), channel(1), channel(2)];
        });
        mesh.vertices = mapVec3s(mesh.vertices, (x, y, z): Vec3 => {
            const factor = 1 + (scale - 1) * smooth(2.53, 2.85, y);
            const tuck = brim ? smooth(2.90, 3.12, y) : 0;
            return [x * factor * (1 - .28 * tuck), 3.15 + (y - 3.15) * factor - .065 * tuck, z * factor * (1 - .33 * tuck)];
        });
        kept.push({ ...mesh, vertexColors, binding });
    }
    // A continuous hairline rises from the nape, clears both ears and follows the brow.
    const rows = 15, sides = 48;
    const cap = rings("#ffffff", Array.from({ length: rows }, (_, i) => [i, 1, 1] as Ring), sides);
    cap.vertices = mapVec3s(cap.vertices, (x, row, z): Vec3 => {
        const t = row / (rows - 1);
        const hairline = cut === 6 ? .151 : cut === 2 ? .14 : .105;
        const edge = quiff ? 2.758 + .125 * smooth(-.86, -.08, z) + .11 * smooth(.2, .66, z)
            - .029 * Math.exp(-(((z - .27) / .12) ** 2)) - .014 * Math.max(0, z) + .006 * x
            : 2.742 + .121 * smooth(-.82, .22, z) + hairline * smooth(.14, .78, z) + .014 * x;
        const y = edge + (height - edge) * Math.sin(t * Math.PI / 2);
        const r = Math.sqrt(Math.max(.001, 1 - ((y - 2.915) / (height - 2.915)) ** 2));
        const ridge = crop ? 1 : 1 + .019 * Math.cos(25 * Math.atan2(x, z) + 3 * t);
        if (quiff) {
            const taper = (.86 + .14 * smooth(2.79, 2.93, y)) * (1 + .007 * Math.cos(38 * Math.atan2(x, z) + t * 5));
            const depth = z > 0 ? .148 + .02 * smooth(0, .35, t) : .176;
            return [x * radius * r * taper, y, -.009 + z * depth * r * taper];
        }
        return [x * radius * r * ridge, y, -.015 + z * (z > 0 ? .2 : .216) * r * ridge];
    });
    add(smoothNormals(cap));

    const lock = (path: (t: number) => Ring, light: number, loose = false) => {
        const profile = Array.from({ length: 19 }, (_, i) => path(1 - i / 18));
        add(rings("#ffffff", profile, 10), light, loose ? "waves" : "body");
    };
    if (quiff) {
        // Bend the cross sections over the crown. Horizontal rings pinch when the sweep turns down.
        for (let i = -7; i <= 7; i++) {
            const side = i / 7;
            const volume = Math.sqrt(1 - .74 * side * side);
            const part = side < .43 ? 1 : .16;
            const wave = Math.sin(i * 3.8);
            const strand = rings("#ffffff", Array.from({ length: 25 }, (_, j): Ring => {
                const t = j / 24;
                const width = .002 + (.023 + .002 * wave) * Math.sin(Math.PI * t) ** .72;
                return [t, width * 1.2, width * (1 + .21 * Math.cos(i * 3))];
            }), 12);
            strand.vertices = mapVec3s(strand.vertices, (x, t, z): Vec3 => {
                const a = .29 + 2.38 * t + .035 * wave;
                const crest = Math.sin(Math.PI * t);
                const lift = (.023 + .005 * wave) * crest + .022 * Math.sin(2 * Math.PI * t);
                const sweep = .063 * Math.sin(t * Math.PI * 1.14) * (1 - side * side) * part;
                return [.133 * side + x - sweep, 2.937 + (.152 + lift + z) * volume * Math.sin(a),
                    -.012 + (.132 + .087 * crest + z) * volume * Math.cos(a)];
            });
            add(smoothNormals(strand), .98 + .12 * Math.cos(i * 2.4));
        }
    } else if (!crop && cut !== 9 && cut !== 6) {
        // Sweep tapered sections out from a part, with a shorter temple on the far side.
        const waves = cut === 2;
        const sidePart = cut === 4 ? .068 : cut === 1 ? 0 : waves ? -.025 : .034;
        for (const s of [-1, 1]) for (let layer = 0; layer < 4; layer++) {
            lock(t => {
                const f = Math.sin(t * Math.PI);
                const x = sidePart * (1-t) + s * (.153 + layer * .006) * Math.sin(t * 1.65);
                const sweep = cut === 4 && s < 0 ? .063 : cut === 1 ? .01 : waves ? -.012 : .025;
                const y = 3.067 - (.209 + .032 * layer) * t * t - sweep * f + .01 * layer;
                const z = .081 + ((waves ? .073 : .093) - .009 * layer) * f - (.057 + layer * .022) * t * t;
                const w = .002 + (waves ? .026 : .035) * Math.pow(f, .68);
                return [y, w, w * .79, z, x];
            }, .92 + .06 * layer);
        }
    }
    if (cut === 6) {
        for (let i = -4; i <= 4; i++) {
            lock(t => {
                const w = .002 + .022 * Math.sin(t * Math.PI);
                return [3.132 - t * .143 - i * i * .003, w, w * 1.65, -.025 + .178 * Math.sin(t * 1.58), i * .028];
            }, 1 + .11 * Math.sin(i * 3));
        }
    }
    if (cut === 1 || cut === 3 || cut === 2) {
        for (const s of [-1, 1]) for (let layer = 0; layer < 3; layer++) {
            lock(t => {
                const bob = cut === 3;
                const w = .002 + (bob ? .025 : .035) * Math.pow(Math.sin(t * Math.PI), .62);
                const curl = (cut === 2 ? .016 : bob ? .008 : .024) * Math.sin(t * (cut === 2 ? 10 : 4) + layer * .32);
                const x = .117 + .048 * Math.sin(t * 2.49) + curl + (cut === 2 ? .016 : 0);
                const depth = bob ? -.058 : cut === 2 ? -.02 : .042;
                return [3.01 - ((bob ? .31 : .355) + .024 * layer) * t, w, w * 1.3, .087 - .038 * layer + depth * t, s*x];
            }, 1 + .063 * layer);
        }
    }
    if ([1, 2, 3, 7, 8].includes(cut)) {
        const bob = cut === 3;
        const length = bob ? .34 : cut === 2 ? .82 : 1.08;
        for (let i = -7; i <= 7; i++) {
            const side = i / 7;
            const wave = cut === 2 ? .034 : cut === 7 ? .004 : .018;
            lock(t => {
                const phase = i * .73 + t * (cut === 2 ? 15 : 8);
                const tip = bob ? .012 * Math.cos(i * 2) : -.09 * side ** 2 + .029 * Math.cos(i * 3);
                const y = 3.01 - (length + tip) * t;
                const gather = cut === 8 ? .04 * Math.sin(t * Math.PI) : 0;
                const curl = bob ? .062 * smooth(.48, 1, t) : 0;
                const x = side * (.156 + (bob ? .007 : .046) * Math.sin(2.7 * t) - gather - curl) + wave * Math.sin(phase) * t;
                // Turn the bob in under the ear. Long cuts follow the nape before clearing the collar.
                const drop = bob ? .061 * Math.sin(t * Math.PI) : (.144 + .055 * side ** 2) * smooth(2.99, 2.37, y);
                const z = -.125 + .107 * side ** 2 - drop + wave * Math.cos(phase) * t;
                const w = .002 + (bob ? .04 : .049) * smooth(0, .23, t) * smooth(1, bob ? .86 : cut === 8 ? .78 : .59, t);
                return [y, w, w * 1.13, z, x];
            }, .96 + .13 * Math.sin(i * 4), long);
        }
        if (cut === 8) {
            for (const s of [-1, 1]) {
                const bow = ellipsoid(["#af4759", [.046 * s, 2.842, -.224], [.054, .029, .02]], { rings: 7, sides: 12 });
                const tie = rings("#963848", [[2.66, .017, .006, -.282, s * .06], [2.77, .021, .008, -.244, s * .041],
                    [2.85, .013, .008, -.228, s * .011]]);
                kept.push({ ...bow, binding: "body" }, { ...tie, binding: "body" });
            }
        }
    } else if (cut === 5 || cut === 12) {
        const twin = cut === 12;
        for (const s of twin ? [-1, 1] : [0]) for (let i = 0; i < (twin ? 3 : 7); i++) {
            lock(t => {
                const angle = 2 * Math.PI * i / (twin ? 3 : 7) + t * (twin ? 20 : 3);
                const y = (twin ? 2.906 : brim ? 2.95 : 3.025) - t * .82;
                const spread = twin ? .025 - .013 * t : .058 * Math.sin(2.8 * t);
                const x = s * (.139 + .058 * Math.sin(3 * t)) + spread * Math.sin(angle) + (twin ? .01 : .036) * t * t;
                const z = (twin ? -.086 : -.135) - .222 * smooth(0, .51, t) + spread * Math.cos(angle);
                const w = .002 + (twin ? .029 - .013 * t : .043) * smooth(1, twin ? .93 : .52, t);
                return [y, w, w, z, x];
            }, .94 + .067 * i, true);
        }
        if (twin) for (const s of [-1, 1]) {
            const x = s * .164 + .008;
            const tie = rings("#963848", [[2.158, .031, .031, -.308, x], [2.181, .035, .035, -.308, x]]);
            kept.push({ ...tie, binding: "waves" });
        }
    } else if (cut === 9 || cut === 10) {
        const bun = cut === 10;
        for (let i = 0; i < (bun ? 9 : 23); i++) {
            const a = i * 2.4, r = Math.sqrt(i / 23);
            const point: Vec3 = bun ? [.043 * Math.sin(a), 2.88 + .046 * Math.cos(a), -.203]
                : [.154 * r * Math.sin(a), 3.093 - .119 * r * r, .148 * r * Math.cos(a)];
            add(ellipsoid(["#ffffff", point, [.051, .059, .056]], { rings: 8, sides: 12 }), .99 + .12 * Math.cos(i));
        }
    }
    return kept;
}
