import { expect, test } from "bun:test";
import { expectSole } from "./sole";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, shoeChoices, wardrobe } from "../../domain/characters";
import { limit, steps } from "../../domain/tailoring";
import { cast, castEnabled, fittedLook, offeredCast } from "../../client/render/avatar/avatar-cast";
import { fitShoes, loadShoes } from "../../client/render/avatar/avatar-shoes";
import { loadLook } from "../../client/render/avatar/avatar-mesh-codec";
import { loadSignatureMesh, signatureFor, signatureParts, withOfflineSignature } from "../../client/render/avatar/avatar-signatures";
import { tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { avatarPoseTransform } from "../../client/render/avatar/avatar-rig";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const mira = characters.findIndex(row => row.name === "Mira");
const outfits = cast.filter(row => row.character === "Mira");

test("changing Mira’s fitted cut preserves a saved shoe choice, not a paid riding boot", () => {
    expect(wardrobe.footwear.slice(6)).toEqual(["Trail clogs", "White sneakers", "Pumps", "Lace-up boots"]);
    expect(outfits.filter(row => !("pattern" in row)).map(row => row.key).sort()).toEqual([
        "mira-chic", "mira-cloud", "mira-creekside", "mira-ferry", "mira-festival", "mira-inlet",
        "mira-orchid", "mira-promenade", "mira-study", "mira-wayfarer",
    ]);
    for (const { label } of shoeChoices) {
        const footwear = wardrobe.footwear.indexOf(label);
        const style = { ...defaultWardrobe, footwear, shoeDye: 2, waist: 1 };
        for (const study of outfits) {
            study.dress(style);
            expect(style).toMatchObject({ footwear, shoeDye: 2, waist: 1 });
            expect(decodeWardrobe(encodeWardrobe(style))).toEqual(style);
            expect(fittedLook("Mira", style)).toBe(study.key);
            const base = { ...defaultWardrobe };
            study.dress(base);
            expect(base.footwear).toBe(["mira-festival", "mira-chic"].includes(study.key) ? 1 : 0);
            expect(signatureFor(mira, style)).toBe(signatureFor(mira, base));
            expect(fittedLook("Mira", { ...style, hairStyle: 11 })).toBeUndefined();
        }
    }
});

for (const { name } of characters) {
    test(`${name} fits the shared shoes to every hem and keeps the selected hair`, async () => {
        await loadShoes();
        for (const study of offeredCast.filter(row => row.character === name)) {
            const kit = await loadLook(await study.load());
            const preset = { ...defaultWardrobe };
            study.dress(preset);
            const worn = kit.filter(part => !part.wear || part.wear(preset));
            for (const { key, label } of shoeChoices) {
                const footwear = wardrobe.footwear.indexOf(label);
                const style = { ...defaultWardrobe, independentHair: 1, hairStyle: 13, footwear };
                study.dress(style);
                expect(style, study.key).toEqual({ ...preset, independentHair: 1, hairStyle: 13, footwear });
                expect(fittedLook(name, style)).toBe(study.key);
                const fitted = fitShoes(study, worn, key);
                const shoes = fitted.filter(part => part.binding === "boot");
                expect(shoes, study.key).toHaveLength(1);
                const boot = shoes[0]!;
                for (const side of [-1, 1]) {
                    const foot = v3(boot.vertices).filter(([x]) => x * side > 0);
                    const center = foot.reduce((sum, [x]) => sum + x, 0) / foot.length;
                    expect(Math.abs(center), study.key).toBeCloseTo(study.recipe.shape.stance, 1);
                    const spans = fitted.filter(p => p.binding === "leg").map(part => {
                        const heights = v3(part.vertices).filter(([x]) => x * side > 0).map(v => v[1]);
                        return { low: Math.min(...heights), high: Math.max(...heights) };
                    }).sort((a, b) => a.low - b.low);
                    let reach = Math.max(...foot.map(v => v[1]));
                    for (const span of spans) if (span.low < reach) reach = Math.max(reach, span.high);
                    expect(reach, study.key + " " + label).toBeGreaterThan(study.recipe.joints.knee);
                }
            }
        }
    });
}

test.if(castEnabled("Mira"))("removing Festival boots removes the baked cuff shadow, not the calf dye", async () => {
    const key = "mira-festival";
    await loadSignatureMesh(key);
    const style = { ...defaultWardrobe, footwear: wardrobe.footwear.indexOf("Pumps") };
    const leg = signatureParts(key, style).find(part => part.binding === "leg")!;
    expect(v3(leg.paintMasks!).every(mask => mask[2] === 1)).toBeTrue();
    const red = (height: number) => {
        const ring = v3(leg.vertexColors!).filter((_, i) => Math.abs(vec3At(leg.vertices, i)[1] - height) < .001);
        return ring.reduce((sum, color) => sum + color[0], 0) / ring.length;
    };
    expect(Math.abs(red(.34) - red(.50))).toBeLessThan(.09);
});

test.if(castEnabled("Mira"))("one grounded pair per outfit, with no gaps at the ankles or dye on the legs", async () => {
    for (const study of outfits) await withOfflineSignature(study.key, () => checkPairs(study));

    function checkPairs(study: typeof outfits[number]) {
        const { key } = study;
        for (const { key: pair, label } of shoeChoices) {
            const style = { ...defaultWardrobe, footwear: wardrobe.footwear.indexOf(label) };
            study.dress(style);
            const parts = signatureParts(key, style);
            expect(parts.some(p => p.panel === "shaft")).toBeFalse();
            expect(parts.filter(p => p.binding === "boot")).toHaveLength(1);
            const index = parts.findIndex(p => p.binding === "boot");
            const shoe = parts[index]!;
            const dyed = tailorFigure(study, parts, { ...style, shoeDye: 2 });
            expect(dyed[index]!.vertexColors).not.toEqual(shoe.vertexColors);
            for (const [i, part] of parts.entries()) {
                if (part.binding === "leg") expect(dyed[i]!.vertexColors).toEqual(part.vertexColors);
            }
            for (const value of [-limit, limit]) {
                const kit = tailorFigure(study, parts, { ...style, bootHeight: steps.indexOf(value) });
                const boot = kit[index]!;
                if (label !== "Lace-up boots") expect(boot.vertices).toEqual(shoe.vertices);
                for (const side of [-1, 1]) {
                    const foot = v3(boot.vertices).filter(([x]) => x*side > 0);
                    expectSole(foot, pair === "sneakers", `${key} ${label} side=${side} height=${value}`);
                    let reach = Math.max(...foot.map(v => v[1]));
                    const legs = kit.filter(part => part.binding === "leg").map(part => {
                        const heights = v3(part.vertices).filter(([x]) => side*x > 0).map(v => v[1]);
                        return { low: Math.min(...heights), high: Math.max(...heights) };
                    }).sort((a, b) => a.low - b.low);
                    for (const leg of legs) if (leg.low < reach) reach = Math.max(reach, leg.high);
                    expect(reach, key + " " + label).toBeGreaterThan(study.recipe.joints.knee);
                    const heel = foot.find(v => v[1] < .001 && v[2] < -.02)!;
                    const toe = foot.find(v => v[1] < .001 && v[2] > .12)!;
                    const span = (a: typeof heel, b: typeof heel) => Math.hypot(a[1]-b[1], a[2]-b[2]);
                    for (const frame of gaitFrames) {
                        const pose = avatarPoseTransform(gaitPose("run", frame), study.recipe.joints);
                        expect(span(pose(heel, undefined, boot.binding), pose(toe, undefined, boot.binding)))
                            .toBeCloseTo(span(heel, toe), 6);
                    }
                }
            }
        }
    }
});
