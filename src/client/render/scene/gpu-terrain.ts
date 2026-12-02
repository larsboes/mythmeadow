import type { ValleyTime } from "../../../domain/valley-events";
import { valleyBackdrop } from "./backdrop";
import { createProgram } from "../gpu-program";
import { createSpriteAtlas, type SpriteAtlas } from "./gpu-atlas";
import { districts } from "../../../domain/valley-map";
import { districtCanvasSize, HEIGHT, WIDTH } from "./projection";
import type { TerrainChunk } from "./terrain-chunk";

const maxDistrictSize = Math.max(...districts.map((d) => d.size));
const { width: textureWidth, height: textureHeight } = districtCanvasSize(maxDistrictSize);
/** Fixed-size LRU VRAM slot pool: only active + adjacent chunks live on the GPU at once. */
const poolSlots = 8;

export type TerrainMode = "canvas" | "gpu" | "unavailable";

const vertex = `#version 300 es
uniform vec4 u_instances[${poolSlots}];
uniform vec2 u_sizes[${poolSlots}];
uniform vec3 u_camera;
out vec2 v_uv;
flat out vec2 v_maxUV;
flat out float v_layer;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec4 instance = u_instances[gl_InstanceID];
    vec2 size = u_sizes[gl_InstanceID];
    vec2 textureSize = vec2(${textureWidth}.0, ${textureHeight}.0);
    v_uv = corner * size / textureSize;
    v_maxUV = (size - 0.5) / textureSize;
    vec2 world = instance.xy + corner * size * instance.w;
    vec2 view = (world - u_camera.xy) * u_camera.z;
    gl_Position = vec4(view * vec2(2.0 / ${WIDTH}.0, -2.0 / ${HEIGHT}.0), 0.0, 1.0);
    v_layer = instance.z;
}`;

const fragment = `#version 300 es
precision mediump float;
uniform mediump sampler2DArray u_terrain;
in vec2 v_uv;
flat in vec2 v_maxUV;
flat in float v_layer;
out vec4 out_color;

void main() {
    // A smaller upload can leave old texels outside its raster in the same array slot.
    out_color = texture(u_terrain, vec3(min(v_uv, v_maxUV), v_layer));
}`;

const backdropVertex = `#version 300 es
uniform vec4 u_rect;
out vec2 v_uv;

void main() {
    v_uv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 screen = u_rect.xy + v_uv * u_rect.zw;
    gl_Position = vec4(screen * vec2(2.0 / ${WIDTH}.0, -2.0 / ${HEIGHT}.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const backdropFragment = `#version 300 es
precision mediump float;
uniform sampler2D u_backdrop;
in vec2 v_uv;
out vec4 out_color;

