import { expect, test } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import rowan from "../../../art/characters/meshes/rowan";
import { deltaPrefix, differenceMesh, restoreMesh } from "../../mesh-delta";
import { decodeMesh } from "../../client/render/avatar/avatar-mesh-codec";
import { acceptedEncoding, createCompressionCache } from "../../server/compression";

test("the browser gets identical illustrated mesh bytes with smaller compressed transfers", () => {
    const compress = createCompressionCache();
    const bytes = Buffer.from(rowan, "base64");
    differenceMesh(bytes);
    const encoded = deltaPrefix + bytes.toString("base64");
    expect(compress("packed", "br", encoded).length).toBeLessThan(compress("raw", "br", rowan).length);
    restoreMesh(bytes);
    expect(bytes.toString("base64") === rowan).toBeTrue();
    expect(decodeMesh(encoded)).toEqual(decodeMesh(rowan));
});

test("Brotli wins over gzip, and q=0 refuses an encoding", () => {
    expect(acceptedEncoding("gzip, deflate, br, zstd")).toBe("br");
    expect(acceptedEncoding("gzip;q=1.0, br;q=0")).toBe("gzip");
    expect(acceptedEncoding("GZIP")).toBe("gzip");
    expect(acceptedEncoding("identity")).toBeUndefined();
    expect(acceptedEncoding(null)).toBeUndefined();
});

test("compressed assets decode to the original and are cached per encoding", () => {
    const compress = createCompressionCache();
    const source = "const valley = 'Mythmeadow';\n".repeat(200);
    const br = compress("/app.js", "br", source);
    expect(compress("/app.js", "br", "ignored once cached")).toBe(br);
    expect(brotliDecompressSync(br).toString()).toBe(source);
    expect(gunzipSync(compress("/app.js", "gzip", source)).toString()).toBe(source);
});
