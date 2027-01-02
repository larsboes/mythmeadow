import { beforeAll, describe, expect, test } from "bun:test";
import { bottomDonor } from "../../client/render/avatar/avatar-borrowed";
import { lower } from "../../client/render/avatar/avatar-bottom";
import { castStudy, offeredCast, offeredLook } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { loadLookTexture } from "../../client/render/avatar/avatar-projection";
import { loadLookMeshes, loadSignatureMesh, signatureParts } from "../../client/render/avatar/avatar-signatures";
import type { FittedMesh } from "../../client/render/avatar/avatar-study";
import { characters, chooseWardrobeItem, defaultWardrobe, outfitBottoms, wardrobe, type Wardrobe } from "../../domain/characters";

const bottomOf = (label: typeof outfitBottoms[number]["label"]) => wardrobe.bottom.indexOf(label);
const mira = characters.findIndex(row => row.name === "Mira");
function dressed(key: Parameters<typeof castStudy>[0], edit: (style: Wardrobe) => void = () => {}) {
    const style = { ...defaultWardrobe };
    castStudy(key)!.dress(style);
    edit(style);
    return style;
}
const lowerOf = (parts: readonly FittedMesh[]) => parts.filter(part => lower.has(part.binding));
const shape = (parts: readonly FittedMesh[]) => parts.map(part => Array.from(part.vertices));
const paint = (parts: readonly FittedMesh[]) => parts.map(part => Array.from(part.vertexColors ?? []));
const petals = bottomOf("Petal wrap"), cargo = bottomOf("Cargo trousers");

test("saved bottom indices keep their meaning", () => {
    expect(wardrobe.bottom.slice(4, 16)).toEqual(["Petal wrap", "Knife pleats", "Ferry skirt", "Fan skirt", "Fluted skirt",
        "Tweed skirt", "Poppy skirt", "Cargo trousers", "Patched trousers", "Orchard trousers", "Harbour trousers", "Charcoal twill"]);
});

test("every character can wear every outfit bottom with every top that takes a separate one", () => {
    for (const study of offeredCast.filter(row => row.separates)) {
        for (const { label, outfit } of outfitBottoms) {
            const style = dressed(study.key, mix => chooseWardrobeItem(mix, "bottom", bottomOf(label)));
            expect(offeredLook(study.character, style), `${study.key} + ${label}`).toBe(study.key);
            const donor = bottomDonor(study, style)!.study;
            expect(donor.character).toBe(study.character);
            expect("pattern" in donor ? donor.pattern : donor.key).toBe(outfit);
        }
    }
});

test("only skirts take the bottom dye", () => {
    const style = dressed("mira-wayfarer", mix => chooseWardrobeItem(mix, "bottom", petals));
    chooseWardrobeItem(style, "trousers", 4);
    expect(offeredLook("Mira", style)).toBe("mira-wayfarer");
    chooseWardrobeItem(style, "bottom", cargo);
    expect(style.trousers).toBe(0);
    chooseWardrobeItem(style, "trousers", 4);
    expect(offeredLook("Mira", style)).toBeUndefined();
});

