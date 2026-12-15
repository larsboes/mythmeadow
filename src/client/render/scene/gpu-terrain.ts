import type { ValleyTime } from "../../../domain/valley-events";
import { sceneMeasure, traceScene } from "../../scene-performance";
import { backdropSize, releaseValleyBackdrop, valleyBackdrop } from "./backdrop";
import { createProgram } from "../gpu-program";
import { createSpriteAtlas, type SpriteAtlas } from "./gpu-atlas";
import { copyTerrainBands, pieceBytes, terrainTextureParameters, type TerrainPiece } from "./gpu-terrain-bands";
import { HEIGHT, WIDTH } from "./projection";
import type { TerrainChunk } from "./terrain-chunk";
import { scaleTerrainSpans, terrainBands } from "./terrain-coverage";

/**
 * Nominal RGBA bytes of district textures kept after they leave the frame. Districts drawn in the
 * current frame stay resident even above it. Without a budget every visited district keeps a full
 * texture (85.3 MiB for all 13, `bun run terrain`). An evicted district bakes again on return, as on
 * Canvas. `?gpuTerrainMiB=<n>` overrides the budget to compare it on a phone (#42).
 */
const textureBudget = (Number(new URLSearchParams(globalThis.location?.search).get("gpuTerrainMiB")) || 48) * 1024 ** 2;

/** Rows per band when a district texture is cropped to its ink. Fewer rows crop tighter but draw more quads. */
const bandRows = 128;
/** Extra texels around ink scaled up from the reduced tier, for antialiasing at the smaller scale. */
const inkMargin = 4;

export type TerrainMode = "canvas" | "gpu" | "unavailable";
/** Row spans of a district's ink, measured on a raster drawn at `scale`. */
export type TerrainInk = { spans: Uint16Array; scale: number };

