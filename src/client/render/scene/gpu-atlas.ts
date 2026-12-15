import { sceneMeasure, traceScene } from "../../scene-performance";
import { createProgram } from "../gpu-program";
import type { SpriteRows } from "../sprite-pixels";
import { createAtlasSlots } from "./atlas-slots";
import { HEIGHT, WIDTH } from "./projection";

export type AtlasSource = HTMLCanvasElement | ImageBitmap;
export type AtlasQuad = readonly [
    x: number, y: number, rightX: number, rightY: number, downX: number, downY: number,
];

export const atlasCell = 192;
const hiResCell = atlasCell * 2;
/**
 * A least-recently-used cache of packed cells, not a frame's working set. On 2026-12-15 an
 * eight-district tour (`bun run shot --perf` with revisits) used at most 96 sprites in one frame;
 * 64 layers held 151 of them. Against 128 unpacked layers this saves 9 MiB for about 19% more
 * uploads, without changing walk frame times. A frame that needs more uses the transient layers.
 */
const retainedLayers = 64;
/** Per-frame uploads of uncached sprites. When they run out, the queued batch draws first. */
const transientLayers = 16;
const hiResBase = retainedLayers + transientLayers;
const hiResLayers = 12;
/** Retained layers hold cells of one of these sizes; small sprites share a layer. */
const cellSizes = [atlasCell / 4, atlasCell / 2, atlasCell] as const;
const maxInstances = 384;
const attributes = [2, 2, 2, 4, 2] as const;
const instanceSize = attributes.reduce<number>((sum, size) => sum + size, 0);

const vertex = `#version 300 es
layout(location=0) in vec2 a_origin;
layout(location=1) in vec2 a_right;
layout(location=2) in vec2 a_down;
layout(location=3) in vec4 a_uv;
layout(location=4) in vec2 a_layerAlpha;
uniform vec3 u_camera;
out vec2 v_uv;
flat out vec2 v_layerAlpha;
void main() {
    vec2 unit = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 world = a_origin + unit.x * a_right + unit.y * a_down;
    vec2 view = (world - u_camera.xy) * u_camera.z;
    gl_Position = vec4(view * vec2(2.0 / ${WIDTH}.0, -2.0 / ${HEIGHT}.0), 0.0, 1.0);
    v_uv = mix(a_uv.xy, a_uv.zw, unit);
    v_layerAlpha = a_layerAlpha;
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DArray u_atlas;
uniform highp sampler2DArray u_hiRes;
in vec2 v_uv;
flat in vec2 v_layerAlpha;
out vec4 out_color;
void main() {
    vec4 color = v_layerAlpha.x >= ${hiResBase}.0
        ? texture(u_hiRes, vec3(v_uv, v_layerAlpha.x - ${hiResBase}.0))
        : texture(u_atlas, vec3(v_uv, v_layerAlpha.x));
    out_color = color * v_layerAlpha.y;
}`;

