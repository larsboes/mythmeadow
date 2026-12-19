import { expect, test } from "bun:test";
import { currentWork, matchingChecks, wardrobeStatus } from "../../scripts/status";
import { cast, fittedLook, offeredLook } from "../client/render/avatar/avatar-cast";
import { cardLook, outfitsFor } from "../client/views/lookbook";
import { signatureFor } from "../client/render/avatar/avatar-signatures";
import { characters, collectionWardrobe, defaultWardrobe, styleCollections } from "../domain/characters";

test("the handoff lists issues labeled now first, then the rest by number", () => {
    const issue = (number: number, title: string, ...labels: string[]) => ({ number, title, labels: labels.map(name => ({ name })) });
    const json = JSON.stringify([issue(31, "Detail"), issue(8, "Follow-ups"), issue(29, "Lag", "bug", "now")]);
    expect(currentWork(json)).toEqual(["#29 Lag (now)", "#8 Follow-ups", "#31 Detail"]);
    expect(currentWork("[]")).toEqual([]);
});

test("path hints include all relevant verification guides", () => {
    const names = (file: string) => matchingChecks([file]).map(check => check.name);
    const paths = ["src/client/views/outfit-rack.ts", "src/client/views/lookbook.ts", "src/client/render/avatar/avatar-mesh-codec.ts"];
    const guides = matchingChecks(paths);
    expect(guides.find(check => check.file === "docs/checks/avatar-creature-art.md")?.matches).toEqual(paths);
    expect(names("e2e/dressing-room.e2e.ts")).toEqual(["avatar-creature-art", "save-and-coop-check", "visual-check"]);
    expect(names("src/client/render/avatar/avatar-mesh-codec.ts")).toContain("scene-perf-check");
    expect(names("./src/domain/regions/home-farm.ts")).toEqual(expect.arrayContaining([
        "terrain-authoring", "save-and-coop-check", "visual-check",
    ]));
    for (const file of ["optimize-avatar.ts", "turnarounds.py", "score-avatars.py", "avatar_rank.py"]) {
        expect(names(`scripts/${file}`)).toEqual(expect.arrayContaining(["avatar-creature-art", "visual-check"]));
    }
    expect(names("scripts/character/footwear.py")).toContain("avatar-creature-art");
    expect(names("src/client/render/scene/gpu-atlas.ts")).toContain("scene-perf-check");
    expect(names("src/domain/characters.ts")).toContain("save-and-coop-check");
    for (const path of ["src/client/world3d/frame-policy.ts", "scripts/scene-shot-profile.ts", "scripts/scene-shot-soak.ts",
        "src/client/net/local-room.ts", "package.json", "bun.lock"]) {
        expect(names(path)).toContain("world-3d-profile");
    }
    expect(names("src/client/world3d/house-shapes.ts")).not.toContain("world-3d-profile");
    expect(names("unrelated.txt")).toEqual([]);
});

test("each offered card and collection has a fitted look and each Studio button selects its own registered look", () => {
    const rows = wardrobeStatus();
    expect(rows.map(row => row.name)).toEqual(characters.map(character => character.name));
    for (const [index, row] of rows.entries()) {
        expect(row.cards.some(card => card.name === "Signature"), row.name).toBeTrue();
        expect(row.collections.map(set => set.id)).toEqual(styleCollections.map(set => set.id));
        for (const set of row.collections) {
            expect(set.offered, `${row.name} ${set.id}`).toBe(offeredLook(row.name, collectionWardrobe(styleCollections.find(c => c.id === set.id)!, index)) !== undefined);
        }
        for (const [i, card] of row.cards.entries()) {
            const style = cardLook(index, outfitsFor(index)[i]!);
            expect(offeredLook(row.name, style), row.name + " " + card.name).toBe(card.mesh);
            const studio = { ...defaultWardrobe, ease: style.ease, sleeve: style.sleeve };
            cast.find(study => study.key === card.mesh)!.dress(studio);
            expect(style, card.mesh).toEqual(studio);
        }
    }
    expect(new Set(cast.map(row => row.key)).size).toBe(cast.length);
    for (const { key, character, dress } of cast) {
        const index = rows.findIndex(row => row.name === character);
        const style = { ...defaultWardrobe };
        dress(style);
        expect(fittedLook(character, style), key).toBe(key);
        const retired = key === "kit-evening";
        expect(rows[index]!.studio.some(name => name === key), key).toBe(!retired);
        expect(signatureFor(index, style)).toBe(key);
    }
});
