import { expect, test } from "bun:test";
import * as fieldModule from "../../../art/characters/parts/looks/mira-study";
import * as summerModule from "../../../art/characters/parts/looks/mira-promenade";
import { defaultWardrobe, readWardrobe, type Wardrobe } from "../../domain/characters";
import { fitFields, limit, steps, tailoring } from "../../domain/tailoring";
import { spriteLook } from "../../client/render/avatar/avatar-bake";
import { loadLook, readLook } from "../../client/render/avatar/avatar-look-loader";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { dressMira } from "../../client/render/avatar/avatar-study";
import { castStudy, fittedLook } from "../../client/render/avatar/avatar-cast";
import { tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { avatarFaces } from "../../client/render/avatar/avatar-raster";
import type { RigMesh } from "../../client/render/avatar/avatar-rig";
import { v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const field = await readLook(fieldModule);
const summer = await readLook(summerModule);

const guide = decodeLook(field);
const promenade = decodeLook(summer);
const loose = readWardrobe({ top: 6, hairStyle: 2 });

function model(style: Wardrobe) {
    const kit = style.top ? promenade : guide;
    const study = castStudy(style.top ? "mira-promenade" : "mira-study")!;
    return tailorFigure(study, kit.filter(part => !part.wear || part.wear(style)), style);
}

test("fitted outfits preserve compatible choices, not unsupported layers", () => {
    const keep = { ornament: 2, waist: 3, coat: 1, shoeDye: 2, hair: 1, skin: 1, earrings: 1, neckwear: 3 };
    const style = readWardrobe({ ...keep, onePiece: 2, face: 1, headwear: 2, bag: 1 });
    dressMira(style, true);
    expect(fittedLook("Mira", style)).toBe("mira-promenade");
    expect(style).toMatchObject({ ...keep, onePiece: 0, face: 0, headwear: 2, bag: 1 });
    dressMira(style, false);
    expect(fittedLook("Mira", style)).toBe("mira-study");
    expect(style).toEqual(readWardrobe(keep));
});

function differs(mesh: RigMesh, original: RigMesh) {
    return mesh.color !== original.color || (["vertices", "vertexColors"] as const).some(prop =>
        mesh[prop]?.some((v, i) => Math.abs(v - original[prop]![i]!) > .00001));
}

test("every Studio control changes the model and its sprite cache key", () => {
    for (const field of fitFields) {
        const base = field === "sleeve" ? readWardrobe({}) : { ...loose,
            ornament: field === "ornamentSide" || field === "ornamentDye" ? 1 : 0 };
        const styled = { ...base, [field]: 1 };
        const before = model(base);
        const after = model(styled);
        expect(spriteLook(2, styled), field).not.toBe(spriteLook(2, base));
        expect(after.length !== before.length || after.some((m, i) => differs(m, before[i]!)), field).toBeTrue();
    }
});

test("each clip touches the crown on both sides and stays finite", () => {
    for (const style of [loose, readWardrobe({})]) {
        const kit = model(style);
        const crown = v3(kit[0]!.vertices).filter(([, y], i) => Math.abs(y - 2.98) < .05 && vec3At(kit[0]!.paintMasks!, i)[1]);
        for (const ornamentSide of [0, 1]) for (let ornament = 1; ornament < tailoring.ornament.length; ornament++) {
            const added = model({ ...style, ornament, ornamentSide }).slice(kit.length);
            expect(added.length).toBeGreaterThan(1);
            expect(v3(added[0]!.vertices).some(([x, y, z]) => crown.some(([u, v, w]) =>
                Math.hypot(u - x, v - y, w - z) < .012))).toBeTrue();
            expect(avatarFaces(added).every(face => face.normal.every(Number.isFinite))).toBeTrue();
        }
    }
});

test("extreme fits keep UVs, grounded soles and finite lighting without changing the source kit", () => {
    for (const base of [loose, readWardrobe({})]) {
        const source = model(base);
        const before = structuredClone(source.map(mesh => mesh.vertices));
        for (const value of [-limit, limit]) {
            const style = { ...base, topFinish: 2, bootFinish: 2, skirtFinish: 2 };
            for (const field of fitFields) if (tailoring[field] === steps) style[field] = steps.indexOf(value);
            const fitted = model(style);
            fitted.forEach((mesh, i) => {
                expect(mesh.detailUVs).toBe(source[i]!.detailUVs);
                expect(v3(mesh.normals)?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
                expect(v3(mesh.vertexColors)?.every(rgb => rgb.every(c => c >= 0 && c <= 1))).toBeTrue();
                expect(v3(mesh.vertices).every(v => v.every(Number.isFinite))).toBeTrue();
            });
            expect(Math.min(...v3(fitted.find(m => m.binding === "boot")!.vertices).map(p => p[1]))).toBeCloseTo(0, 3);
        }
        expect(source.map(m => m.vertices)).toEqual(before);
    }
});

test("a skirt that the sliders reshape drops its weights, so its swing follows the new shape", async () => {
    const study = castStudy("mira-wayfarer")!, kit = await loadLook(await study.load());
    const weighted = (edit: Partial<Wardrobe>) => Object.fromEntries(
        tailorFigure(study, kit, { ...defaultWardrobe, ...edit }).map((part, i) => [kit[i]?.panel ?? kit[i]?.binding ?? i, "weights" in part]));
    expect(weighted({})).toMatchObject({ skirt: true, stitches: true, leg: true, bag: true });
    expect(weighted({ blouseDye: 3 })).toMatchObject({ skirt: true, stitches: true });
    expect(weighted({ hem: 1 })).toMatchObject({ skirt: false, leg: true, bag: true });
});
