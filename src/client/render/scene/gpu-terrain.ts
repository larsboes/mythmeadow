import type { ValleyTime } from "../../../domain/valley-events";
import { valleyBackdrop } from "./backdrop";
import { createProgram } from "../gpu-program";
import { createSpriteAtlas, type SpriteAtlas } from "./gpu-atlas";
import { HEIGHT, WIDTH } from "./projection";
import type { TerrainChunk } from "./terrain-chunk";

const districtLimit = 13;

export type TerrainMode = "canvas" | "gpu" | "unavailable";

const vertex = `#version 300 es
uniform vec4 u_rect;
out vec2 v_uv;

void main() {
    v_uv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 screen = u_rect.xy + v_uv * u_rect.zw;
    gl_Position = vec4(screen * vec2(2.0 / ${WIDTH}.0, -2.0 / ${HEIGHT}.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision mediump float;
uniform sampler2D u_pixels;
in vec2 v_uv;
out vec4 out_color;

void main() {
    out_color = texture(u_pixels, v_uv);
}`;

/** Composite resident district rasters using textures sized to each district and detail tier. */
export function createGpuTerrain(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
    if (!context || context.isContextLost()) throw new Error("WebGL 2 is unavailable.");
    const gl = context;
    const program = createProgram(gl, vertex, fragment);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(223 / 255, 233 / 255, 226 / 255, 1);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_pixels"), 0);
    const rect = gl.getUniformLocation(program, "u_rect");
    if (gl.getError() !== gl.NO_ERROR) {
        gl.deleteProgram(program);
        throw new Error("Could not initialize the GPU terrain pass.");
    }

    const resident = new Map<number, { texture: WebGLTexture; canvas: HTMLCanvasElement; scale: number }>();
    const backdrops = new Map<ValleyTime, WebGLTexture>();
    let detailSlot: { texture: WebGLTexture; canvas: HTMLCanvasElement } | undefined;
    let foreground: SpriteAtlas | undefined;

    function uploadTexture(source: HTMLCanvasElement) {
        const texture = gl.createTexture();
        if (!texture) throw new Error("Could not allocate a terrain texture.");
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        if (gl.getError() !== gl.NO_ERROR) {
            gl.deleteTexture(texture);
            throw new Error("Could not upload a terrain texture.");
        }
        return texture;
    }

    function ensureBackdrop(time: ValleyTime, source: HTMLCanvasElement) {
        const existing = backdrops.get(time);
        if (existing) return existing;
        const texture = uploadTexture(source);
        backdrops.set(time, texture);
        return texture;
    }

    function ensureUploaded(chunk: TerrainChunk) {
        const existing = resident.get(chunk.district);
        if (existing) {
            resident.delete(chunk.district);
            // District terrain is immutable once baked at full scale; never downgrade or re-upload it.
            if (existing.canvas === chunk.canvas || existing.scale >= chunk.scale) {
                resident.set(chunk.district, existing);
                return { texture: existing.texture, uploaded: false };
            }
            // Upgrade from reduced to full detail and release the smaller texture.
            gl.deleteTexture(existing.texture);
        } else if (resident.size === districtLimit) {
            const oldest = resident.keys().next().value!;
            gl.deleteTexture(resident.get(oldest)!.texture);
            resident.delete(oldest);
        }
        const texture = uploadTexture(chunk.canvas);
        resident.set(chunk.district, { texture, canvas: chunk.canvas, scale: chunk.scale });
        return { texture, uploaded: true };
    }

    function drawTexture(texture: WebGLTexture, x: number, y: number, width: number, height: number) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform4f(rect, x, y, width, height);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    return {
        preupload(chunk: TerrainChunk) {
            if (gl.isContextLost()) return false;
            return ensureUploaded(chunk).uploaded;
        },
        draw(chunks: readonly TerrainChunk[], x: number, y: number, zoom: number, width: number, height: number,
            time: ValleyTime = "day", detail?: TerrainChunk) {
            if (gl.isContextLost()) throw new Error("GPU terrain context was lost.");
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            gl.viewport(0, 0, width, height);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(program);
            gl.activeTexture(gl.TEXTURE0);

            const { canvas: bg, padX, padY } = valleyBackdrop(time);
            const ox = Math.max(-padX, Math.min(padX, (WIDTH / 2 - x) * .08));
            const oy = Math.max(-padY, Math.min(padY, (HEIGHT / 2 - y) * .06));
            drawTexture(ensureBackdrop(time, bg), -padX + ox, -padY + oy, bg.width, bg.height);
            const count = Math.min(chunks.length, districtLimit);
            let uploaded = false;
            for (let index = 0; index < count; index++) {
                const chunk = chunks[index]!;
                const entry = ensureUploaded(chunk);
                uploaded ||= entry.uploaded;
                const scale = zoom / chunk.scale;
                drawTexture(entry.texture, WIDTH / 2 + (chunk.x - x) * zoom, HEIGHT / 2 + (chunk.y - y) * zoom,
                    chunk.canvas.width * scale, chunk.canvas.height * scale);
                if (detail && detail.district === chunk.district) {
                    if (detailSlot?.canvas !== detail.canvas) {
                        if (detailSlot) gl.deleteTexture(detailSlot.texture);
                        detailSlot = { texture: uploadTexture(detail.canvas), canvas: detail.canvas };
                        uploaded = true;
                    }
                    const dScale = zoom / detail.scale;
                    drawTexture(detailSlot.texture, WIDTH / 2 + (detail.x - x) * zoom, HEIGHT / 2 + (detail.y - y) * zoom,
                        detail.canvas.width * dScale, detail.canvas.height * dScale);
                }
            }
            if (!detail && detailSlot) {
                gl.deleteTexture(detailSlot.texture);
                detailSlot = undefined;
            }
            return { count, uploaded };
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
            if (detailSlot) gl.deleteTexture(detailSlot.texture);
            for (const { texture } of resident.values()) gl.deleteTexture(texture);
            for (const texture of backdrops.values()) gl.deleteTexture(texture);
            gl.deleteProgram(program);
        },
    };
}
