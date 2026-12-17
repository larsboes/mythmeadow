import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { adjustment } from "../../../domain/tailoring";
import { ellipsoid, faceCount, mapVec3s, rgb, rings, smooth, smoothNormals, thread, vec3At, type Mesh, type Ring, type Vec3 } from "../mesh";
import { longCut } from "./avatar-cuts";
import { dressCrown } from "./avatar-updo";
import type { Study } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";

const hairPanels = new Set(["smooth", "ringlets", "braid", "clip", "pins", "waves", "tresses"]);

/** Hair dye identifies whole triangles on the fitted exports, never a painted region of the face.
 * Keep the original buffers for UVs and undo. Only the visible index list changes. */
function removeHair(mesh: FittedMesh): FittedMesh {
    const { paintMasks, hairTrim } = mesh;
    if (!paintMasks) return mesh;
    const kept: number[] = [];
    for (let i = 0; i < faceCount(mesh); i++) {
        if (paintMasks[3 * mesh.faces[3 * i]! + 1] || hairTrim?.some(([start, end]) => i >= start && i < end)) continue;
        kept.push(mesh.faces[3 * i]!, mesh.faces[3 * i + 1]!, mesh.faces[3 * i + 2]!);
    }
    return { ...mesh, faces: Uint32Array.from(kept) };
}

/** Loose lengths use the same shoulder clearance and motion as the authored tresses. */
function hasLengths(cut: number) {
    return [1, 2, 5, 7, 8, 12].includes(cut);
}

/** Adjust the nape and uncovered crown without lowering the fringe over the eyes. */
function shortFit(style: Wardrobe, bob: boolean) {
    const length = adjustment(style.hairLength) * (bob ? .064 : .035);
    const volume = adjustment(style.volume) * .065;
    return (x: number, y: number, z: number, tuck: number): Vec3 => {
        const free = 1 - tuck;
        const fall = smooth(2.98, 2.75, y) * smooth(.14, .02, z);
        const fullness = 1 + volume * free * smooth(.16, .08, z);
        const lift = volume * .32 * smooth(2.96, 3.12, y) * free;
        return [x * fullness, y + lift - length * fall, z * fullness];
    };
}

/** The waves rig handles free lengths. Fixed outfit hair shares its body buffer with the face. */
export function fitOutfitHair(study: Study, parts: FittedMesh[], style: Wardrobe) {
    if (!(style.hairLength || style.volume) || parts.some(m => m.binding === "waves")) return parts;
    const adjust = shortFit(style, false);
    const brim = hasBrim(study, parts);
    return parts.map(mesh => {
        const { paintMasks, hairTrim, faces } = mesh;
        if (mesh.binding !== "body" || !paintMasks) return mesh;
        const trim = new Set<number>();
        for (const [start, end] of hairTrim ?? []) {
            for (let i = 3 * start; i < 3 * end; i++) trim.add(faces[i]!);
        }
        if (!trim.size && !paintMasks.some((mask, i) => i % 3 === 1 && mask > 0)) return mesh;
        const vertices = mapVec3s(mesh.vertices, (x, y, z, i) => {
            if (!paintMasks[3 * i + 1] && !trim.has(i)) return [x, y, z];
            return adjust(x, y, z, brim ? smooth(2.88, 3, y) : 0);
        });
        return { ...mesh, vertices };
    });
}

function hasBrim(study: Study, parts: FittedMesh[]) {
    return parts.some(part => part.panel === "hat") || study.key === "rowan-keeper" || study.key === "rowan-linen";
}

