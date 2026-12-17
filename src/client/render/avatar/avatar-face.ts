import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { ellipsoid, mapVec3s, rgb, smooth, vec3At, type Vec3 } from "../mesh";
import type { Study } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";

// The skin island in scripts/character/detail.py contains the face, not the ears or neck.
const skin = { left: 0, top: 512, width: 512, height: 480 };

/** Use the donor's facial ink without changing the rest of the garment atlas. */
export function faceTexture(outfit: ImageData, portrait: ImageData) {
    if (outfit === portrait) return outfit;
    const pixels = new ImageData(outfit.width, outfit.height);
    pixels.data.set(outfit.data);
    for (let y = skin.top; y < skin.top + skin.height; y++) {
        const start = (outfit.width * y + skin.left) * 4;
        pixels.data.set(portrait.data.subarray(start, start + skin.width * 4), start);
    }
    return pixels;
}

type Split = { head: FittedMesh; rest: Uint32Array };
const heads = new WeakMap<FittedMesh, Split>();

/** The generator writes the skin, then the eye ink, then the outfit. Keep the wearer's ears and neck.
 * Split before salon filtering so hair trim indices still refer to the original body. */
function split(body: FittedMesh): Split {
    const cached = heads.get(body);
    if (cached) return cached;
    const { faces, detailUVs: uv, paintMasks: masks } = body;
    if (!uv || !masks) throw new Error("Missing fitted face UVs or paint masks.");
    const remap = new Map<number, number>();
    const head: number[] = [], rest: number[] = [];
    // portrait.py emits the left eye, then the right. Glasses start a separate sweep on the left.
    let rightEye = false;
    for (let i = 0; i < faces.length; i += 3) {
        const v = faces[i]!;
        const complexion = masks[3*v+2] && uv[2*v]! < skin.width / 1536 &&
            uv[2*v+1]! > skin.top / 1024 && uv[2*v+1]! < (skin.top + skin.height) / 1024;
        const fixed = !masks[3*v] && !masks[3*v+1] && !masks[3*v+2];
        const eyes = fixed && body.vertices[3*v+1]! > 2.85 && body.vertices[3*v+1]! < 2.96 &&
            body.vertices[3*v+2]! > .07 && (!rightEye || body.vertices[3*v]! > 0);
        if (eyes && body.vertices[3*v]! > 0) rightEye = true;
        if (complexion || eyes) {
            for (let j = i; j < i + 3; j++) {
                const index = faces[j]!;
                if (!remap.has(index)) remap.set(index, remap.size);
                head.push(remap.get(index)!);
            }
        } else {
            if (rightEye) {
                for (let j = i; j < faces.length; j++) rest.push(faces[j]!);
                break;
            }
            rest.push(v, faces[i+1]!, faces[i+2]!);
        }
    }
    if (!rightEye || !head.length) throw new Error("Missing fitted face or eye panel.");
    const select = (data: ArrayLike<number>, size = 3) => {
        const result = new Float64Array(remap.size * size);
        for (const [from, to] of remap) {
            for (let i = 0; i < size; i++) result[size*to+i] = data[size*from+i]!;
        }
        return result;
    };
    const result: Split = { rest: Uint32Array.from(rest), head: {
        binding: "body", color: body.color, vertices: select(body.vertices), faces: Uint32Array.from(head),
        vertexColors: select(body.vertexColors!), normals: select(body.normals!), paintMasks: select(masks),
        detailUVs: select(uv, 2),
    } };
    heads.set(body, result);
    return result;
}

