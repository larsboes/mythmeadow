/**
 * Measure alternative storage formats for the fitted looks in art/characters/meshes.
 *
 *   bun scripts/mesh-storage-study.ts mira-wayfarer kit-fjord   # sizes, round trips and decode times
 *   bun scripts/mesh-storage-study.ts --all                       # sizes only, every look
 *   bun scripts/mesh-storage-study.ts --emit <dir> <module.ts>...  # write each format for Git experiments
 *
 * Reads the committed modules and writes nothing. Formats:
 *   module   the committed .ts file (base64 strings)
 *   wire     the module after mesh-bundle's delta filter, as the server sends it
 *   bin      the packed exporter bytes without base64
 *   delta    bin after mesh-delta's byte filter
 *   mo-seq   meshoptimizer vertex codec and index sequence codec, byte-identical after decode
 *   mo       meshoptimizer vertex and triangle codecs, original order (the codec may rotate corners)
 *   mo-fetch meshoptimizer after vertex-fetch reordering; triangle order kept
 *   mo-cache meshoptimizer after vertex-cache and fetch reordering inside each hairTrim segment
 */
import { brotliCompressSync, brotliDecompressSync, constants, gzipSync } from "node:zlib";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { decodeMesh } from "../src/client/render/avatar/avatar-mesh-codec";
import { deltaPrefix, differenceMesh, restoreMesh } from "../src/mesh-delta";

const dir = resolve(import.meta.dirname, "../art/characters/meshes");
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

type Piece = { name: string; bytes: Uint8Array; trim: readonly (readonly [number, number])[] };
type Layout = { count: number; triangles: number; faces: number; weights: boolean; uv: boolean };

function loadLook(look: string): { text: string; pieces: Piece[] } {
    const text = readFileSync(look.endsWith(".ts") ? look : `${dir}/${look}.ts`, "utf8");
    const trim = JSON.parse(text.match(/export const hairTrim = (\[.*\]) as const/)?.[1] ?? "[]") as [number, number][];
    const keyed = [...text.matchAll(/^ {4}"([a-z0-9-]+)": "([A-Za-z0-9+/=]+)"/gm)];
    const pieces = keyed.length
        ? keyed.map(([, name, data]) => ({ name: name!, bytes: new Uint8Array(Buffer.from(data!, "base64")), trim: name === "body" ? trim : [] }))
        : [{ name: "mesh", bytes: new Uint8Array(Buffer.from(text.match(/export default "([A-Za-z0-9+/=]+)"/)![1]!, "base64")), trim }];
    return { text, pieces };
}

/** The exporter's layout: see pack() in scripts/export-avatar-mesh.py. */
function layout(bytes: Uint8Array): Layout {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(0, true), triangles = view.getUint32(4, true);
    const faces = 8 + 15 * count;
    const end = faces + 6 * triangles;
    const weights = bytes.length > end;
    const uv = bytes.length > end + count;
    if (bytes.length !== end + (weights ? count : 0) + (uv ? 4 + 4 * count : 0)) throw new Error("unexpected layout");
    return { count, triangles, faces, weights, uv };
}

/** Interleave one vertex per 16 or 20 bytes: position, normal, weight, color, mask, optional UV. */
function interleave(bytes: Uint8Array, l: Layout, order: Uint32Array) {
    const stride = l.uv ? 20 : 16;
    const out = new Uint8Array(l.count * stride);
    const w = l.faces + 6 * l.triangles, uv = w + l.count + 4;
    for (let n = 0; n < l.count; n++) {
        const i = order[n]!, o = n * stride;
        out.set(bytes.subarray(8 + 6 * i, 14 + 6 * i), o);
        out.set(bytes.subarray(8 + 6 * l.count + 3 * i, 11 + 6 * l.count + 3 * i), o + 6);
        out[o + 9] = l.weights ? bytes[w + i]! : 0;
        out.set(bytes.subarray(8 + 9 * l.count + 3 * i, 11 + 9 * l.count + 3 * i), o + 10);
        out.set(bytes.subarray(8 + 12 * l.count + 3 * i, 11 + 12 * l.count + 3 * i), o + 13);
        if (l.uv) out.set(bytes.subarray(uv + 4 * i, uv + 4 * i + 4), o + 16);
    }
    return { out, stride };
}

