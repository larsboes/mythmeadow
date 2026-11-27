import { brotliCompressSync, constants } from "node:zlib";

export type Encoding = "br" | "gzip";

/**
 * The best encoding the client accepts: Brotli, then gzip. An encoding with `q=0` is refused
 * (RFC 9110, section 12.5.3).
 */
export function acceptedEncoding(header: string | null): Encoding | undefined {
    const accepted = new Set<string>();
    for (const part of header?.split(",") ?? []) {
        const [name, ...params] = part.trim().toLowerCase().split(";");
        const q = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
        if (!q || Number(q.slice(2)) > 0) accepted.add(name!.trim());
    }
    return accepted.has("br") ? "br" : accepted.has("gzip") ? "gzip" : undefined;
}

// Quality 5 compresses the whole bundle in about 0.3 s and is 8% smaller than gzip on it.
// Measured on 2026-11-28 over the production build; quality 11 is slower for little gain.
const brotliQuality = { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } };

/** Compress once per path and encoding; the bundle is immutable for the life of the process. */
export function createCompressionCache() {
    const cache = new Map<string, Uint8Array<ArrayBuffer>>();
    return (path: string, encoding: Encoding, contents: string | Uint8Array) => {
        const key = `${encoding}:${path}`;
        let compressed = cache.get(key);
        if (!compressed) {
            const bytes = typeof contents === "string" ? new TextEncoder().encode(contents) : contents;
            compressed = encoding === "br"
                ? new Uint8Array(brotliCompressSync(bytes, brotliQuality))
                : Bun.gzipSync(new Uint8Array(bytes));
            cache.set(key, compressed);
        }
        return compressed;
    };
}
