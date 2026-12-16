import { expect, test } from "bun:test";
import { characters } from "../../domain/characters";
import { castEnabled, castStudy, fittedLook } from "../../client/render/avatar/avatar-cast";
import { signatureFor, spriteFrame } from "../../client/render/avatar/avatar-signatures";
import { villagers, villagerOrder, villagerStyle } from "../../client/render/scene/villagers";
import { sharpenPixels } from "../../client/render/sprite-pixels";

test("each stage costume resolves to its own wearer's fit and retains an illustrated fallback", () => {
    for (const role of villagerOrder) {
        const { appearance, fit, coat, hair, skin, style } = villagers[role];
        const character = characters[appearance]!.name;
        const costume = villagerStyle(role);
        expect(costume).toMatchObject({ coat, hair, skin });
        expect(fittedLook(character, costume)).toBe(fit);
        if (castEnabled(character)) {
            expect(signatureFor(appearance, costume)).toBe(fit);
            expect(spriteFrame(fit).padding).toBe(1);
        }
        const fallback = signatureFor(appearance, style);
        expect(fallback).toBeDefined();
        expect(castStudy(fallback!)).toBeUndefined();
    }
});

test("fine contrast strengthens a seam but not a transparent boundary", () => {
    const data = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < data.length; i += 4) data.set([140, 140, 140, 255], i);
    data.set([100, 100, 100, 255], 16);
    const edge = data.slice();
    edge[7] = 0;
    const original = edge.slice();
    sharpenPixels(edge, 3, 3);
    expect(edge).toEqual(original);
    sharpenPixels(data, 3, 3);
    expect(data[16]).toBeLessThan(100);
    expect(data[19]).toBe(255);
});