/** Undo interleave into the exporter layout so the existing decoder can read it. */
function deinterleave(vertices: Uint8Array, indices: Uint16Array, l: Layout) {
    const stride = l.uv ? 20 : 16;
    const bytes = new Uint8Array(8 + 15 * l.count + 6 * l.triangles + (l.weights ? l.count : 0) + (l.uv ? 4 + 4 * l.count : 0));
    const view = new DataView(bytes.buffer);
    view.setUint32(0, l.count, true);
    view.setUint32(4, l.triangles, true);
    const w = l.faces + 6 * l.triangles, uv = w + l.count + 4;
    for (let i = 0; i < l.count; i++) {
        const o = i * stride;
        bytes.set(vertices.subarray(o, o + 6), 8 + 6 * i);
        bytes.set(vertices.subarray(o + 6, o + 9), 8 + 6 * l.count + 3 * i);
        if (l.weights) bytes[w + i] = vertices[o + 9]!;
        bytes.set(vertices.subarray(o + 10, o + 13), 8 + 9 * l.count + 3 * i);
        bytes.set(vertices.subarray(o + 13, o + 16), 8 + 12 * l.count + 3 * i);
        if (l.uv) bytes.set(vertices.subarray(o + 16, o + 20), uv + 4 * i);
    }
    bytes.set(new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength), l.faces);
    if (l.uv) bytes.set([85, 86, 48, 49], w + l.count);
    return bytes;
}

function readIndices(bytes: Uint8Array, l: Layout) {
    return new Uint32Array(new Uint16Array(bytes.slice(l.faces, l.faces + 6 * l.triangles).buffer));
}

/** Triangle order: "keep", or vertex-cache order inside each segment between hairTrim boundaries. */
function reorder(indices: Uint32Array, l: Layout, mode: "none" | "fetch" | "cache", trim: Piece["trim"]) {
    const tris = new Uint32Array(indices);
    if (mode === "cache") {
        const cuts = [...new Set([0, ...trim.flat(), l.triangles])].sort((a, b) => a - b);
        for (let s = 0; s + 1 < cuts.length; s++) {
            const segment = tris.slice(3 * cuts[s]!, 3 * cuts[s + 1]!);
            const original = segment.slice();
            const [remap] = MeshoptEncoder.reorderMesh(segment, true, false);
            const inverse = new Map<number, number>();
            for (const v of original) inverse.set(remap[v]!, v);
            tris.set(segment.map(v => inverse.get(v)!), 3 * cuts[s]!);
        }
    }
    const order = new Uint32Array(l.count);
    if (mode === "none") order.forEach((_, i) => { order[i] = i; });
    else {
        // Vertex-fetch order: new vertex n is the n-th distinct vertex the triangles touch.
        const remap = new Int32Array(l.count).fill(-1);
        let next = 0;
        for (const v of tris) if (remap[v] === -1) { remap[v] = next; order[next++] = v; }
        if (next !== l.count) throw new Error("unreferenced vertices");
        tris.forEach((v, i) => { tris[i] = remap[v]!; });
    }
    return { tris, order };
}

type Mode = "seq" | "none" | "fetch" | "cache";
type Encoded = { vertices: Uint8Array; indices: Uint8Array; l: Layout; stride: number; sequence: boolean };

