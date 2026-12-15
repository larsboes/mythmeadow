import type { Page } from "@playwright/test";

/**
 * Nominal pixel memory still referenced by the page, grouped by the code that allocated it.
 * Counts main-thread 2D and WebGL canvases, OffscreenCanvas, ImageBitmap, decoded <img> pixels
 * and WebGL texture storage at 4 bytes per texel. Worker allocations, CSS images and the
 * browser's own copies are not counted. Samples run after a forced garbage collection.
 */
type Entry = { kind: string; site: string; bytes: number };
type Ledger = { entries: Entry[]; heapBytes: number };
type MemoryWindow = Window & { memoryLedger?: () => Ledger };

export async function traceMemory(page: Page) {
    await page.addInitScript(() => {
        type Tracked = { ref: WeakRef<object>; kind: string; site: string };
        const tracked: Tracked[] = [];
        const textureBytes = new WeakMap<WebGLTexture, number>();
        const contextKind = new WeakMap<object, string>();
        // Skip this script's own frames and keep the first two game frames as the owner.
        function site() {
            const frames = (new Error().stack ?? "").split("\n").slice(3)
                .map((line) => line.trim().replace(/^at /, "").replace(/\s*\(?https?:\/\/[^/]+\//, " (").replace(/:\d+\)?$/, ")"))
                .filter((line) => line && !line.includes("addInitScript"));
            return frames.slice(0, 4).join(" ← ") || "unknown";
        }
        const track = (object: object, kind: string) => {
            tracked.push({ ref: new WeakRef(object), kind, site: site() });
            return object;
        };
        const createElement = Document.prototype.createElement;
        Document.prototype.createElement = function (this: Document, tag: string, options?: ElementCreationOptions) {
            const element = createElement.call(this, tag, options);
            const name = tag.toLowerCase();
            if (name === "canvas" || name === "img") track(element, name);
            return element;
        } as typeof createElement;
        const NativeImage = globalThis.Image;
        globalThis.Image = new Proxy(NativeImage, {
            construct(target, args, receiver) { return track(Reflect.construct(target, args, receiver), "img"); },
        });
        if (globalThis.OffscreenCanvas) {
            globalThis.OffscreenCanvas = new Proxy(globalThis.OffscreenCanvas, {
                construct(target, args, receiver) { return track(Reflect.construct(target, args, receiver), "offscreen"); },
            });
        }
        const nativeBitmap = globalThis.createImageBitmap;
        globalThis.createImageBitmap = (async (...args: Parameters<typeof createImageBitmap>) => {
            const bitmap = await nativeBitmap(...args);
            return track(bitmap, "bitmap") as ImageBitmap;
        }) as typeof createImageBitmap;
        for (const prototype of [HTMLCanvasElement.prototype, globalThis.OffscreenCanvas?.prototype].filter(Boolean)) {
            const getContext = prototype!.getContext as (this: object, kind: string, options?: unknown) => object | null;
            prototype!.getContext = function (this: object, kind: string, options?: unknown) {
                const context = getContext.call(this, kind, options);
                if (context && !contextKind.has(this)) contextKind.set(this, kind);
                return context;
            } as never;
        }
        const gl = WebGL2RenderingContext.prototype;
        const bound = (context: WebGL2RenderingContext, target: number) => context.getParameter(
            target === context.TEXTURE_2D_ARRAY || target === context.TEXTURE_3D
                ? (target === context.TEXTURE_3D ? context.TEXTURE_BINDING_3D : context.TEXTURE_BINDING_2D_ARRAY)
                : context.TEXTURE_BINDING_2D) as WebGLTexture | null;
        const remember = (context: WebGL2RenderingContext, target: number, bytes: number) => {
            const texture = bound(context, target);
            if (!texture) return;
            if (!textureBytes.has(texture)) track(texture, `texture:${(context.canvas as HTMLCanvasElement).id || "canvas"}`);
            textureBytes.set(texture, bytes);
        };
        const texImage2D = gl.texImage2D as (...args: unknown[]) => void;
        gl.texImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
            texImage2D.apply(this, args);
            if (args[1] !== 0) return;
            const source = args.length === 6 ? args[5] as { width: number; height: number } : undefined;
            const width = source ? source.width : args[3] as number;
            const height = source ? source.height : args[4] as number;
            remember(this, args[0] as number, width * height * 4);
        } as never;
        const texStorage2D = gl.texStorage2D;
        gl.texStorage2D = function (this: WebGL2RenderingContext, target, levels, format, width, height) {
            texStorage2D.call(this, target, levels, format, width, height);
            remember(this, target, width * height * 4);
        };
        const texStorage3D = gl.texStorage3D;
        gl.texStorage3D = function (this: WebGL2RenderingContext, target, levels, format, width, height, depth) {
            texStorage3D.call(this, target, levels, format, width, height, depth);
            remember(this, target, width * height * depth * 4);
        };
        const deleteTexture = gl.deleteTexture;
        gl.deleteTexture = function (this: WebGL2RenderingContext, texture) {
            if (texture) textureBytes.set(texture, 0);
            deleteTexture.call(this, texture);
        };
        (window as MemoryWindow).memoryLedger = () => {
            const entries: Entry[] = [];
            for (let index = tracked.length - 1; index >= 0; index--) {
                const { ref, kind, site } = tracked[index]!;
                const object = ref.deref();
                if (!object) {
                    tracked.splice(index, 1);
                    continue;
                }
                let bytes = 0;
                let label = kind;
                if (kind.startsWith("texture:")) bytes = textureBytes.get(object as WebGLTexture) ?? 0;
                else if (kind === "img") {
                    const image = object as HTMLImageElement;
                    bytes = image.complete ? image.naturalWidth * image.naturalHeight * 4 : 0;
                } else {
                    const { width, height } = object as { width: number; height: number };
                    bytes = width * height * 4;
                    const context = contextKind.get(object);
                    if (context) label = `${kind}:${context}`;
                }
                if (bytes) entries.push({ kind: label, site, bytes });
            }
            const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
            return { entries, heapBytes: memory?.usedJSHeapSize ?? 0 };
        };
    });
}

const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(1);

/** Collect garbage, then return the ledger. */
export async function sampleMemory(page: Page): Promise<Ledger> {
    const session = await page.context().newCDPSession(page);
    try { await session.send("HeapProfiler.collectGarbage"); }
    finally { await session.detach(); }
    return page.evaluate(() => (window as MemoryWindow).memoryLedger!());
}

/** One line per sample: pixel total by kind and the JS heap. */
export function printMemoryTotal(label: string, { entries, heapBytes }: Ledger) {
    const byKind = new Map<string, number>();
    for (const { kind, bytes } of entries) byKind.set(kind.split(":")[0]!, (byKind.get(kind.split(":")[0]!) ?? 0) + bytes);
    const total = entries.reduce((sum, { bytes }) => sum + bytes, 0);
    const kinds = [...byKind].sort((a, b) => b[1] - a[1]).map(([kind, bytes]) => `${kind} ${mib(bytes)}`).join(" · ");
    console.log(`Memory ${label}: ${mib(total)} MiB pixels (${kinds}) · JS heap ${mib(heapBytes)} MiB`);
    return total;
}

/** The largest owners, grouped by kind and allocation site. */
export function printMemoryLedger({ entries }: Ledger, limit = 25) {
    const groups = new Map<string, { bytes: number; count: number }>();
    for (const { kind, site, bytes } of entries) {
        const key = `${kind} · ${site}`;
        const group = groups.get(key) ?? { bytes: 0, count: 0 };
        group.bytes += bytes;
        group.count++;
        groups.set(key, group);
    }
    for (const [key, { bytes, count }] of [...groups].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, limit)) {
        console.log(`  ${mib(bytes).padStart(6)} MiB  ${String(count).padStart(4)}×  ${key}`);
    }
}