export function salonFit(study: Study, parts: FittedMesh[], style: Wardrobe): FittedMesh[] {
    const kept: FittedMesh[] = [];
    for (const mesh of parts) {
        if (mesh.panel && hairPanels.has(mesh.panel)) continue;
        if (study.key === "mira-festival" && mesh.panel === "sprigs") continue;
        kept.push(!mesh.panel && mesh.binding === "body" || mesh.panel === "hat" ? removeHair(mesh) : mesh);
    }
    const brim = hasBrim(study, kept);
    const cut = style.hairStyle;
    const dye = wardrobe.hair[style.hair]?.color;
    const tone = dye ? rgb(dye) : study.recipe.pigments.hair.map(value => value / 255);
    const shine = adjustment(style.highlights);
    const shape = longCut(study.character, cut)?.shape;
    const crop = !shape && cut === 11;
    const quiff = !shape && cut === 13;
    const long = shape ? shape !== "bun" && shape !== "braided" : hasLengths(cut);
    // Long locks follow the waves rig. Shape shorter cuts here, before fitting the cap and clips.
    const adjust = shortFit(style, cut === 3);
    const scale = study.recipe.shape.head_scale / .62;
    const gathered = [5, 6, 10, 12].includes(cut);
    const radius = crop ? .166 : quiff || gathered ? .168 : .17;
    const height = crop ? 3.107 : quiff ? 3.116 : gathered ? 3.112 : 3.119;
    // Authored hair bakes a shadow wash. Without this the salon cuts render a quarter brighter than the same dye.
    const lightScale = .8;
    function add(mesh: Mesh, brightness = 1, binding: FittedMesh["binding"] = "body") {
        const vertexColors = mapVec3s(mesh.vertices, (x, y, z, i): Vec3 => {
            const [nx, ny, nz] = vec3At(mesh.normals!, i);
            const wave = 32 * Math.atan2(x, z) + y * 9;
            const edge = Math.abs(nx * x + nz * z) * 1.8;
            const sheen = Math.max(0, .66 * ny - .45 * nx + .48 * nz);
            const light = lightScale * brightness * (.76 + .31 * sheen + edge + .094 * Math.sin(wave) + .074 * Math.cos(2.7 * wave));
            const band = (1 + shine * .17) * Math.pow(sheen, 4) * .075;
            const channel = (c: number) => Math.min(1, tone[c]! * light * (mesh.vertexColors?.[3*i+c] ?? 1) + band);
            return [channel(0), channel(1), channel(2)];
        });
        mesh.vertices = mapVec3s(mesh.vertices, (x, y, z): Vec3 => {
            const factor = 1 + (scale - 1) * smooth(2.53, 2.85, y);
            const tuck = brim ? smooth(2.90, 3.12, y) : 0;
            if (!long) [x, y, z] = adjust(x, y, z, tuck);
            return [x * factor * (1 - .28 * tuck), 3.15 + (y - 3.15) * factor - .065 * tuck, z * factor * (1 - .33 * tuck)];
        });
        kept.push({ ...mesh, vertexColors, binding });
    }
    // A continuous hairline rises from the nape, clears both ears and follows the brow.
    const rows = 21, sides = 96;
    const cap = rings("#ffffff", Array.from({ length: rows }, (_, i) => [i, 1, 1] as Ring), sides);
    cap.vertices = mapVec3s(cap.vertices, (x, row, z): Vec3 => {
        const t = row / (rows - 1);
        const hairline = gathered || crop ? .131 : cut === 3 ? .106 : .127;
        const temple = .037 * Math.exp(-(((z - .27) / .16) ** 2));
        const edge = quiff ? 2.758 + .125 * smooth(-.86, -.08, z) + .11 * smooth(.2, .66, z)
            - .029 * Math.exp(-(((z - .27) / .12) ** 2)) - .014 * Math.max(0, z) + .006 * x
            : 2.761 + .119 * smooth(-.9, -.06, z) + hairline * smooth(.18, .75, z) - temple + .007 * x;
        // Roll the roots into the forehead instead of leaving a flat visor under the fringe.
        const front = smooth(.44, .9, z);
        const peak = .012 * Math.exp(-(((x + .09) / .24) ** 2));
        const start = edge + front * (.004 * Math.sin(17 * x) - peak);
        const y = start + (height - start) * Math.sin(t * Math.PI / 2);
        const r = Math.sqrt(Math.max(.001, 1 - ((y - 2.915) / (height - 2.915)) ** 2));
        const flow = Math.atan2(x, z) + (cut === 4 ? -.47 : .13) * t;
        const ridge = 1 + (crop ? .007 : .017) * Math.cos(32 * flow + .5 * Math.sin(8 * flow));
        if (quiff) {
            const taper = (.86 + .14 * smooth(2.79, 2.93, y)) * (1 + .007 * Math.cos(38 * Math.atan2(x, z) + t * 5));
            const depth = z > 0 ? .148 + .02 * smooth(0, .35, t) : .176;
            return [x * radius * r * taper, y, -.009 + z * depth * r * taper];
        }
        const depth = z > 0 ? (crop ? .173 : .176) : (crop ? .173 : .182);
        const nape = shape && gathered || shape === "bun" ? .19 * smooth(-.3, -.9, z) : 0;
        const roots = 1 - (.073 + .112 * front + nape) * (1 - smooth(0, .15, t));
        return [x * radius * r * ridge * roots, y, -.008 + z * depth * r * ridge * roots];
    });
    add(smoothNormals(cap));

    const lock = (path: (t: number) => Ring, light: number, loose = false) => {
        const rows = shape === "curls" || shape === "twins" ? 48 : 18;
        const profile = Array.from({ length: rows + 1 }, (_, i) => path(1 - i / rows));
        // Sample the rolled edge even on straight cuts with widely spaced rings.
        if (shape && loose && shape !== "twins") profile.splice(1, 0, path(.984));
        add(rings("#ffffff", profile, 10), light, loose ? "waves" : "body");
    };
    if (shape) {
        dressCrown(shape, brim, add);
    } else if (quiff) {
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
    } else {
        // Lay the strands along the skull. Horizontal sections pinch at a part or a tight turn.
        const sweep = (path: (t: number) => Vec3, width: number, light: number) => {
            const centers = Array.from({ length: 25 }, (_, i) => path(i / 24));
            const strand = thread("#ffffff", centers, width);
            const sides = strand.vertices.length / (3 * centers.length);
            strand.vertices = mapVec3s(strand.vertices, (x, y, z, i) => {
                const row = Math.floor(i / sides);
                const [cx, cy, cz] = centers[row]!;
                const w = .045 + .955 * Math.sin(Math.PI * row / 24) ** .58;
                return [cx + (x-cx)*w, cy + (y-cy)*w, cz + (z-cz)*w];
            });
            add(smoothNormals(strand), light);
        };
        if (crop) {
            for (let i = -8; i <= 8; i++) {
                const side = i/8;
                const span = Math.sqrt(1 - .68*side*side);
                sweep(t => {
                    const a = .55 + 1.71*t + .04*Math.sin(i*3);
                    return [side*.131 - .016*Math.sin(t*Math.PI),
                        2.92 + .187*span*Math.sin(a), -.006 + .174*span*Math.cos(a)];
                }, .011, .96+.14*Math.cos(i*4));
            }
        } else if (cut === 6 || cut === 5 || cut === 10) {
            for (let i = -7; i <= 7; i++) {
                const side = i / 7;
                const span = Math.sqrt(1 - .78*side*side);
                sweep(t => {
                    const a = .49 + .04 * Math.sin(i * 3) + (cut === 5 ? 2.05 : 2.78) * t;
                    const root = .8 + .2 * smooth(0, .14, t);
                    const pull = cut === 6 ? .18 : .86;
                    return [.141*side*(1-pull*t*t)*root + .009*Math.sin(a)*t,
                        2.922 + (.19 + .009*Math.cos(i*2))*span*Math.sin(a),
                        -.008 + .169*root*(span + (1-span)*t*t)*Math.cos(a)];
                }, .017, 1 + .11*Math.sin(5*i));
            }
        } else if (cut === 9) {
            for (let i = 0; i < 38; i++) {
                const a = i * 2.4, r = Math.sqrt((i+.5) / 38);
                sweep(t => {
                    const angle = a + t * 7.4;
                    const arc = .18 + 1.27*r + .13*Math.sin(angle);
                    const twist = a + .2*Math.cos(angle);
                    return [(.161+.016*t)*Math.sin(arc)*Math.sin(twist),
                        2.938 + .184*Math.cos(arc) + .025*Math.sin(Math.PI*t),
                        -.01 + .168*Math.sin(arc)*Math.cos(twist)];
                }, .027, .9 + .2*Math.sin(i));
            }
        } else {
            const offset = cut === 4 ? .46 : cut === 1 || cut === 12 ? 0 : -.14;
            for (const sign of [-1, 1]) for (let i = 0; i < 8; i++) {
                const layer = i / 7;
                sweep(t => {
                    const side = offset*(1-t) + sign*t*(1.59 + .54*layer);
                    const arc = .91 - .72*layer + (.91 + .89*layer)*t*t;
                    const curl = Math.sin(Math.PI*t);
                    const drop = cut === 4 && sign < 0 ? .038 : cut === 1 ? .022 : .005;
                    return [(.148 + .029*curl)*Math.sin(side),
                        2.925 + (.18 + .014*curl)*Math.cos(arc) - drop*curl,
                        -.008 + (.158+.058*curl)*Math.sin(arc)*Math.cos(side)];
                }, .018 + .005*Math.cos(i), .92 + .16*Math.cos(i*2.7));
            }
        }
        if (cut === 10) {
            // A wrapped plait sits proud of the nape, not inside the cap.
            add(ellipsoid(["#ffffff", [0,2.88,-.207], [.097,.084,.071]], { rings: 12, sides: 24 }), .8);
            for (let i = 0; i < 3; i++) sweep(t => {
                const a = t * Math.PI * 2, braid = a*6 + i*2*Math.PI/3;
                const radius = .072 + .018*Math.sin(braid);
                return [radius*Math.sin(a), 2.88 + radius*Math.cos(a), -.243 + .023*Math.cos(braid)];
            }, .023, .94 + .12*i);
        }
    }
    if (!shape && (cut === 1 || cut === 3 || cut === 2)) {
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
    if ([1, 2, 3, 7, 8].includes(cut) || shape === "sweep" || shape === "curls" || shape === "twist") {
        const bob = cut === 3;
        const length = bob ? (shape ? .65 : .34) : cut === 2 ? .82 : shape === "sweep" ? .95 : 1.08;
        for (let i = -7; i <= 7; i++) {
            const side = i / 7;
            const wave = shape === "curls" ? .037 : cut === 2 ? .045 : cut === 7 ? .004 : .021;
            lock(t => {
                const phase = i * (cut === 2 ? .39 : .73) + t * (shape === "curls" ? 29 : cut === 2 ? 16 : 8);
                // A shallow arc with overlapping ends, not a row of alternating spikes.
                const tip = shape ? (bob ? -.012 : -.047) * side ** 2 + .004 * Math.cos(i * 1.8)
                    : bob ? .012 * Math.cos(i * 2) : -.09 * side ** 2 + .029 * Math.cos(i * 3);
                const y = 3.01 - (length + tip) * t;
                const gather = shape === "twist" ? .078*smooth(0, .24, t)*smooth(.52, .24, t) : cut === 8 ? .04 * Math.sin(t * Math.PI) : 0;
                const curl = bob ? .062 * smooth(.48, 1, t) : 0;
                const x = side * (.156 + (bob ? .007 : .046) * Math.sin(2.7 * t) - gather - curl) + wave * Math.sin(phase) * t;
                // Turn the bob in under the ear. Long cuts follow the nape before clearing the collar.
                const drop = bob ? (shape ? (.043 + .09 * side ** 2) * smooth(3, 2.53, y) : .061 * Math.sin(t * Math.PI))
                    : (.144 + .055 * side ** 2) * smooth(2.99, 2.37, y);
                const z = -.125 + .107 * side ** 2 - drop + wave * Math.cos(phase) * t;
                const taper = shape ? .28 + .36 * smooth(1, .98, t) + .36 * smooth(1, .88, t) : smooth(1, bob ? .86 : cut === 8 ? .78 : .59, t);
                const w = .002 + (bob ? .04 : .049) * smooth(0, .23, t) * taper;
                return [y, w, w * 1.13, z, x];
            }, shape ? .99 + .05 * Math.sin(i * 4) : .96 + .13 * Math.sin(i * 4), long);
        }
        if (cut === 8) {
            // Sit the loops against the gathered roots. The tails follow the slope of the locks.
            const seat = shape ? .04 : 0;
            const binding = shape ? "waves" : "body";
            for (const s of [-1, 1]) {
                const bow = ellipsoid(["#af4759", [.046 * s, 2.842, -.224 + seat], [.054, .029, .02]], { rings: 7, sides: 12 });
                const tie = rings("#963848", [[2.66, .017, .006, -.282 + .45 * seat, s * .06],
                    [2.77, .021, .008, -.244 + .62 * seat, s * .041], [2.85, .013, .008, -.228 + seat, s * .011]]);
                kept.push({ ...bow, binding }, { ...tie, binding });
            }
        }
    } else if (cut === 5 || cut === 12 || shape === "low") {
        const twin = cut === 12;
        for (const s of twin ? [-1, 1] : [0]) for (let i = 0; i < (twin ? 3 : 7); i++) {
            lock(t => {
                const angle = 2 * Math.PI * i / (twin ? 3 : 7) + t * (twin ? 31 : 3);
                const length = shape && !twin ? .82 + .011 * Math.cos(i * 2) : .82;
                const y = (shape === "low" ? 2.822 : twin ? 2.906 : brim ? 2.95 : 3.029) - t * length + (twin ? 0 : .075 * Math.sin(5*t));
                const spread = twin ? .033 - .018 * t : (shape === "low" ? .043 : .058) * Math.sin(2.8 * t);
                const x = s * (.139 + .058 * Math.sin(3 * t)) + spread * Math.sin(angle) + (twin ? .01 : .036) * t * t;
                const z = (twin ? -.086 : -.135) - .222 * smooth(0, .51, t) + spread * Math.cos(angle);
                const w = shape && !twin ? .012 + .008 * smooth(1, .98, t) + .025 * smooth(1, .63, t)
                    : .002 + (twin ? .029 - .013 * t : .043) * smooth(1, twin ? .93 : .52, t);
                return [y, w, w, z, x];
            }, .94 + .067 * i, true);
        }
        if (twin) for (const s of [-1, 1]) {
            const x = s * .164 + .008;
            const tie = rings("#963848", [[2.158, .031, .031, -.308, x], [2.181, .035, .035, -.308, x]]);
            kept.push({ ...tie, binding: "waves" });
        }
    }
    return kept;
}
