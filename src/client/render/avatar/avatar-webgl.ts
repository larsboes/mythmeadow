import { createProgram } from "../gpu-program";
import type { Mesh } from "../mesh";
import type { View } from "./avatar-raster";
import { avatarVertexStride, packAvatarVertices } from "./avatar-vertex-buffer";

/** The WebGL2 avatar preview: one shaded mesh with its optional UV detail image. Undefined without WebGL2. */
export function mountAvatarGl(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) return undefined;
    const vertex = `#version 300 es
        layout(location=0) in vec3 position;
        layout(location=1) in vec3 normal;
        layout(location=2) in vec3 tint;
        layout(location=3) in vec3 paint;
        uniform vec4 view;
        uniform float aspect;
        out vec3 color;
        out vec2 detail;
        out vec3 viewNormal;
        vec3 rotate(vec3 p) {
            float cy = cos(view.x), sy = sin(view.x);
            float ct = cos(view.y), st = sin(view.y);
            float z = -sy * p.x + cy * p.z;
            return vec3(cy * p.x + sy * p.z, p.y * ct - z * st, p.y * st + z * ct);
        }
        void main() {
            vec3 p = rotate(position - vec3(0., view.z, 0.));
            gl_Position = vec4(p.x * view.w / aspect, p.y * view.w, -p.z * .4, 1.);
            vec3 rotatedNormal = normalize(rotate(normal));
            vec3 light = normalize(vec3(-.38, .72, .58));
            float brightness = .78 + .24 * max(0., dot(rotatedNormal, light));
            color = tint * mix(brightness, 1., paint.x);
            detail = paint.yz;
            viewNormal = rotatedNormal;
        }`;
    const fragment = `#version 300 es
        precision highp float;
        in vec3 color;
        in vec2 detail;
        in vec3 viewNormal;
        uniform sampler2D projection;
        uniform bool useProjection;
        out vec4 pixel;
        vec3 shadeStorybook(vec3 base, vec3 n) {
            vec3 light = normalize(vec3(-.38, .72, .58));
            float wrap = .84 + .21 * (dot(n, light) * .5 + .5);
            float fresnel = pow(1. - max(0., n.z), 2.5) * smoothstep(-.2, .75, n.y + .3);
            float bounce = max(0., -n.y) * .055;
            vec3 lit = clamp(base * wrap + vec3(1., .91, .72) * fresnel * .18 + vec3(.70, .83, .86) * bounce, 0., 1.);
            float contour = smoothstep(.20, .02, max(0., n.z)) * .24;
            return mix(lit, vec3(.14, .105, .09), contour);
        }
        void main() {
            vec3 n = normalize(viewNormal);
            // The detail image is centered on 128: a texel of that value leaves the vertex paint as it is.
            vec3 wash = useProjection && detail.x >= 0. ? texture(projection, detail).rgb * (255. / 128.) : vec3(1.);
            pixel = vec4(shadeStorybook(color * wash, n), 1.);
        }`;
    let program: WebGLProgram;
    try {
        program = createProgram(gl, vertex, fragment);
    } catch {
        return undefined;
    }
    const buffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!buffer || !indexBuffer || !texture) {
        if (buffer) gl.deleteBuffer(buffer);
        if (indexBuffer) gl.deleteBuffer(indexBuffer);
        if (texture) gl.deleteTexture(texture);
        gl.deleteProgram(program);
        return undefined;
    }
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    const floatBytes = Float32Array.BYTES_PER_ELEMENT;
    for (let i = 0; i < 4; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, avatarVertexStride * floatBytes, i * 3 * floatBytes);
    }
    const viewLocation = gl.getUniformLocation(program, "view");
    const useProjection = gl.getUniformLocation(program, "useProjection");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1f(gl.getUniformLocation(program, "aspect"), canvas.width / canvas.height);
    let count = 0;
    let textured: HTMLImageElement | ImageData | undefined;
    return {
        setProjection(image: HTMLImageElement | ImageData) {
            if (textured === image) return;
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.generateMipmap(gl.TEXTURE_2D);
            textured = image;
        },
        upload(meshes: Mesh[]) {
            const { vertices, indices } = packAvatarVertices(meshes);
            count = indices.length;
            gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        },
        draw(view: View, detail: HTMLImageElement | ImageData | undefined) {
            gl.uniform1i(useProjection, Number(Boolean(detail && textured === detail)));
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform4f(viewLocation, view.yaw, view.tilt, view.center, view.zoom);
            gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
        },
    };
}
