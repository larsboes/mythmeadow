import { expect, test } from "bun:test";
import { expectSole } from "./sole";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, wardrobe } from "../../domain/characters";
import { limit, steps } from "../../domain/tailoring";
import { readCloudSave } from "../../domain/cloud-save";
import { castEnabled, castStudy, fittedLook, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { loadLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { loadSignatureMesh, overlaysFor, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { excursions, travelLooks } from "../../client/render/avatar/avatar-travel";
import { v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const mira = characters.findIndex(row => row.name === "Mira");

test("the illustrated travel collar wraps outside the blouse when a haircut changes the model", async () => {
    const style = { ...defaultWardrobe, top: wardrobe.top.indexOf("Wayfarer"), hairStyle: 1 };
    const signature = signatureFor(mira, style)!;
    expect(signature).toBe("mira-autumn");
    await loadSignatureMesh(signature);
    const model = avatarModel(mira, style);
    const blouse = model.find(mesh => mesh.color === "#292a32")!;
    const collar = model.find(mesh => mesh.color === "#f4eee4")!;
    const edge = Math.min(...v3(collar.vertices).map(v => v[1]));
    const front = (y: number) => Math.max(...v3(blouse.vertices).filter(v => v[1] === y).map(v => v[2]));
    const levels = [...new Set(v3(blouse.vertices).map(v => v[1]))].sort((a, b) => b - a);
    const [high, low] = [levels[0]!, levels[1]!];
    const surface = front(low) + (front(high) - front(low)) * (edge - low) / (high - low);
    const lip = Math.max(...v3(collar.vertices).filter(v => v[1] === edge).map(v => v[2]));
    expect(lip - surface).toBeGreaterThan(0);
    expect(lip - surface).toBeLessThan(.012);
});

test("Trips append distinct fitted tops and preserve dyes, saves, fallbacks and original proportions", async () => {
    expect(wardrobe.top.slice(23, 28)).toEqual(["Gallery Day", "Harbour Walk", "Coastal Express", "Sunday Social", "Cider Terrace"]);
    expect(characters.map(row => row.name)).toEqual(["Rowan", "Jun", "Mira", "Kit", "Ren", "Mei", "Linnea"]);
    expect(wardrobe.top.slice(28, 41)).toEqual([
        "Nordic Breeze", "Riviera", "Rose Garden", "Archipelago", "Afternoon Tea", "Pearl Cashmere", "Camellia Tweed",
        "Reading Terrace", "Sound Crossing", "Poppy Picnic", "Inlet Morning", "Cloud Cashmere", "Orchid Tweed",
    ]);
    for (const [name, { label, overlay, sneakers }] of Object.entries(excursions)) {
        const study = castStudy(name)!;
        const { key } = study;
        const id = characters.findIndex(row => row.name === study.character);
        const style = { ...defaultWardrobe, hair: 3, coat: 1, shoeDye: 4, hips: 2, bag: 1, hairStyle: 4 };
        study.dress(style);
        expect(style).toEqual({ ...defaultWardrobe, top: wardrobe.top.indexOf(label), hair: 3, coat: 1, shoeDye: 4, hips: 2 });
        expect(fittedLook(study.character, style)).toBe(key);
        expect(fittedLook(study.character, signatureWardrobe(id))).not.toBe(key);
        const fallback = `${signatureFor(id)!}-autumn` as const;
        expect(signatureFor(id, style)).toBe(castEnabled(study.character) ? key : fallback);
        const saved = encodeWardrobe(style);
        const cloud = readCloudSave({ appearance: id, style: saved, looks: [{ name: label, style: saved }],
            boutique: { crowns: 25, owned: {} } });
        expect(decodeWardrobe(cloud?.looks[0]?.style)).toEqual(style);
        const mixed = { ...style, hairStyle: 3 };
        const base = signatureFor(id, mixed)!;
        expect(base).toBe(fallback);
        expect(overlaysFor(id, mixed, base).top).toBe(overlay);
        const parts = await loadLook(await study.load());
        const boot = parts.findIndex(part => part.binding === "boot");
        const fit = tailorFigure(study, parts, { ...style, bootHeight: 4 });
        expect(fit[boot]!.vertexColors).not.toEqual(parts[boot]!.vertexColors);
        if (sneakers) {
            for (const side of [-1, 1]) expectSole(v3(fit[boot]!.vertices).filter(([x]) => x * side > 0), true, key);
        }
    }
});

test("a fresh Signature selects Wayfarer without migrating saved Creek Guide or other characters", () => {
    const fresh = signatureWardrobe(mira);
    expect(signatureFor(mira, fresh)).toBe(castEnabled("Mira") ? "mira-wayfarer" : "mira");
    expect(fresh).toEqual({ ...defaultWardrobe, top: castEnabled("Mira") ? 22 : 0 });
    for (const index of characters.keys()) if (index !== mira) expect(signatureWardrobe(index)).toEqual(defaultWardrobe);
    expect(decodeWardrobe(encodeWardrobe(defaultWardrobe))?.top).toBe(0);
});

test("Mira’s travel cuts append to the catalog without replacing Creek Guide or changing saved dyes and fit", () => {
    expect(fittedLook("Mira", defaultWardrobe)).toBe("mira-study");
    expect(wardrobe.top.slice(19, 23)).toEqual(["Rose tweed", "Creekside", "Ferry Day", "Wayfarer"]);
    const keep = { earrings: 1, neckwear: 2, skin: 1, hair: 5, shoeDye: 2, waist: 3, coat: 1 };
    const style = { ...defaultWardrobe, ...keep, headwear: 3, onePiece: 1 };
    for (const { key, label, overlay } of travelLooks) {
        castStudy(key)!.dress(style);
        expect(style).toMatchObject({ ...keep, top: wardrobe.top.indexOf(label), onePiece: 0, headwear: 0 });
        expect(signatureFor(mira, style)).toBe(castEnabled("Mira") ? key : "mira-autumn");
        expect(fittedLook("Kit", style)).toBe(`kit-in-${key}`);
        const saved = encodeWardrobe(style);
        const cloud = readCloudSave({ appearance: mira, style: saved, looks: [{ name: label, style: saved }],
            boutique: { crowns: 25, owned: {} } });
        expect(decodeWardrobe(cloud?.style)).toEqual(style);
        expect(decodeWardrobe(cloud?.looks[0]?.style)).toEqual(style);
        const mixed = { ...style, hairStyle: 3 };
        expect(signatureFor(mira, mixed)).toBe("mira-autumn");
        expect(overlaysFor(mira, mixed, "mira-autumn").top).toBe(overlay);
    }
});

test("Poppy Picnic has a folded collar and shell buttons, not a contrast T-shirt", async () => {
    const study = castStudy("kit-poppy")!;
    const parts = await loadLook(await study.load());
    const blouse = parts.find(part => part.panel === "blouse")!;
    const buttons = parts.find(part => part.panel === "clasp")!;
    expect(Math.max(...v3(blouse.vertices).map(([, y]) => y))).toBeGreaterThan(2.65);
    expect(v3(buttons.vertices).some(([, y]) => y > 2.45)).toBeTrue();
    expect(Math.min(...study.recipe.pigments.coat)).toBeGreaterThan(230);
});

test("Camellia’s cropped tweed jacket covers the waistband and leaves the throat open", async () => {
    const study = castStudy("mei-camellia")!;
    const parts = await loadLook(await study.load());
    const jacket = parts.findIndex(part => part.panel === "jacket");
    const skirt = parts.findIndex(part => part.binding === "skirt");
    const style = { ...defaultWardrobe };
    study.dress(style);
    for (const step of [0, steps.indexOf(limit), steps.indexOf(-limit)]) {
        const fit = tailorFigure(study, parts, { ...style, ease: step, hem: step, waist: step });
        const bottom = Math.min(...v3(fit[jacket]!.vertices).map(([, y]) => y));
        const top = Math.max(...v3(fit[skirt]!.vertices).map(([, y]) => y));
        expect(top - bottom).toBeGreaterThan(.05);
    }
    const front = v3(parts[jacket]!.vertices).filter(([x, , z]) => Math.abs(x) < .02 && z > .07);
    expect(Math.max(...front.map(([, y]) => y))).toBeLessThan(2.60);
    // The back edge must turn inward to the nape, even if long hair hides the gap.
    const nape = v3(parts[jacket]!.vertices).filter(([x, y, z]) => Math.abs(x) < .012 && y > 2.59 && z < 0);
    expect(Math.max(...nape.map(([, , z]) => z))).toBeGreaterThan(-.085);
});

test("Wayfarer keeps the river collar, fitted waist and pinned twist clear of the shoulders", async () => {
    const kit = await loadLook(await castStudy("mira-wayfarer")!.load());
    const top = kit.find(part => part.panel === "blouse")!;
    const widthAt = (height: number) => Math.max(...v3(top.vertices)
        .filter(([, y]) => Math.abs(y - height) < .02).map(([x]) => Math.abs(x)));
    expect(widthAt(2.15)).toBeLessThan(.85 * widthAt(2.45));
    expect(v3(top.vertices).some(([, y, z]) => y > 2.66 && z < 0)).toBeTrue();
    const head = kit.find(part => part.binding === "body" && !part.panel)!;
    const hair = v3(head.vertices).filter((_, i) => vec3At(head.paintMasks!, i)[1]);
    expect(hair.some(([, y, z]) => y < 2.9 && z < -.23)).toBeTrue();
    expect(hair.every(([, y]) => y > 2.53)).toBeTrue();
});

test("Wayfarer has a white shirt and mini hem with independent dyes and shaded sleeves", async () => {
    const study = castStudy("mira-wayfarer")!;
    const style = { ...defaultWardrobe, blouseDye: 1 };
    study.dress(style);
    const kit = await loadLook(await study.load());
    const dyed = tailorFigure(study, kit, style);
    const blouse = kit.findIndex(part => part.panel === "blouse");
    const sleeves = kit.findIndex(part => part.panel === "sleeves");
    expect(kit[sleeves]!.binding).toBe("arm");
    const hem = Math.min(...v3(kit[sleeves]!.vertices).map(v => v[1]));
    expect(hem).toBeGreaterThan(study.recipe.joints.elbow);
    expect(hem).toBeLessThan(study.recipe.joints.shoulder - .18);
    expect(dyed[sleeves]!.vertexColors).not.toEqual(kit[sleeves]!.vertexColors);
    const skirt = kit.findIndex(part => part.binding === "skirt");
    expect(dyed[skirt]!.vertexColors).toEqual(kit[skirt]!.vertexColors);
    const { hip, knee } = study.recipe.joints;
    const edge = Math.min(...v3(kit[skirt]!.vertices).map(v => v[1]));
    expect(edge).toBeGreaterThan((hip + knee) / 2);
    expect(edge).toBeLessThan(hip - .2);
    for (const pigment of [study.recipe.pigments.coat, study.recipe.pigments.skirt]) {
        expect(Math.min(...pigment)).toBeGreaterThan(240);
        expect(Math.max(...pigment) - Math.min(...pigment)).toBeLessThan(10);
    }
    const colors = v3(dyed[blouse]!.vertexColors!);
    expect(colors).not.toEqual(v3(kit[blouse]!.vertexColors));
    expect(colors.filter(c => c.some(v => v >= 1)).length).toBeLessThan(colors.length / 2);
});

test("Mira can add the boater independently of the bag, skirt and hair", async () => {
    for (const { key } of travelLooks) {
        const study = castStudy(key)!;
        const style = { ...defaultWardrobe };
        study.dress(style);
        const kit = await loadLook(await study.load());
        const worn = (headwear: number) => kit.filter(part => !part.wear || part.wear({ ...style, headwear }));
        expect(worn(0).some(part => part.panel === "hat")).toBeFalse();
        expect(worn(2)).toHaveLength(worn(0).length + 1);
        expect(study.fits({ ...style, headwear: 2 })).toBeTrue();
        expect(study.fits({ ...style, headwear: 3 })).toBeFalse();
        style.headwear = 2;
        study.dress(style);
        expect(style.headwear).toBe(2);
        expect(worn(0).some(part => part.binding === "skirt")).toBe(key !== "mira-creekside");
        expect(worn(0).some(part => part.binding === "bag")).toBe(key !== "mira-ferry");
        expect(worn(0).some(part => part.binding === "waves")).toBe(key === "mira-ferry");
    }
});

test("the swept fringe fits inside the tilted boater above the brim", async () => {
    for (const key of ["mira-promenade", ...travelLooks.map(row => row.key)]) {
        const parts = await loadLook(await castStudy(key)!.load());
        // Undo the hat's tilt to measure the narrowest side of its crown, away from the sunglasses.
        const level = ([x, y, z]: readonly number[]) => y! - .079*x! + .028*z!;
        const hat = parts.find(part => part.panel === "hat")!;
        const band = v3(hat.vertices).filter(p => Math.abs(level(p) - 3.110) < .001 && p[2] < 0);
        const radius = Math.max(...band.map(([x]) => Math.abs(x)));
        const hair = parts.flatMap(part => v3(part.vertices).filter((v, i) => vec3At(part.paintMasks!, i)[1] && level(v) >= 3.083));
        expect(hair.length, key).toBeGreaterThan(0);
        expect(Math.max(...hair.map(([x, , z]) => Math.hypot(x, z+.015))), key).toBeLessThan(radius);
    }
});

test("Chic’s sand coat stays open from collar to hem over a separately colored dress", async () => {
    const kit = await loadLook(await castStudy("mira-chic")!.load());
    const coat = kit.find(part => part.panel === "trench")!;
    expect(v3(coat.vertices).some(([x, , z]) => Math.abs(x) < .045 && z > .05)).toBeFalse();
    for (const panel of [kit.find(part => part.panel === "bodice")!, kit.find(part => part.binding === "skirt")!]) {
        expect(v3(panel.paintMasks!).every(([dye]) => !dye)).toBeTrue();
        expect(v3(panel.vertices).some(([x, , z]) => Math.abs(x) < .025 && z > .12)).toBeTrue();
    }
});
