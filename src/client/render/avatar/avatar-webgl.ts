import { createProgram } from "../gpu-program";
import type { Mesh } from "../mesh";
import type { View } from "./avatar-raster";
import { hairProjection, type AvatarDyes, type SignatureName } from "./avatar-signatures";
import { avatarVertexStride, packAvatarVertices } from "./avatar-vertex-buffer";

/** The WebGL2 avatar preview: one shaded mesh with optional projected texture and dyes. Undefined without WebGL2. */
export function mountAvatarGl(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) return undefined;
    const vertex = `#version 300 es
        layout(location=0) in vec3 position;
        layout(location=1) in vec3 normal;
        layout(location=2) in vec3 tint;
        layout(location=3) in vec4 paint;
        layout(location=4) in vec4 projectionPoint;
        uniform vec4 view;
        uniform float aspect;
        out vec3 color;
        out vec4 modelPosition;
        out vec3 modelNormal;
        out vec3 viewNormal;
        out vec3 mask;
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
            color = tint * mix(brightness, 1., paint.w);
            modelPosition = projectionPoint;
            modelNormal = normal;
            viewNormal = rotatedNormal;
            mask = paint.xyz;
        }`;
    const fragment = `#version 300 es
        precision highp float;
        in vec3 color;
        in vec4 modelPosition;
        in vec3 modelNormal;
        in vec3 viewNormal;
        in vec3 mask;
        uniform sampler2D projection;
        uniform bool useProjection;
        uniform bool longLocks;
        uniform bool curlWrap;
        uniform vec4 view;
        uniform mat3 dyes;
        uniform vec3 hairLight;
        out vec4 pixel;
        vec3 painting(vec2 at) {
            vec2 texSize = vec2(1536., 1024.);
            vec2 uv = (at + .5) / texSize;
            vec2 step = 1. / texSize;
            vec3 center = texture(projection, uv).rgb;
            vec3 blur = (
                texture(projection, uv + vec2(step.x, 0.)).rgb +
                texture(projection, uv - vec2(step.x, 0.)).rgb +
                texture(projection, uv + vec2(0., step.y)).rgb +
                texture(projection, uv - vec2(0., step.y)).rgb
            ) * .25;
            return clamp(center + (center - blur) * .32, 0., 1.);
        }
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
            if (useProjection && modelPosition.w < 0.) {
                vec3 wash = texture(projection, modelPosition.xy).rgb * (255. / 128.);
                pixel = vec4(shadeStorybook(color * wash, n), 1.);
                return;
            }
            if (!useProjection || modelPosition.w <= .001) {
                pixel = vec4(shadeStorybook(color, n), 1.);
                return;
            }
            vec3 point = modelPosition.xyz * (1004. / 3.16);
            float row = 1010. - point.y;
            float head = 1. - smoothstep(143., 176., row);
            float forwardSkin = (1. - smoothstep(32., 52., abs(point.x))) * smoothstep(46., 66., row) *
                (1. - smoothstep(156., 182., row)) * smoothstep(-10., 16., point.z);
            float forwardNeck = (1. - smoothstep(22., 36., abs(point.x))) * smoothstep(134., 152., row) *
                (1. - smoothstep(178., 198., row)) * smoothstep(-.15, .35, modelNormal.z);
            float faceGuard = max(forwardSkin, forwardNeck) * smoothstep(-.10, .28, modelNormal.z);
            float front = mix(smoothstep(-.46, .46, modelNormal.z), smoothstep(-13., 18., point.z), head);
            float side = smoothstep(.46, .96, abs(modelNormal.x));
            side *= 1. - smoothstep(255., 325., row) * (1. - smoothstep(560., 600., row));
            side *= 1. - .54 * smoothstep(440., 486., row) * (1. - smoothstep(764., 808., row));
            side *= 1. - .42 * smoothstep(144., 180., row) * (1. - smoothstep(435., 476., row));
            float headSide = smoothstep(.38, .84, abs(modelNormal.x));
            float headProfile = (1. - smoothstep(12., 34., point.z)) * smoothstep(-46., -24., point.z) * headSide;
            side = mix(side, headProfile * .28, head);
            side *= 1. - faceGuard;
            front = mix(front, 1., faceGuard);
            float profileWeight = smoothstep(.83, .91, abs(sin(view.x)));
            float profileZ = point.z;
            if (longLocks) {
                float locks = smoothstep(29., 56., abs(point.x)) *
                    (1. - smoothstep(195., 262., row)) * smoothstep(51., 82., row);
                side *= 1. - .96 * locks;
                front = mix(front, smoothstep(-35., 4., point.z), locks);
                if (curlWrap) {
                    float wrap = smoothstep(29., 49., abs(point.x)) * smoothstep(.32, .78, abs(modelNormal.x)) *
                        (1. - smoothstep(24., 54., point.z)) * (1. - smoothstep(153., 212., row));
                    side = mix(side, 1., wrap);
                    float shift = .38 * max(0., point.z + 71.) + .45 * max(0., point.z + 32.);
                    profileZ -= shift * smoothstep(0., .18, wrap) * (1. - profileWeight);
                }
            }
            // Use the profile drawing when the front view would stretch across the cheek.
            float profile = profileWeight * (1. - smoothstep(163., 228., row));
            side = mix(side, 1., profile);
            vec3 base = mix(painting(vec2(1212. - point.x, row)), painting(vec2(323. + point.x, row)), front);
            vec3 rgb = mix(base, painting(vec2(756. + profileZ, row)), side);
            // Hair in the front drawing may be an ear or cheek in profile.
            float hair = mask.y * (1. - profile * smoothstep(.42, .65, rgb.g));
            // On copper curls use the actual paint to separate highlights from a plum brim or a cheek.
            if (hairLight.z > .5) {
                float copper = smoothstep(.025, .105, rgb.r - rgb.b) * (1. - smoothstep(.57, .70, rgb.g / max(.01, rgb.r)));
                hair = max(hair, profile * copper) * smoothstep(-.025, .04, rgb.g - rgb.b);
            }
            hair *= 1. - profile * smoothstep(7., 27., point.z) * smoothstep(68., 88., row);
            // Same transfer as dyePixel in avatar-signatures.
            vec3 shade = rgb * dyes[2] / (1. + max(vec3(0.), dyes[2] - 1.) * rgb);
            float t = dot(rgb, vec3(.25, .5, .25)) / hairLight.x;
            vec3 lockColor = dyes[1].x < 0. ? rgb : t < 1. ? dyes[1] * t * (1.45 - .45 * t)
                : dyes[1] + (1. - dyes[1]) * (t - 1.) / (t + .6);
            float shine = hairLight.y * (.14 + .26 * min(1., rgb.g * 2.));
            vec3 dyed = clamp(rgb + rgb * mask.x * (dyes[0] - 1.) + mask.z * (shade - rgb)
                + hair * (lockColor * (1. + shine) - rgb), 0., 1.);
            pixel = vec4(shadeStorybook(mix(color, dyed, modelPosition.w), n), 1.);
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
    for (let i = 0; i < 5; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, i >= 3 ? 4 : 3, gl.FLOAT, false, avatarVertexStride * floatBytes,
            (i === 4 ? 13 : i * 3) * floatBytes);
    }
    const viewLocation = gl.getUniformLocation(program, "view");
    const useProjection = gl.getUniformLocation(program, "useProjection");
    const longLocks = gl.getUniformLocation(program, "longLocks");
    const curlWrap = gl.getUniformLocation(program, "curlWrap");
    const lightLocation = gl.getUniformLocation(program, "hairLight");
    const dyeLocation = gl.getUniformLocation(program, "dyes");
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
        draw(view: View, projection: HTMLImageElement | ImageData | undefined, dyes: AvatarDyes | undefined, signature?: SignatureName) {
            const painted = Boolean(projection && textured === projection && dyes);
            gl.uniform1i(useProjection, Number(painted));
            const hairView = hairProjection(signature);
            gl.uniform1i(longLocks, Number(hairView !== "standard"));
            gl.uniform1i(curlWrap, Number(hairView === "curls"));
            if (painted && dyes) {
                gl.uniformMatrix3fv(dyeLocation, false, [...dyes.coat, ...(dyes.hair ?? [-1, -1, -1]), ...dyes.skin]);
                gl.uniform3f(lightLocation, dyes.light, dyes.highlights, Number(dyes.copper ?? false));
            }
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform4f(viewLocation, view.yaw, view.tilt, view.center, view.zoom);
            gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
        },
    };
}