/** "seq" stores indices with the sequence codec, which keeps every corner; the triangle codec may rotate corners. */
function meshopt(piece: Piece, mode: Mode): Encoded {
    const l = layout(piece.bytes);
    const { tris, order } = reorder(readIndices(piece.bytes, l), l, mode === "seq" ? "none" : mode, piece.trim);
    const { out, stride } = interleave(piece.bytes, l, order);
    const vertices = MeshoptEncoder.encodeVertexBuffer(out, l.count, stride);
    const sequence = mode === "seq";
    const encodeIndices = sequence ? MeshoptEncoder.encodeIndexSequence : MeshoptEncoder.encodeIndexBuffer;
    const indices = encodeIndices(new Uint8Array(tris.buffer), tris.length, 4);
    return { vertices, indices, l, stride, sequence };
}

function decodeMeshopt({ vertices, indices, l, stride, sequence }: Encoded) {
    const v = new Uint8Array(l.count * stride);
    MeshoptDecoder.decodeVertexBuffer(v, l.count, stride, vertices);
    const i = new Uint16Array(3 * l.triangles);
    (sequence ? MeshoptDecoder.decodeIndexSequence : MeshoptDecoder.decodeIndexBuffer)(new Uint8Array(i.buffer), i.length, 2, indices);
    return deinterleave(v, i, l);
}

/** Each triangle's three vertices, as their full attribute bytes, in triangle order. */
function triangleKeys(bytes: Uint8Array) {
    const l = layout(bytes);
    const idx = readIndices(bytes, l);
    const { out, stride } = interleave(bytes, l, Uint32Array.from({ length: l.count }, (_, i) => i));
    const key = (v: number) => Buffer.from(out.subarray(v * stride, v * stride + stride)).toString("hex");
    return Array.from({ length: l.triangles }, (_, t) => [key(idx[3 * t]!), key(idx[3 * t + 1]!), key(idx[3 * t + 2]!)].join("|"));
}

/** Compare a reordered mesh with the original: same triangles per hairTrim segment, same order when asked. */
function sameGeometry(a: Uint8Array, b: Uint8Array, trim: Piece["trim"], ordered: boolean) {
    // The triangle codec may rotate a triangle's corners; compare each triangle by its lowest rotation.
    const norm = (k: string) => { const c = k.split("|"); return [0, 1, 2].map(r => [...c.slice(r), ...c.slice(0, r)].join("|")).sort()[0]!; };
    const ka = triangleKeys(a).map(norm), kb = triangleKeys(b).map(norm);
    if (ka.length !== kb.length) return false;
    if (ordered) return ka.every((k, i) => k === kb[i]);
    const cuts = [...new Set([0, ...trim.flat(), ka.length])].sort((x, y) => x - y);
    for (let s = 0; s + 1 < cuts.length; s++) {
        const x = ka.slice(cuts[s], cuts[s + 1]).sort(), y = kb.slice(cuts[s], cuts[s + 1]).sort();
        if (x.some((k, i) => k !== y[i])) return false;
    }
    return true;
}

const br = (b: Uint8Array, q = 5) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: q } }).length;
const gz = (b: Uint8Array) => gzipSync(b, { level: 6 }).length;
const concat = (parts: Uint8Array[]) => Buffer.concat(parts);
const deltaOf = (b: Uint8Array) => { const c = new Uint8Array(b); differenceMesh(c); return c; };

/** The module as mesh-bundle rewrites it: each base64 literal replaced by its delta-filtered form. */
function wireModule(text: string) {
    return text.replace(/"([A-Za-z0-9+/=]{64,})"/g, (_, data: string) =>
        JSON.stringify(deltaPrefix + Buffer.from(deltaOf(Buffer.from(data, "base64"))).toString("base64")));
}

