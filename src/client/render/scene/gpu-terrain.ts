import { createProgram } from "./gpu-program";
import { createSpriteAtlas, type SpriteAtlas } from "./gpu-atlas";
import { districts } from "../../../domain/valley-map";
import { HEIGHT, TERRAIN_HEIGHT, TERRAIN_PAD, WIDTH } from "./projection";

const textureWidth = WIDTH + TERRAIN_PAD * 2;
const textureHeight = TERRAIN_HEIGHT;
const layerCount = districts.length;

export type TerrainMode = "canvas" | "gpu" | "unavailable";
export type TerrainChunk = { district: number; canvas: HTMLCanvasElement; x: number; y: number };

const vertex = `#version 300 es
uniform vec3 u_instances[${layerCount}];
uniform vec3 u_camera;
out vec2 v_uv;
flat out float v_layer;

void main() {
    v_uv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec3 instance = u_instances[gl_InstanceID];
    vec2 world = instance.xy + v_uv * vec2(${textureWidth}.0, ${textureHeight}.0);
    vec2 view = (world - u_camera.xy) * u_camera.z;
    gl_Position = vec4(view * vec2(2.0 / ${WIDTH}.0, -2.0 / ${HEIGHT}.0), 0.0, 1.0);
    v_layer = instance.z;
}`;

const fragment = `#version 300 es
precision mediump float;
uniform mediump sampler2DArray u_terrain;
in vec2 v_uv;
flat in float v_layer;
out vec4 out_color;

void main() {
    out_color = texture(u_terrain, vec3(v_uv, v_layer));
}`;

/** Upload static district canvases once and composite visible districts in one draw. */
export function createGpuTerrain(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl || gl.isContextLost()) throw new Error("WebGL 2 is unavailable.");

    const program = createProgram(gl, vertex, fragment);
    const texture = gl.createTexture();
    if (!texture) {
        gl.deleteProgram(program);
        throw new Error("Could not allocate the terrain textures.");
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, textureWidth, textureHeight, layerCount);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Matches the day cloud sea in backdrop.ts; the GPU path does not draw the backdrop.
    gl.clearColor(223 / 255, 233 / 255, 226 / 255, 1);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_terrain"), 0);
    const camera = gl.getUniformLocation(program, "u_camera");
    const visibleLayers = gl.getUniformLocation(program, "u_instances[0]");
    if (gl.getError() !== gl.NO_ERROR) {
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
        throw new Error("Could not initialize the GPU terrain pass.");
    }
    const uploaded = new Map<number, HTMLCanvasElement>();
    let foreground: SpriteAtlas | undefined;
    const instances = new Float32Array(layerCount * 3);

    return {
        draw(chunks: readonly TerrainChunk[], x: number, y: number, zoom: number, width: number, height: number) {
            if (gl.isContextLost()) throw new Error("GPU terrain context was lost.");
            gl.useProgram(program);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            for (const [index, chunk] of chunks.entries()) {
                if (uploaded.get(chunk.district) !== chunk.canvas) {
                    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, chunk.district,
                        textureWidth, textureHeight, 1, gl.RGBA, gl.UNSIGNED_BYTE, chunk.canvas);
                    if (gl.getError() !== gl.NO_ERROR) throw new Error("Could not upload a district texture.");
                    uploaded.set(chunk.district, chunk.canvas);
                }
                instances[index * 3] = chunk.x;
                instances[index * 3 + 1] = chunk.y;
                instances[index * 3 + 2] = chunk.district;
            }
            gl.viewport(0, 0, width, height);
            gl.uniform3f(camera, x, y, zoom);
            gl.uniform3fv(visibleLayers, instances);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (chunks.length) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, chunks.length);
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
            gl.deleteTexture(texture);
            gl.deleteProgram(program);
        },
    };
}