void main() {
    out_color = texture(u_backdrop, v_uv);
}`;

/** Upload static district canvases once and composite visible districts in one draw. */
export function createGpuTerrain(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl || gl.isContextLost()) throw new Error("WebGL 2 is unavailable.");

    const program = createProgram(gl, vertex, fragment);
    let backdropProgram: WebGLProgram;
    try {
        backdropProgram = createProgram(gl, backdropVertex, backdropFragment);
    } catch (error) {
        gl.deleteProgram(program);
        throw error;
    }
    const texture = gl.createTexture();
    if (!texture) {
        gl.deleteProgram(program);
        gl.deleteProgram(backdropProgram);
        throw new Error("Could not allocate the terrain textures.");
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, textureWidth, textureHeight, poolSlots);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(223 / 255, 233 / 255, 226 / 255, 1);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_terrain"), 0);
    const camera = gl.getUniformLocation(program, "u_camera");
    const visibleLayers = gl.getUniformLocation(program, "u_instances[0]");
    const visibleSizes = gl.getUniformLocation(program, "u_sizes[0]");
    gl.useProgram(backdropProgram);
    gl.uniform1i(gl.getUniformLocation(backdropProgram, "u_backdrop"), 0);
    const backdropRect = gl.getUniformLocation(backdropProgram, "u_rect");
    if (gl.getError() !== gl.NO_ERROR) {
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
        gl.deleteProgram(backdropProgram);
        throw new Error("Could not initialize the GPU terrain pass.");
    }
    /** LRU map of district -> { slot, canvas } so VRAM never grows past poolSlots. */
    const slots = new Map<number, { slot: number; canvas: HTMLCanvasElement }>();
    let nextFreeSlot = 0;
    const backdrops = new Map<ValleyTime, WebGLTexture>();
    let foreground: SpriteAtlas | undefined;
    const instances = new Float32Array(poolSlots * 4);
    const sizes = new Float32Array(poolSlots * 2);

    function ensureBackdrop(time: ValleyTime) {
        let tex = backdrops.get(time);
        if (tex) return tex;
        const { canvas: source } = valleyBackdrop(time);
        tex = gl!.createTexture() ?? undefined;
        if (!tex) throw new Error("Could not allocate backdrop texture.");
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.bindTexture(gl!.TEXTURE_2D, tex);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
        gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, source);
        backdrops.set(time, tex);
        return tex;
    }

    function ensureUploaded(chunk: TerrainChunk): { slot: number; uploaded: boolean } {
        const existing = slots.get(chunk.district);
        if (existing && existing.canvas === chunk.canvas) {
            slots.delete(chunk.district);
            slots.set(chunk.district, existing);
            return { slot: existing.slot, uploaded: false };
        }
        let slot: number;
        if (existing) {
            slot = existing.slot;
            slots.delete(chunk.district);
        } else if (nextFreeSlot < poolSlots) {
            slot = nextFreeSlot++;
        } else {
            const oldestKey = slots.keys().next().value!;
            slot = slots.get(oldestKey)!.slot;
            slots.delete(oldestKey);
        }
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.bindTexture(gl!.TEXTURE_2D_ARRAY, texture);
        gl!.texSubImage3D(gl!.TEXTURE_2D_ARRAY, 0, 0, 0, slot,
            chunk.canvas.width, chunk.canvas.height, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, chunk.canvas);
        if (gl!.getError() !== gl!.NO_ERROR) throw new Error("Could not upload a district texture.");
        slots.set(chunk.district, { slot, canvas: chunk.canvas });
        return { slot, uploaded: true };
    }

    return {
        preupload(chunk: TerrainChunk) {
            if (gl.isContextLost()) return false;
            return ensureUploaded(chunk).uploaded;
        },
        draw(chunks: readonly TerrainChunk[], x: number, y: number, zoom: number, width: number, height: number, time: ValleyTime = "day") {
            if (gl.isContextLost()) throw new Error("GPU terrain context was lost.");
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            gl.viewport(0, 0, width, height);
            gl.clear(gl.COLOR_BUFFER_BIT);

            // Draw the parallax cloud-sea backdrop first so GPU mode matches Canvas mode.
            const { canvas: bgCanvas, padX, padY } = valleyBackdrop(time);
            const ox = Math.max(-padX, Math.min(padX, (WIDTH / 2 - x) * .08));
            const oy = Math.max(-padY, Math.min(padY, (HEIGHT / 2 - y) * .06));
            gl.useProgram(backdropProgram);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, ensureBackdrop(time));
            gl.uniform4f(backdropRect, -padX + ox, -padY + oy, bgCanvas.width, bgCanvas.height);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

            gl.useProgram(program);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
            const count = Math.min(chunks.length, poolSlots);
            for (let index = 0; index < count; index++) {
                const chunk = chunks[index]!;
                const { slot } = ensureUploaded(chunk);
                instances[index * 4] = chunk.x;
                instances[index * 4 + 1] = chunk.y;
                instances[index * 4 + 2] = slot;
                instances[index * 4 + 3] = 1 / chunk.scale;
                sizes[index * 2] = chunk.canvas.width;
                sizes[index * 2 + 1] = chunk.canvas.height;
            }
            gl.uniform3f(camera, x, y, zoom);
            gl.uniform4fv(visibleLayers, instances);
            gl.uniform2fv(visibleSizes, sizes);
            if (count) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
            return count;
        },
        drawForeground(x: number, y: number, zoom: number, collect: (atlas: SpriteAtlas) => void) {
            foreground ??= createSpriteAtlas(gl);
            foreground.begin(x, y, zoom);
            collect(foreground);
            foreground.draw();
        },
        clearForeground() {
            foreground?.dispose();
            foreground = undefined;
        },
        dispose() {
            foreground?.dispose();
            for (const tex of backdrops.values()) gl.deleteTexture(tex);
            gl.deleteTexture(texture);
            gl.deleteProgram(program);
            gl.deleteProgram(backdropProgram);
        },
    };
}
