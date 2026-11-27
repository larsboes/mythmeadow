import { expect, test } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { acceptedEncoding, createCompressionCache } from "../../server/compression";

test("Brotli wins over gzip, and q=0 refuses an encoding", () => {
    expect(acceptedEncoding("gzip, deflate, br, zstd")).toBe("br");
    expect(acceptedEncoding("gzip;q=1.0, br;q=0")).toBe("gzip");
    expect(acceptedEncoding("GZIP")).toBe("gzip");
    expect(acceptedEncoding("identity")).toBeUndefined();
    expect(acceptedEncoding(null)).toBeUndefined();
});

test("compressed assets decode to the original and are cached per encoding", () => {
    const compress = createCompressionCache();
    const source = "const valley = 'Fablefurrow';\n".repeat(200);
    const br = compress("/app.js", "br", source);
    expect(compress("/app.js", "br", "ignored once cached")).toBe(br);
    expect(brotliDecompressSync(br).toString()).toBe(source);
    expect(gunzipSync(compress("/app.js", "gzip", source)).toString()).toBe(source);
});