describe("a Scout top over a borrowed bottom", () => {
    const scout = "mira-in-jun-scout", wayfarer = "mira-wayfarer";
    beforeAll(async () => {
        await loadSignatureMesh(scout, dressed(scout, mix => { mix.bottom = petals; }));
        await loadSignatureMesh(wayfarer);
    });
    const plain = () => signatureParts(scout, dressed(scout));
    const own = () => lowerOf(signatureParts(wayfarer, dressed(wayfarer)));

    test("takes the legs, skirt and shoes of the other outfit and keeps the top", () => {
        const mix = signatureParts(scout, dressed(scout, style => { style.bottom = petals; }));
        expect(shape(mix.filter(part => !lower.has(part.binding)))).toEqual(shape(plain().filter(part => !lower.has(part.binding))));
        expect(lowerOf(mix).map(part => part.faces.length)).toEqual(own().map(part => part.faces.length));
        const shoes = (parts: readonly FittedMesh[]) => shape(parts.filter(part => part.binding === "boot"));
        expect(shoes(mix)).toEqual(shoes(own()));
    });

    test("wears the pair that the player picks", () => {
        const pumps = wardrobe.footwear.findIndex(label => /pumps/i.test(label));
        const boots = (footwear: number) => shape(signatureParts(scout, dressed(scout, style => {
            style.bottom = petals;
            if (footwear) chooseWardrobeItem(style, "footwear", footwear);
        })).filter(part => part.binding === "boot"));
        expect(boots(pumps)).not.toEqual(boots(0));
    });

    test("stays inside the tunic that hangs over it", () => {
        const mix = signatureParts(scout, dressed(scout, style => { style.bottom = petals; }));
        const tunic = mix.find(part => part.panel === "tunic")!;
        const radii = (part: FittedMesh, y: number, side: number) => {
            const found: number[] = [];
            for (let i = 0; i < part.vertices.length; i += 3) {
                const [x, at, z] = part.vertices.subarray(i, i + 3) as unknown as [number, number, number];
                if (Math.abs(at - y) < .03 && Math.abs(Math.atan2(x, z) - side) < .2) found.push(Math.hypot(x, z));
            }
            return found;
        };
        const skirts = mix.filter(part => part.binding === "skirt"), loose = own().filter(part => part.binding === "skirt");
        let compared = 0, outside = 0;
        for (const y of [1.8, 1.85]) for (const side of [-2.4, -1.6, -.8, 0, .8, 1.6, 2.4]) {
            const cloth = radii(tunic, y, side), under = skirts.flatMap(part => radii(part, y, side));
            if (!cloth.length || !under.length) continue;
            compared++;
            expect(Math.max(...under)).toBeLessThan(Math.max(...cloth));
            outside += Number(Math.max(...loose.flatMap(part => radii(part, y, side))) >= Math.max(...cloth));
        }
        expect(compared).toBeGreaterThan(6);
        // Without the rule, the same skirt reaches through the tunic.
        expect(outside).toBeGreaterThan(0);
    });

    test("keeps the top's dye off the bottom and the bottom's dye off the top", () => {
        const parts = (edit: Partial<Wardrobe>) => signatureParts(scout, dressed(scout, style => { Object.assign(style, { bottom: petals }, edit); }));
        const base = parts({}), coat = parts({ coat: 4 }), trousers = parts({ trousers: 4 });
        const top = (mix: FittedMesh[]) => paint(mix.filter(part => !lower.has(part.binding)));
        expect(paint(lowerOf(coat))).toEqual(paint(lowerOf(base)));
        expect(top(coat)).not.toEqual(top(base));
        expect(paint(lowerOf(trousers))).not.toEqual(paint(lowerOf(base)));
        expect(top(trousers)).toEqual(top(base));
    });

    test("reads each half of the stacked detail image", async () => {
        const style = dressed(scout, mix => { mix.bottom = petals; });
        for (const part of signatureParts(scout, style)) {
            if (!part.detailUVs) continue;
            const rows = part.detailUVs.filter((value, i) => i % 2 && value >= 0);
            expect(rows.every(v => lower.has(part.binding) ? v >= .5 && v <= 1 : v <= .5)).toBeTrue();
        }
        const asked: string[] = [];
        // A missing half must not shade the other one.
        expect(await loadLookTexture(scout, style, "preview", name => { asked.push(name); return Promise.resolve(undefined); })).toBeUndefined();
        expect(asked).toEqual([scout, wayfarer]);
    });

    test("loads the other outfit with the look and names a missing one", async () => {
        const style = dressed(scout, mix => { mix.bottom = petals; });
        const sources = await loadLookMeshes(scout, style);
        expect([...sources.keys()]).toEqual([scout, wayfarer]);
        expect(() => signatureParts(scout, style, new Map([[scout, sources.get(scout)!]]))).toThrow(wayfarer);
        const model = avatarModel(mira, dressed(scout, mix => Object.assign(mix, { bottom: petals, hips: 8, waist: 2, hem: 8 })));
        expect(model.every(part => part.vertices.every(Number.isFinite))).toBeTrue();
    });
});
