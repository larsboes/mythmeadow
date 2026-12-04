import { createProgram } from "../gpu-program";
import type { SpriteRows } from "../sprite-pixels";
import { HEIGHT, WIDTH } from "./projection";

export type AtlasSource = HTMLCanvasElement | ImageBitmap;
export type AtlasQuad = readonly [
    x: number, y: number, rightX: number, rightY: number, downX: number, downY: number,
];

export const atlasCell = 192;
const retainedLayers = 112;
const transientLayers = 72;
const maxInstances = 256;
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
    v_uv = mix(vec2(0.5 / ${atlasCell}.0, a_uvEdges.y), a_uvEdges.xz, unit);
    v_layerAlpha = a_layerAlpha;
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DArray u_atlas;
in vec2 v_uv;
flat in vec2 v_layerAlpha;
out vec4 out_color;
void main() {
    out_color = texture(u_atlas, vec3(v_uv, v_layerAlpha.x)) * v_layerAlpha.y;
}`;

export function createSpriteAtlas(gl: WebGL2RenderingContext) {
    const program = createProgram(gl, vertex, fragment);
    const texture = gl.createTexture();
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    function dispose() {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(buffer);
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
    }
    if (!texture || !buffer || !vao) {
        dispose();
        throw new Error("Could not allocate the foreground atlas.");
    }

    // The terrain uses its own texture on unit 0. Uploads here may happen between terrain frames.
    const unit = gl.TEXTURE1;
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RGBA8, atlasCell, atlasCell, retainedLayers + transientLayers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 3);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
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
    const camera = gl.getUniformLocation(program, "u_camera");
    if (gl.getError() !== gl.NO_ERROR) {
        dispose();
        throw new Error("Could not initialize the foreground atlas.");
    }

    const slots: { source: AtlasSource; lastUsed: number }[] = [];
    const indexes = new WeakMap<AtlasSource, number>();
    const instances = new Float32Array(maxInstances * instanceSize);
    const bitmapUpload = document.createElement("canvas");
    const bitmapContext = bitmapUpload.getContext("2d")!;
    let frame = 0;
    let index = 0;
    let transient = 0;
    let dirtyMips = false;
    let cameraX = 0, cameraY = 0, zoom = 1;

    function upload(source: AtlasSource, layer: number) {
        if (source.width > atlasCell || source.height > atlasCell) throw new Error("Foreground sprite exceeds atlas cell.");
        let pixels = source;
        // Canvas uploads consistently apply the WebGL premultiplication setting.
        if (source instanceof ImageBitmap) {
            bitmapUpload.width = source.width;
            bitmapUpload.height = source.height;
            bitmapContext.drawImage(source, 0, 0);
            pixels = bitmapUpload;
        }
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, source.width, source.height, 1,
            gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        dirtyMips = true;
    }

    function retained(source: AtlasSource) {
        const existing = indexes.get(source);
        if (existing !== undefined) {
            slots[existing]!.lastUsed = frame;
            return existing;
        }
        let slot = slots.length;
        if (slot === retainedLayers) {
            slot = slots.reduce((oldest, entry, i) => entry.lastUsed < slots[oldest]!.lastUsed ? i : oldest, 0);
            const previous = slots[slot]!;
            if (previous.lastUsed === frame) return temporary(source);
            indexes.delete(previous.source);
        }
        upload(source, slot);
        indexes.set(source, slot);
        slots[slot] = { source, lastUsed: frame };
        return slot;
    }

    function temporary(source: AtlasSource) {
        if (transient === transientLayers) throw new Error("Foreground atlas transient capacity exceeded.");
        const slot = retainedLayers + transient++;
        upload(source, slot);
        return slot;
    }

    return {
        begin(x: number, y: number, scale: number) {
            cameraX = x;
            cameraY = y;
            zoom = scale;
            frame++;
            index = 0;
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
            const [from, to] = rows ?? [0, source.height];
            // Use one UV scale for both bands so their shared edge samples the same texel.
            const rowScale = (source.height - 1) / source.height;
            instances.set(quad, index * instanceSize);
            instances.set([(source.width - .5) / atlasCell, (.5 + rowScale * from) / atlasCell,
                (.5 + rowScale * to) / atlasCell, layer, alpha], index * instanceSize + quad.length);
            index++;
        },
        draw() {
            if (!index) return;
            if (dirtyMips) {
                gl.activeTexture(unit);
                gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
                gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
                dirtyMips = false;
            }
            if (gl.getError() !== gl.NO_ERROR) throw new Error("Could not upload foreground sprites.");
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