const vertex = `#version 300 es
uniform vec4 u_rect;
uniform vec4 u_uv;
out vec2 v_uv;

void main() {
    vec2 unit = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    v_uv = u_uv.xy + unit * u_uv.zw;
    vec2 screen = u_rect.xy + unit * u_rect.zw;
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
    const uvRect = gl.getUniformLocation(program, "u_uv");
    const bandFramebuffer = gl.createFramebuffer();
    if (gl.getError() !== gl.NO_ERROR) {
        gl.deleteProgram(program);
        gl.deleteFramebuffer(bandFramebuffer);
        throw new Error("Could not initialize the GPU terrain pass.");
    }

    // Insertion order is least recently used first: every use deletes and sets its entry again.
    type Resident = { pieces: TerrainPiece[]; scale: number; width: number; height: number; bytes: number; banded: boolean };
    const resident = new Map<number, Resident>();
    let residentBytes = 0;
    const usedThisFrame = new Set<number>();
    const backdrops = new Map<ValleyTime, WebGLTexture>();
    let detailSlot: { texture: WebGLTexture; canvas: HTMLCanvasElement; width: number; height: number } | undefined;
    let foreground: SpriteAtlas | undefined;

    function uploadTexture(source: HTMLCanvasElement) {
        const texture = gl.createTexture();
        if (!texture) throw new Error("Could not allocate a terrain texture.");
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        terrainTextureParameters(gl);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        if (gl.getError() !== gl.NO_ERROR) {
            gl.deleteTexture(texture);
            throw new Error("Could not upload a terrain texture.");
        }
        return texture;
    }

    function updateDetail(source: HTMLCanvasElement) {
        if (detailSlot?.canvas === source) return detailSlot.texture;
        const { width, height } = source;
        // The painter releases the previous canvas on completion. Compare the
        // allocated dimensions, not the old canvas's now-zero width.
        if (detailSlot && detailSlot.width === width && detailSlot.height === height) {
            gl.bindTexture(gl.TEXTURE_2D, detailSlot.texture);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
            if (gl.getError() !== gl.NO_ERROR) throw new Error("Could not update terrain detail.");
            detailSlot.canvas = source;
        } else {
            if (detailSlot) gl.deleteTexture(detailSlot.texture);
            detailSlot = { texture: uploadTexture(source), canvas: source, width, height };
        }
        return detailSlot.texture;
    }

    /** Keep one texture per time of day. Its canvas is only needed for the upload. */
    function ensureBackdrop(time: ValleyTime) {
        const existing = backdrops.get(time);
        if (existing) return existing;
        const texture = uploadTexture(valleyBackdrop(time).canvas);
        releaseValleyBackdrop(time);
        backdrops.set(time, texture);
        return texture;
    }

    function ensureUploaded(chunk: TerrainChunk) {
        usedThisFrame.add(chunk.district);
        const existing = resident.get(chunk.district);
        if (existing) {
            resident.delete(chunk.district);
            // District terrain is immutable once baked at full scale; never downgrade or re-upload it.
            if (existing.scale >= chunk.scale) {
                resident.set(chunk.district, existing);
                return { ...existing, uploaded: false };
            }
            // Upgrade from reduced to full detail and release the smaller texture.
            release(existing);
        }
        const start = performance.now();
        const { width, height } = chunk.canvas;
        const whole = { left: 0, top: 0, right: width, bottom: height };
        const pieces = [{ texture: uploadTexture(chunk.canvas), core: whole, source: whole }];
        const entry = { pieces, scale: chunk.scale, width, height, bytes: width * height * 4, banded: false };
        resident.set(chunk.district, entry);
        residentBytes += entry.bytes;
        evictOverBudget();
        recordResidency(start, "upload");
        return { ...entry, uploaded: true };
    }

    function release(entry: Resident) {
        for (const { texture } of entry.pieces) gl.deleteTexture(texture);
        residentBytes -= entry.bytes;
    }

    /** Release least recently used textures until the budget fits. Textures used this frame always stay. */
    function evictOverBudget() {
        for (const [district, entry] of resident) {
            if (residentBytes <= textureBudget) return;
            if (usedThisFrame.has(district)) continue;
            release(entry);
            resident.delete(district);
        }
    }

    /** Replace a whole district texture with bands cropped to its ink. Keeps the whole texture on failure. */
    function band(entry: Resident, ink: TerrainInk) {
        entry.banded = true;
        if (!bandFramebuffer) return false;
        const factor = entry.scale / ink.scale;
        const spans = factor === 1 ? ink.spans : scaleTerrainSpans(ink.spans, factor, entry.width, entry.height, inkMargin);
        if (spans.length !== entry.height * 2) return false;
        const start = performance.now();
        const pieces = copyTerrainBands(gl, bandFramebuffer, entry.pieces[0]!.texture, terrainBands(entry.width, entry.height, spans, bandRows));
        if (!pieces) return false;
        release(entry);
        entry.pieces = pieces;
        entry.bytes = pieces.reduce((sum, piece) => sum + pieceBytes(piece), 0);
        residentBytes += entry.bytes;
        recordResidency(start, "band");
        return true;
    }

    /** Nominal RGBA bytes of district textures. Excludes backdrops, the detail slot and the sprite atlas. */
    function recordResidency(start: number, event: "upload" | "band") {
        if (!traceScene) return;
        let fullDistricts = 0;
        for (const { scale } of resident.values()) if (scale === 1) fullDistricts++;
        let banded = 0;
        for (const entry of resident.values()) if (entry.banded) banded++;
        sceneMeasure("terrain-gpu-residency", start, { event, districts: resident.size, fullDistricts, banded, bytes: residentBytes });
    }

    function drawTexture(texture: WebGLTexture, x: number, y: number, width: number, height: number) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform4f(rect, x, y, width, height);
        gl.uniform4f(uvRect, 0, 0, 1, 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    /** Draw each piece's core where the whole raster would put it, at `scale` screen pixels per texel. */
    function drawPieces(pieces: readonly TerrainPiece[], x: number, y: number, scale: number) {
        for (const { texture, core, source } of pieces) {
            const sourceWidth = source.right - source.left, sourceHeight = source.bottom - source.top;
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.uniform4f(rect, x + core.left * scale, y + core.top * scale,
                (core.right - core.left) * scale, (core.bottom - core.top) * scale);
            gl.uniform4f(uvRect, (core.left - source.left) / sourceWidth, (core.top - source.top) / sourceHeight,
                (core.right - core.left) / sourceWidth, (core.bottom - core.top) / sourceHeight);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
    }

    return {
        hasFull(district: number) {
            return resident.get(district)?.scale === 1;
        },
        /** A reduced-tier comparison must not reuse a previously uploaded full district. */
        discardFull(district: number) {
            const entry = resident.get(district);
            if (entry?.scale !== 1) return;
            release(entry);
            resident.delete(district);
        },
        preupload(chunk: TerrainChunk) {
            if (gl.isContextLost()) return false;
            return ensureUploaded(chunk).uploaded;
        },
        /** `ink` gives measured spans for a district, so its texture can be cropped; one district per frame. */
        draw(chunks: readonly TerrainChunk[], x: number, y: number, zoom: number, width: number, height: number,
            time: ValleyTime = "day", detail?: TerrainChunk, ink?: (district: number) => TerrainInk | undefined) {
            if (gl.isContextLost()) throw new Error("GPU terrain context was lost.");
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            gl.viewport(0, 0, width, height);
            gl.clear(gl.COLOR_BUFFER_BIT);
            // Mark the whole frame first, so an upload never evicts a district drawn later in it.
            usedThisFrame.clear();
            for (const { district } of chunks) usedThisFrame.add(district);
            gl.useProgram(program);
            gl.activeTexture(gl.TEXTURE0);

            const { width: bgWidth, height: bgHeight, padX, padY } = backdropSize;
            const ox = Math.max(-padX, Math.min(padX, (WIDTH / 2 - x) * .08));
            const oy = Math.max(-padY, Math.min(padY, (HEIGHT / 2 - y) * .06));
            drawTexture(ensureBackdrop(time), -padX + ox, -padY + oy, bgWidth, bgHeight);
            const count = chunks.length;
            let uploaded = false;
            let bandedThisFrame = false;
            for (let index = 0; index < count; index++) {
                const chunk = chunks[index]!;
                const { uploaded: fresh } = ensureUploaded(chunk);
                uploaded ||= fresh;
                const entry = resident.get(chunk.district)!;
                const measured = !entry.banded && !bandedThisFrame && ink?.(chunk.district);
                if (measured) bandedThisFrame = band(entry, measured);
                drawPieces(entry.pieces, WIDTH / 2 + (chunk.x - x) * zoom, HEIGHT / 2 + (chunk.y - y) * zoom, zoom / entry.scale);
                if (detail && detail.district === chunk.district) {
                    uploaded ||= detailSlot?.canvas !== detail.canvas;
                    const dScale = zoom / detail.scale;
                    drawTexture(updateDetail(detail.canvas), WIDTH / 2 + (detail.x - x) * zoom, HEIGHT / 2 + (detail.y - y) * zoom,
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
            for (const entry of resident.values()) release(entry);
            gl.deleteFramebuffer(bandFramebuffer);
            for (const texture of backdrops.values()) gl.deleteTexture(texture);
            gl.deleteProgram(program);
        },
    };
}
