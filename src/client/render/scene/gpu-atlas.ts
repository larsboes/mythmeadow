import { sceneMeasure, traceScene } from "../../scene-performance";
import { createProgram } from "../gpu-program";
import type { SpriteRows } from "../sprite-pixels";
import { HEIGHT, WIDTH } from "./projection";

export type AtlasSource = HTMLCanvasElement | ImageBitmap;
export type AtlasQuad = readonly [
    x: number, y: number, rightX: number, rightY: number, downX: number, downY: number,
];

export const atlasCell = 192;
const hiResCell = atlasCell * 2;
/**
 * A least-recently-used cache, not a frame's working set. On 2026-12-15 an eight-district tour
 * (`bun run shot --perf` with revisits) used at most 96 layers in one frame and a held walk 63.
 * 256 layers cost 18 MiB more than 128 without changing walk frame times. A frame that needs more
 * than this falls back to the transient layers.
 */
const retainedLayers = 128;
const transientLayers = 72;
const hiResBase = retainedLayers + transientLayers;
const hiResLayers = 12;
const maxInstances = 384;
const attributes = [2, 2, 2, 3, 2] as const;
const instanceSize = attributes.reduce<number>((sum, size) => sum + size, 0);

const vertex = `#version 300 es
layout(location=0) in vec2 a_origin;
layout(location=1) in vec2 a_right;
layout(location=2) in vec2 a_down;
layout(location=3) in vec3 a_uvEdges;
layout(location=4) in vec2 a_layerAlpha;
uniform vec3 u_camera;
out vec2 v_uv;
flat out vec2 v_layerAlpha;
void main() {
    vec2 unit = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 world = a_origin + unit.x * a_right + unit.y * a_down;
    vec2 view = (world - u_camera.xy) * u_camera.z;
    gl_Position = vec4(view * vec2(2.0 / ${WIDTH}.0, -2.0 / ${HEIGHT}.0), 0.0, 1.0);
    float cell = a_layerAlpha.x >= ${hiResBase}.0 ? ${hiResCell}.0 : ${atlasCell}.0;
    v_uv = mix(vec2(0.5 / cell, a_uvEdges.y), a_uvEdges.xz, unit);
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

    const slots: { source: AtlasSource; lastUsed: number }[] = [];
    const indexes = new WeakMap<AtlasSource, number>();
    const hiSlots: { source: AtlasSource; lastUsed: number }[] = [];
    const hiIndexes = new WeakMap<AtlasSource, number>();
    const instances = new Float32Array(maxInstances * instanceSize);
    const bitmapUpload = document.createElement("canvas");
    const bitmapContext = bitmapUpload.getContext("2d")!;
    let frame = 0;
    let index = 0;
    let transient = 0;
    // `?perf=1` counters: retained layers used this frame, and uploads and evictions since the last draw.
    let usedLayers = 0, uploads = 0, evictions = 0;
    let cameraX = 0, cameraY = 0, zoom = 1;

    function uploadTo(source: AtlasSource, targetUnit: number, targetTexture: WebGLTexture, layer: number, maxCell: number) {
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
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, source.width, source.height, 1,
            gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }

    function retainedHiRes(source: AtlasSource) {
        if (!largeAllocated) allocateLarge();
        const existing = hiIndexes.get(source);
        if (existing !== undefined) {
            hiSlots[existing]!.lastUsed = frame;
            return hiResBase + existing;
        }
        let slot = hiSlots.length;
        if (slot === hiResLayers) {
            slot = hiSlots.reduce((oldest, entry, i) => entry.lastUsed < hiSlots[oldest]!.lastUsed ? i : oldest, 0);
            if (hiSlots[slot]!.lastUsed === frame) throw new Error("Too many large sprites in one frame.");
            hiIndexes.delete(hiSlots[slot]!.source);
        }
        uploadTo(source, hiResUnit, hiResTexture, slot, hiResCell);
        hiIndexes.set(source, slot);
        hiSlots[slot] = { source, lastUsed: frame };
        return hiResBase + slot;
    }

    function retained(source: AtlasSource) {
        if (source.width > atlasCell || source.height > atlasCell) return retainedHiRes(source);
        const existing = indexes.get(source);
        if (existing !== undefined) {
            if (slots[existing]!.lastUsed !== frame) usedLayers++;
            slots[existing]!.lastUsed = frame;
            return existing;
        }
        let slot = slots.length;
        if (slot === capacity) {
            slot = slots.reduce((oldest, entry, i) => entry.lastUsed < slots[oldest]!.lastUsed ? i : oldest, 0);
            const previous = slots[slot]!;
            if (previous.lastUsed === frame) return temporary(source);
            indexes.delete(previous.source);
            evictions++;
        }
        usedLayers++;
        uploads++;
        uploadTo(source, unit, texture, slot, atlasCell);
        indexes.set(source, slot);
        slots[slot] = { source, lastUsed: frame };
        return slot;
    }

    function temporary(source: AtlasSource) {
        if (transient === transientLayers) throw new Error("Foreground atlas transient capacity exceeded.");
        const slot = capacity + transient++;
        uploadTo(source, unit, texture, slot, atlasCell);
        return slot;
    }

    return {
        begin(x: number, y: number, scale: number) {
            cameraX = x;
            cameraY = y;
            zoom = scale;
            frame++;
            index = 0;
            usedLayers = 0;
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
            if (index === maxInstances) throw new Error("Foreground atlas instance capacity exceeded.");
            const layer = cache ? retained(source) : temporary(source);
            const cell = layer >= hiResBase ? hiResCell : atlasCell;
            const [from, to] = rows ?? [0, source.height];
            // Use one UV scale for both bands so their shared edge samples the same texel.
            const rowScale = (source.height - 1) / source.height;
            instances.set(quad, index * instanceSize);
            instances.set([(source.width - .5) / cell, (.5 + rowScale * from) / cell,
                (.5 + rowScale * to) / cell, layer, alpha], index * instanceSize + quad.length);
            index++;
        },
        draw() {
            if (traceScene) {
                sceneMeasure("atlas-frame", performance.now(), {
                    usedLayers, retainedLayers: slots.length, capacity, transient, uploads, evictions,
                });
                uploads = evictions = 0;
            }
            if (!index) return;
            gl.useProgram(program);
            gl.uniform3f(camera, cameraX, cameraY, zoom);
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, index * instanceSize);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, index);
            gl.bindVertexArray(null);
        },
        dispose,
    };
}

export type SpriteAtlas = ReturnType<typeof createSpriteAtlas>;
