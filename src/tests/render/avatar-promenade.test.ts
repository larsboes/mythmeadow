import { expect, test } from "bun:test";
import * as summerModule from "../../../art/characters/meshes/mira-promenade";
import { characters, collectionWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { decodeLook, readLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, rigJoints, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { castEnabled, fittedLook } from "../../client/render/avatar/avatar-cast";
import { n1, uv2, v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const summer = await readLook(summerModule);

const id = "mira-promenade";
const mira = characters.findIndex(({ name }) => name === "Mira");
const preset = styleCollections.find(set => set.id === "market-promenade")!;
const market = collectionWardrobe(preset, mira);
const simple = readWardrobe({ top: market.top, hairStyle: market.hairStyle });
const kit = decodeLook(summer);
const enabled = castEnabled("Mira");
if (enabled) await loadSignatureMesh(id);

function fitted(style: typeof market) {
    return enabled ? avatarModel(mira, style) : kit.filter(part => !part.wear || part.wear(style));
}

test("Promenade uses the opt-in model for both the preset and the standalone outfit", async () => {
    for (const style of [market, simple, { ...simple, hairStyle: 0 }, { ...simple, headwear: 1, footwear: 1 },
        { ...simple, bag: 1, earrings: 1, neckwear: 2 }]) {
        expect(fittedLook("Mira", style)).toBe(id);
        expect(signatureFor(mira, style)).toBe(enabled ? id : "mira-autumn");
    }
    expect((await avatarTextureUrl(id))?.endsWith("/mira-promenade-detail.webp") ?? false).toBe(enabled);
    for (const edit of [{ top: 0 }, { footwear: 4 }, { hairStyle: 5 }, { bag: 2 }, { outerwear: 1 }, { bottom: 2 }]) {
        expect(signatureFor(mira, { ...simple, ...edit })).toBe("mira-autumn");
    }
    expect(signatureFor(0, market)).toBe("rowan-autumn");
});

test("a braid replaces the waves, tall boots replace stockings and accessories never stack twice", () => {
    const waves = fitted(simple);
    const braid = fitted({ ...simple, hairStyle: 0 });
    const leg = (style: typeof market) => fitted(style).filter(piece => piece.binding === "leg");
    expect(waves.filter(piece => piece.binding === "waves")).toHaveLength(1);
    expect(braid.some(piece => piece.binding === "waves")).toBeFalse();
    expect(braid.length).toBe(waves.length);
    expect(braid[0]!.vertices).toBe(waves[0]!.vertices);
    expect(leg(simple)).toHaveLength(2);
    expect(leg(market)).toHaveLength(2);
    expect(leg(market)[0]!.vertices).toBe(leg(simple)[0]!.vertices);
    expect(leg(market)[1]!.vertices).not.toBe(leg(simple)[1]!.vertices);
    expect(fitted(market)).toHaveLength(waves.length + 2);
    expect(fitted({ ...market, bag: 1 }).filter(piece => piece.binding === "bag")).toHaveLength(1);
    expect(fitted({ ...simple, bag: 1 })).toHaveLength(waves.length + 1);
    expect(fitted({ ...simple, headwear: 2 })).toHaveLength(waves.length + 1);
});

test("summer pieces have their own UVs and the decoder rejects incomplete kits", () => {
    for (const item of kit) {
        expect(uv2(item.detailUVs)?.length).toBe(v3(item.vertices).length);
        expect(uv2(item.detailUVs)?.every(([u,v]) => u > 0 && u < 1 && v > 0 && v < 1)).toBeTrue();
        expect(n1(item.textureWeights)?.every(w => !w)).toBeTrue();
        expect(v3(item.normals)?.every(n => n.every(Number.isFinite))).toBeTrue();
    }
    const { waves, ...incomplete } = summer;
    expect(() => decodeLook(incomplete)).toThrow("Unexpected avatar motion groups");
    const misspelled = { ...incomplete, unknown: waves };
    expect(() => decodeLook(misspelled)).toThrow("Unexpected avatar motion groups");
});

test("strides move the hem and wave tips without moving the waist or the roots", () => {
    const joints = rigJoints(id);
    for (const binding of ["skirt", "waves"] as const) {
        const part = kit.find(piece => piece.binding === binding)!;
        const anchor = binding === "skirt" ? joints.hip + .16 : joints.shoulder + .14;
        const [left] = poseAvatar([part], "walk-0", joints);
        const [right] = poseAvatar([part], "walk-4", joints);
        const fixed = v3(part.vertices).filter(([, y]) => y >= anchor);
        expect(fixed.length).toBeGreaterThan(0);
        expect(v3(left!.vertices).filter(([, y]) => y >= anchor)).toEqual(fixed);
        expect(v3(left!.vertices).some(([, y, z], i) => y < anchor && Math.abs(z - vec3At(right!.vertices, i)[2]) > .01)).toBeTrue();
        expect(left!.detailUVs).toBe(part.detailUVs);
        expect(right!.detailUVs).toBe(part.detailUVs);
    }
});
