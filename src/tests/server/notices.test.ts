import { expect, test } from "bun:test";
import { filesWithoutNotice, supplementText } from "../../server/build-browser";

// `buildBrowser` applies both to its real output, so every server start, bundle and browser test checks it.
test("the supplements hold the notices that Vite's licence report omits", () => {
    const notices = supplementText();
    for (const text of ["## vite (module preload helpers)", "## rolldown (runtime helpers)", "copyright Bevy contributors",
        "## AgX ", "Copyright (c) 2023 Tomasz Stachowiak", "SIL OPEN FONT LICENSE", "Morten S. Mikkelsen",
        "Arseny Kapoulkine", "## Draco ", "Binomial LLC", "## Zstandard ", "## Box3D ", "## compiler_builtins"]) {
        expect(notices).toContain(text);
    }
});

test("a new font, sound or decoder needs a notice", () => {
    expect(filesWithoutNotice(["/assets/Inter-Regular-a1.ttf", "/assets/draco-b2.js", "/assets/kernel.shared.wasm-c3.js",
        "/assets/shallot_audio-d4.wasm", "/assets/avatar-meshes-e5.js", "/index.html"])).toEqual([]);
    expect(filesWithoutNotice(["/assets/Other-f6.woff2", "/assets/codec.wasm-g7.js", "/assets/song-h8.ogg"]))
        .toEqual(["Other-f6.woff2", "codec.wasm-g7.js", "song-h8.ogg"]);
});
