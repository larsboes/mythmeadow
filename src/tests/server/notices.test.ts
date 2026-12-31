import { expect, test } from "bun:test";
import { buildBrowser, noticesPath } from "../../server/build-browser";

/** Every font, decoder and WebAssembly file that may ship, with the heading of its notice. */
const embedded: readonly [file: RegExp, heading: string][] = [
    [/^Inter-Regular-.*\.ttf$/, "## Inter "],
    [/^shallot_audio-.*\.wasm$/, "## Rust libraries "],
    [/^kernel.*\.wasm-.*\.js$/, "## Box3D "],
    [/^mikktspace\.wasm-.*\.js$/, "## MikkTSpace "],
    [/^draco-.*\.js$/, "## Draco "],
    [/^basisu-.*\.js$/, "## Basis Universal "],
];

/** The first bytes of Shallot's Tony McMapface table. The minifier removes the notice beside it. */
const tonyTable = "Hz9+HIsHCFCNBQRYLAMEYJMFBGD7BwhgMwUEaGkH";

test("the browser build publishes a notice for all third-party code and media it ships", async () => {
    const files = await buildBrowser();
    const notices = files.get(noticesPath) as string;
    for (const heading of ["## @dylanebert/shallot ", "## meshoptimizer ", "## typegpu ", "## vite (module preload helpers)",
        "## rolldown (runtime helpers)", "## Bevy ", "## AgX ", "## MikkTSpace ", "## Zstandard ",
        "## compiler_builtins", "## hashbrown", "## dlmalloc"]) {
        expect(notices).toContain(heading);
    }
    const names = [...files.keys()].map(path => path.split("/").pop()!);
    for (const [file, heading] of embedded) {
        expect(names.some(name => file.test(name)), `${file} ships`).toBe(true);
        expect(notices).toContain(heading);
    }
    const unknown = names.filter(name => /\.(ttf|otf|woff2?|wasm|mp3|ogg|wav)$|\.wasm-|^(draco|basisu)-/.test(name)
        && !embedded.some(([file]) => file.test(name)));
    expect(unknown, "add a supplement to build-browser.ts for each").toEqual([]);
    expect([...files.values()].some(file => typeof file === "string" && file.includes(tonyTable))).toBe(true);
    expect(notices).toContain("Copyright (c) 2023 Tomasz Stachowiak");
}, 60_000);