export function createSpriteAtlas(gl: WebGL2RenderingContext) {
    const program = createProgram(gl, vertex, fragment);
    const texture = gl.createTexture();
    const hiResTexture = gl.createTexture();
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    function dispose() {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(buffer);
        gl.deleteTexture(texture);
        gl.deleteTexture(hiResTexture);
        gl.deleteProgram(program);
    }
    if (!texture || !hiResTexture || !buffer || !vao) {
        dispose();
        throw new Error("Could not allocate the foreground atlas.");
    }

    // The terrain uses its own texture on unit 0. Use a single mip level so uploading new
    // sprites or walk frames never regenerates mipmaps for all layers during walking.
    // WebGL 2 only guarantees 256 layers. Keep the transient reserve on smaller devices.
    const capacity = Math.min(retainedLayers, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) - transientLayers);
    const unit = gl.TEXTURE1;
    const hiResUnit = gl.TEXTURE2;
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, atlasCell, atlasCell, capacity + transientLayers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Until a large sprite appears both array samplers use the normal atlas.
    // Allocate the second array once, without touching the common walking path.
    let largeAllocated = false;
    function allocateLarge() {
        gl.activeTexture(hiResUnit);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, hiResTexture);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, hiResCell, hiResCell, hiResLayers);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.useProgram(program);
        gl.uniform1i(largeSampler, 2);
        if (gl.getError() !== gl.NO_ERROR) throw new Error("Could not initialize the large sprite atlas.");
        largeAllocated = true;
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, maxInstances * instanceSize * 4, gl.DYNAMIC_DRAW);
    let offset = 0;
    for (const [location, size] of attributes.entries()) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, instanceSize * 4, offset * 4);
        gl.vertexAttribDivisor(location, 1);
        offset += size;
    }
    gl.bindVertexArray(null);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_atlas"), 1);
    const largeSampler = gl.getUniformLocation(program, "u_hiRes");
    gl.uniform1i(largeSampler, 1);
    const camera = gl.getUniformLocation(program, "u_camera");
    if (gl.getError() !== gl.NO_ERROR) {
        dispose();
        throw new Error("Could not initialize the foreground atlas.");
    }

    const slots = createAtlasSlots(atlasCell, capacity, cellSizes);
    const hiSlots: { source: AtlasSource; lastUsed: number }[] = [];
    const hiIndexes = new WeakMap<AtlasSource, number>();
    const instances = new Float32Array(maxInstances * instanceSize);
    const bitmapUpload = document.createElement("canvas");
    const bitmapContext = bitmapUpload.getContext("2d")!;
    let frame = 0;
    let index = 0;
    let transient = 0;
    // `?perf=1` counters: retained sprites used this frame, and uploads and evictions since the last draw.
    const usedThisFrame = new Set<AtlasSource>();
    let uploads = 0, evictions = 0, batches = 0, peakTransient = 0;
    let cameraX = 0, cameraY = 0, zoom = 1;

    function uploadTo(source: AtlasSource, targetUnit: number, targetTexture: WebGLTexture, layer: number, maxCell: number, x = 0, y = 0) {
        if (source.width > maxCell || source.height > maxCell) throw new Error("Foreground sprite exceeds atlas cell.");
        let pixels = source;
        // Canvas uploads consistently apply the WebGL premultiplication setting.
        if (source instanceof ImageBitmap) {
            if (bitmapUpload.width !== source.width || bitmapUpload.height !== source.height) {
                bitmapUpload.width = source.width;
                bitmapUpload.height = source.height;
            } else {
                bitmapContext.clearRect(0, 0, source.width, source.height);
            }
            bitmapContext.drawImage(source, 0, 0);
            pixels = bitmapUpload;
        }
        gl.activeTexture(targetUnit);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, targetTexture);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, y, layer, source.width, source.height, 1,
            gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }

    function retainedHiRes(source: AtlasSource) {
        if (!largeAllocated) allocateLarge();
        const existing = hiIndexes.get(source);
        if (existing !== undefined) {
            hiSlots[existing]!.lastUsed = frame;
            return { layer: hiResBase + existing, x: 0, y: 0 };
        }
        let slot = hiSlots.length;
        if (slot === hiResLayers) {
            slot = hiSlots.reduce((oldest, entry, i) => entry.lastUsed < hiSlots[oldest]!.lastUsed ? i : oldest, 0);
            // Draw what is queued first, so replacing a large sprite used in this frame is safe.
            if (hiSlots[slot]!.lastUsed === frame) flush();
            hiIndexes.delete(hiSlots[slot]!.source);
        }
        uploadTo(source, hiResUnit, hiResTexture, slot, hiResCell);
        hiIndexes.set(source, slot);
        hiSlots[slot] = { source, lastUsed: frame };
        return { layer: hiResBase + slot, x: 0, y: 0 };
    }

    function retained(source: AtlasSource) {
        if (source.width > atlasCell || source.height > atlasCell) return retainedHiRes(source);
        if (traceScene) usedThisFrame.add(source);
        const slot = slots.claim(source, source.width, source.height);
        if (!slot) return temporary(source);
        if (slot.evicted) evictions++;
        if (slot.upload) {
            uploads++;
            uploadTo(source, unit, texture, slot.layer, atlasCell, slot.x, slot.y);
        }
        return slot;
    }

    /** Draw the instances queued so far. Later instances draw over them, as in one batch. */
    function flush() {
        if (!index) return;
        gl.useProgram(program);
        gl.uniform3f(camera, cameraX, cameraY, zoom);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, index * instanceSize);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, index);
        gl.bindVertexArray(null);
        index = 0;
        batches++;
    }

    function temporary(source: AtlasSource) {
        // GL runs the queued draw before this upload replaces the transient pixels it reads.
        if (transient === transientLayers) {
            flush();
            transient = 0;
        }
        peakTransient = Math.max(peakTransient, transient + 1);
        const layer = capacity + transient++;
        uploadTo(source, unit, texture, layer, atlasCell);
        return { layer, x: 0, y: 0 };
    }

    return {
        begin(x: number, y: number, scale: number) {
            cameraX = x;
            cameraY = y;
            zoom = scale;
            frame++;
            index = 0;
            batches = peakTransient = 0;
            usedThisFrame.clear();
            slots.nextFrame();
            transient = 0;
            gl.activeTexture(unit);
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        },
        add(source: AtlasSource, quad: AtlasQuad, alpha = 1, cache = true, rows?: SpriteRows) {
            // Axis-aligned bounds of the affine quad, including rotated poses.
            const [x, y, rx, ry, dx, dy] = quad;
            const centerX = x + (rx + dx) / 2;
            const centerY = y + (ry + dy) / 2;
            const width = Math.abs(rx) + Math.abs(dx);
            const height = Math.abs(ry) + Math.abs(dy);
            if (Math.abs(centerX - cameraX) > (width + WIDTH / zoom) / 2 ||
                Math.abs(centerY - cameraY) > (height + HEIGHT / zoom) / 2) return;
            if (index === maxInstances) flush();
            const { layer, x: left, y: top } = cache ? retained(source) : temporary(source);
            const size = layer >= hiResBase ? hiResCell : atlasCell;
            const [from, to] = rows ?? [0, source.height];
            // Sample texel centers only, so linear filtering never reads a neighbouring cell.
            // Use one UV scale for both bands so their shared edge samples the same texel.
            const rowScale = (source.height - 1) / source.height;
            instances.set(quad, index * instanceSize);
            instances.set([(left + .5) / size, (top + .5 + rowScale * from) / size,
                (left + source.width - .5) / size, (top + .5 + rowScale * to) / size, layer, alpha], index * instanceSize + quad.length);
            index++;
        },
        draw() {
            flush();
            if (traceScene) {
                sceneMeasure("atlas-frame", performance.now(), {
                    usedSprites: usedThisFrame.size, ...slots.usage(), capacity, transient: peakTransient, batches, uploads, evictions,
                });
                uploads = evictions = 0;
            }
        },
        dispose,
    };
}

export type SpriteAtlas = ReturnType<typeof createSpriteAtlas>;