/** Replace the head after the original hair has been filtered. Only visible triangles survive. */
export function fitFace(study: Study, body: FittedMesh, worn: FittedMesh[], style: Wardrobe,
    donor: Study, source: FittedMesh): FittedMesh[] {
    const { head } = split(source);
    const base = worn[0]!;
    const keep = split(body).rest;
    const used = base.faces !== body.faces ? new Set(base.faces) : undefined;
    const visible = used ? keep.filter(index => used.has(index)) : keep;
    const scale = study.recipe.shape.head_scale;
    const ratio = scale / donor.recipe.shape.head_scale;
    const tone = wardrobe.skin[style.skin]?.color;
    const skinColor = tone ? rgb(tone) : study.recipe.pigments.skin.map(c => c/255);
    const iris = style.eyes ? rgb(wardrobe.eyes[style.eyes]!.color) : undefined;
    const { eye_spacing: spacing, eye_width: width } = donor.recipe.shape;
    const vertices = mapVec3s(head.vertices, (x, y, z, i) => {
        const level = 3.15 + (y - 3.15) / donor.recipe.shape.head_scale;
        const jaw = smooth(2.69, 2.56, level);
        const cheek = smooth(2.745, 2.66, level) * smooth(2.535, 2.63, level);
        const change = style.face === 1 ? .092*cheek + .11*jaw : style.face === 2 ? .16*jaw - .063*cheek : 0;
        // The wash divides out the underlying vertex pigment. Move both together or a second brow remains.
        let lift = 0;
        if (style.brows && z > 0 && head.paintMasks![3*i+2]) {
            const zone = smooth(2.77, 2.80, level) * smooth(2.88, 2.83, level);
            const arch = Math.exp(-(((Math.abs(x)/donor.recipe.shape.head_scale - spacing)/width) ** 2));
            lift = zone * (style.brows === 1 ? .014*arch : style.brows === 2 ? -.012*arch : (level-2.807)*.4);
        }
        return [x * ratio * (1 + change), 3.15 + (level - 3.15 + lift) * scale, z * ratio];
    });
    const colors = mapVec3s(head.vertexColors!, (r, g, b, i): Vec3 => {
        const [x, y, z] = vec3At(vertices, i);
        const u = Math.abs(x) / scale, v = 3.15 + (y - 3.15) / scale;
        if (!head.paintMasks![3*i+2]) {
            if (!iris) return [r, g, b];
            const radius = Math.hypot((u - spacing + .04*width) / width, (v - 2.749) / width);
            const light = (r + 2*g + b) / 4;
            const weight = smooth(.52, .35, radius) * smooth(.035, .12, light) * smooth(.87, .52, light);
            const dye = (c: number, j: number) => c + weight * (Math.min(1, iris[j]! * (.39 + light * 1.65)) - c);
            return [dye(r, 0), dye(g, 1), dye(b, 2)];
        }
        const beard = style.marks === 2 || style.marks === 3;
        const jaw = beard && z > 0 ? smooth(2.565 + u*.72, 2.528 + u*.72, v) * smooth(.0,.04,z) : 0;
        const stipple = .85 + .15*Math.sin(813*x + 619*y);
        const shade = 1 - jaw * stipple * (style.marks === 3 ? .78 : .4);
        const channel = (c: number, j: number) => {
            const gain = skinColor[j]! * 255 / donor.recipe.pigments.skin[j]!;
            return shade * c * gain / (1 + Math.max(0, gain - 1) * c);
        };
        return [channel(r, 0), channel(g, 1), channel(b, 2)];
    });
    const parts: FittedMesh[] = [{ ...base, faces: visible }, ...worn.slice(1),
        { ...head, vertices, vertexColors: colors }];
    const dot = (x: number, y: number, radius: number) => {
        let d = Infinity, z = 0;
        for (let i = 0; i < vertices.length; i += 3) {
            const dist = (vertices[i]! - x)**2 + (vertices[i+1]! - y)**2;
            if (vertices[i+2]! > 0 && dist < d) { d = dist; z = vertices[i+2]!; }
        }
        parts.push({ ...ellipsoid([style.marks === 4 ? "#502c26" : "#915639", [x,y,z+.001],
            [radius,radius,radius]], { rings: 5, sides: 8 }), binding: "body" });
    };
    if (style.marks === 4) dot(-.099*scale, 3.15-.523*scale, .004);
    if (style.marks === 1) for (const side of [-1,1]) {
        for (let i = 0; i < 6; i++) dot(side*(.058+i*.016)*scale, 3.15-(.47+.011*Math.sin(i*2))*scale, .0026);
    }
    return parts;
}