/** `quick` skips Brotli 11 and the reordered meshopt variants, for the whole folder. */
function sizes(look: string, verify: boolean, quick = false) {
    const { text, pieces } = loadLook(look);
    const wire = Buffer.from(wireModule(text));
    const bin = concat(pieces.map(p => p.bytes));
    const delta = concat(pieces.map(p => deltaOf(p.bytes)));
    const row: Record<string, number> = {
        module: Buffer.byteLength(text), "module+br5": br(Buffer.from(text)),
        "wire+br5": br(wire), "wire+gz": gz(wire),
        bin: bin.length, "bin+gz": gz(bin), "bin+br5": br(bin),
        "delta+gz": gz(delta), "delta+br5": br(delta),
        ...quick ? {} : { "bin+br11": br(bin, 11), "delta+br11": br(delta, 11) },
    };
    const checks: string[] = [];
    for (const mode of quick ? ["seq"] as const : ["seq", "none", "fetch", "cache"] as const) {
        const name = mode === "seq" ? "mo-seq" : mode === "none" ? "mo" : `mo-${mode}`;
        const encoded = pieces.map(p => ({ p, e: meshopt(p, mode) }));
        const blob = concat(encoded.flatMap(({ e }) => [e.vertices, e.indices]));
        row[name] = blob.length;
        row[`${name}+gz`] = gz(blob);
        row[`${name}+br5`] = br(blob);
        if (!quick) row[`${name}+br11`] = br(blob, 11);
        if (!verify) continue;
        for (const { p, e } of encoded) {
            const back = decodeMeshopt(e);
            const same = mode === "seq" ? Buffer.from(back).equals(Buffer.from(p.bytes))
                : sameGeometry(p.bytes, back, p.trim, mode !== "cache");
            if (!same) throw new Error(`${look}/${p.name} ${name}: decoded mesh differs`);
        }
        checks.push({
            seq: "mo-seq: byte-identical to the exporter bytes",
            none: "mo: same vertices and triangle order; corners of some triangles rotated (winding kept)",
            fetch: "mo-fetch: same triangles in the same order; vertices permuted, corners rotated",
            cache: "mo-cache: same triangles within each hairTrim segment; triangle order, vertex order and corners changed",
        }[mode]);
    }
    return { row, checks, pieces };
}

function time<T>(fn: () => T, runs: number) {
    fn();
    const start = Bun.nanoseconds();
    for (let i = 0; i < runs; i++) fn();
    return (Bun.nanoseconds() - start) / runs / 1e6;
}

function decodeTimes(look: string) {
    const { pieces } = loadLook(look);
    const wire = pieces.map(p => deltaPrefix + Buffer.from(deltaOf(p.bytes)).toString("base64"));
    const encoded = pieces.map(p => meshopt(p, "fetch"));
    const brMo = encoded.map(e => brotliCompressSync(concat([e.vertices, e.indices])));
    const brDelta = pieces.map(p => brotliCompressSync(deltaOf(p.bytes)));
    const runs = 20;
    return {
        // Today: atob, delta restore and the Vec3 arrays, all in decodeMesh.
        "decodeMesh(wire)": time(() => wire.forEach(w => decodeMesh(w)), runs),
        // Only the byte stage of today's path.
        "atob+restore": time(() => wire.forEach(w => {
            const b = Uint8Array.from(atob(w.slice(1)), c => c.charCodeAt(0)); restoreMesh(b);
        }), runs),
        // The codec alone, into interleaved vertices and 16-bit indices: what a renderer reading typed arrays needs.
        "meshopt codec": time(() => encoded.forEach(({ vertices, indices, l, stride }) => {
            MeshoptDecoder.decodeVertexBuffer(new Uint8Array(l.count * stride), l.count, stride, vertices);
            MeshoptDecoder.decodeIndexBuffer(new Uint8Array(6 * l.triangles), 3 * l.triangles, 2, indices);
        }), runs),
        // Codec plus this script's JS loop back into the exporter layout for decodeMesh.
        "meshopt+deinterleave": time(() => encoded.forEach(e => decodeMeshopt(e)), runs),
        // The browser runs Brotli natively before JS sees the bytes; Bun's zlib is a rough stand-in.
        "brotli inflate (mo)": time(() => brMo.forEach(b => brotliDecompressSync(b)), runs),
        "brotli inflate (delta)": time(() => brDelta.forEach(b => brotliDecompressSync(b)), runs),
        "delta restore (bin)": time(() => pieces.forEach(p => restoreMesh(deltaOf(p.bytes))), runs),
    };
}

