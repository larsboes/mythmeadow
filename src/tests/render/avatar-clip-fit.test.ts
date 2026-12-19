import { expect, test } from "bun:test";
import { signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { fittedClip } from "../../client/render/avatar/avatar-clip-fit";
import { loadSignatureMesh, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { defaultWardrobe, readWardrobe } from "../../domain/characters";

// Crown contact and finite faces for each clip are in avatar-tailoring.test.ts.
test("returns empty when no ornament is selected and never mutates input parts", async () => {
    const look = signatureFor(0, signatureWardrobe(0));
    await loadSignatureMesh(look);
    const parts = signatureParts(look, signatureWardrobe(0));
    const snapshot = structuredClone(parts.map((m) => m.vertices));
    expect(fittedClip(parts, defaultWardrobe, 2.98)).toEqual([]);
    expect(fittedClip(parts, readWardrobe({ ornament: 99 }), 2.98)).toEqual([]);
    expect(parts.map((m) => m.vertices)).toEqual(snapshot);
});