function heapAfterDecode(look: string) {
    const { pieces } = loadLook(look);
    const wire = pieces.map(p => deltaPrefix + Buffer.from(deltaOf(p.bytes)).toString("base64"));
    Bun.gc(true);
    const before = process.memoryUsage().heapUsed;
    const meshes = wire.map(w => decodeMesh(w));
    Bun.gc(true);
    const after = process.memoryUsage().heapUsed;
    const vertices = meshes.reduce((n, m) => n + m.vertices.length, 0);
    const triangles = meshes.reduce((n, m) => n + m.faces.length, 0);
    return { vertices, triangles, packedBytes: pieces.reduce((n, p) => n + p.bytes.length, 0), heapBytes: after - before };
}

const mib = (n: number) => (n / 1048576).toFixed(2);
const args = process.argv.slice(2);
if (args[0] === "--emit") {
    // Write each format of the given module files to <out>/<format>/<basename>, for Git delta experiments.
    const [, out, ...files] = args;
    for (const file of files) {
        const { text, pieces } = loadLook(file);
        const base = file.split("/").pop()!.slice(0, -3);
        const formats: Record<string, Uint8Array> = {
            module: Buffer.from(text),
            bin: concat(pieces.map(p => p.bytes)),
            delta: concat(pieces.map(p => deltaOf(p.bytes))),
            "mo-seq": concat(pieces.flatMap(p => { const e = meshopt(p, "seq"); return [e.vertices, e.indices]; })),
        };
        for (const [format, bytes] of Object.entries(formats)) await Bun.write(`${out}/${format}/${base}`, bytes);
    }
} else if (args[0] === "--all") {
    const looks = readdirSync(dir).filter(f => f.endsWith(".ts")).map(f => f.slice(0, -3));
    const total: Record<string, number> = {};
    let combos = 0;
    const comboTotal: Record<string, number> = {};
    for (const look of looks) {
        const { row } = sizes(look, false, true);
        const combo = look.includes("-in-");
        if (combo) combos++;
        for (const [k, v] of Object.entries(row)) {
            total[k] = (total[k] ?? 0) + v;
            if (combo) comboTotal[k] = (comboTotal[k] ?? 0) + v;
        }
    }
    console.log(`${looks.length} modules, ${combos} wearer-in-outfit combinations`);
    for (const k of Object.keys(total)) console.log(`${k.padEnd(12)} all ${mib(total[k]!).padStart(8)} MiB   combos ${mib(comboTotal[k]!).padStart(8)} MiB`);
} else {
    for (const look of args) {
        const { row, checks, pieces } = sizes(look, true);
        const l = pieces.map(p => layout(p.bytes));
        console.log(`\n${look}: ${pieces.length} pieces, ${l.reduce((n, x) => n + x.count, 0)} vertices, ${l.reduce((n, x) => n + x.triangles, 0)} triangles, uv ${l.every(x => x.uv)}, weights ${l.every(x => x.weights)}`);
        for (const [k, v] of Object.entries(row)) console.log(`  ${k.padEnd(12)} ${mib(v).padStart(7)} MiB`);
        for (const c of checks) console.log(`  verified ${c}`);
        for (const [k, v] of Object.entries(decodeTimes(look))) console.log(`  ${k.padEnd(24)} ${v.toFixed(1).padStart(6)} ms`);
        const h = heapAfterDecode(look);
        console.log(`  decoded heap ${mib(h.heapBytes)} MiB for ${mib(h.packedBytes)} MiB packed (${(h.heapBytes / h.vertices).toFixed(0)} B/vertex)`);
    }
}
