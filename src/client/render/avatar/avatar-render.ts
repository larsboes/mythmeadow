import { poseAvatar, type RigPose } from "./avatar-rig";
import { hasSignatureMesh, loadSignatureMesh } from "./avatar-signatures";
import { avatarModel } from "./avatar-models";
import { loadAvatarProjection, readProjectionPixels, usesLongHairProjection } from "./avatar-projection";
import { signatureDyes, signatureFor, signatures, surfaceWardrobe, type AvatarDyes, type SignatureName } from "./avatar-signatures";
import type { Wardrobe } from "../../../domain/characters";
import type { Mesh } from "../mesh";
import { avatarFaces, paintFaces, type AvatarFace, type View } from "./avatar-raster";
import { avatarVertexStride, packAvatarVertices } from "./avatar-vertex-buffer";
export { avatarFaces } from "./avatar-raster";

export const bodyView: View = { yaw: .34, tilt: .08, center: 1.59, zoom: .56 };

function mountGraphics(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) return undefined;
    function shader(type: number, source: string) {
        const unit = gl!.createShader(type);
        if (!unit) return undefined;
        gl!.shaderSource(unit, source);
        gl!.compileShader(unit);
        if (gl!.getShaderParameter(unit, gl!.COMPILE_STATUS)) return unit;
        gl!.deleteShader(unit);
        return undefined;
    }
    const vertex = shader(gl.VERTEX_SHADER, `#version 300 es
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
        }`);
    const fragment = shader(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float;
        in vec3 color;
        in vec4 modelPosition;
        in vec3 modelNormal;
        in vec3 viewNormal;
        in vec3 mask;
        uniform sampler2D projection;
        uniform bool useProjection;
        uniform bool autumnFit;
        uniform mat3 dyes;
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
            side *= 1. - .94 * smoothstep(74., 104., abs(point.x)) *
                smoothstep(300., 336., row) * (1. - smoothstep(516., 556., row));
            side *= 1. - .54 * smoothstep(440., 486., row) * (1. - smoothstep(764., 808., row));
            side *= 1. - .42 * smoothstep(144., 180., row) * (1. - smoothstep(435., 476., row));
            float headSide = smoothstep(.38, .84, abs(modelNormal.x));
            float headProfile = (1. - smoothstep(12., 34., point.z)) * smoothstep(-46., -24., point.z) * headSide;
            side = mix(side, headProfile, head);
            side *= 1. - faceGuard;
            front = mix(front, 1., faceGuard);
            if (autumnFit) {
                float locks = smoothstep(29., 56., abs(point.x)) *
                    (1. - smoothstep(195., 262., row)) * smoothstep(51., 82., row);
                side *= 1. - .96 * locks;
                front = mix(front, smoothstep(-35., 4., point.z), locks);
            }
            vec3 base = mix(painting(vec2(1212. - point.x, row)), painting(vec2(323. + point.x, row)), front);
            vec3 rgb = mix(base, painting(vec2(756. + point.z, row)), side);
            vec3 dyed = clamp(rgb * (vec3(1.) + dyes * mask), 0., 1.);
            pixel = vec4(shadeStorybook(mix(color, dyed, modelPosition.w), n), 1.);
        }`);
    const program = vertex && fragment ? gl.createProgram() : null;
    if (!program || !vertex || !fragment) {
        if (vertex) gl.deleteShader(vertex);
        if (fragment) gl.deleteShader(fragment);
        return undefined;
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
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
    const autumnFit = gl.getUniformLocation(program, "autumnFit");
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
    let textured: HTMLImageElement | undefined;
    return {
        setProjection(image: HTMLImageElement) {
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
        draw(view: View, projection: HTMLImageElement | undefined, dyes: AvatarDyes | undefined, signature?: SignatureName) {
            const painted = Boolean(projection && textured === projection && dyes);
            gl.uniform1i(useProjection, Number(painted));
            gl.uniform1i(autumnFit, Number(usesLongHairProjection(signature)));
            if (painted && dyes) gl.uniformMatrix3fv(dyeLocation, false, dyes.flat().map((ratio) => ratio - 1));
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform4f(viewLocation, view.yaw, view.tilt, view.center, view.zoom);
            gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
        },
    };
}

export function mountAvatarPreview(
    stage: HTMLElement, canvas: HTMLCanvasElement, fallback: HTMLCanvasElement,
) {
    let graphics: ReturnType<typeof mountGraphics>;
    try { graphics = mountGraphics(canvas); } catch { graphics = undefined; }
    let faces: AvatarFace[] | undefined;
    let model: Mesh[] = [];
    let pose: RigPose = "rest";
    const view = { ...bodyView };
    let signature: SignatureName | undefined;
    let closeUp = false;
    let projection: HTMLImageElement | undefined;
    let dyes: AvatarDyes | undefined;
    let generation = 0;
    const draw = () => {
        if (graphics) graphics.draw(view, projection, dyes, signature);
        else {
            const ctx = fallback.getContext("2d");
            const texture = projection ? readProjectionPixels(projection) : undefined;
            if (ctx) {
                faces ??= avatarFaces(poseAvatar(model, pose));
                paintFaces(ctx, faces, view, texture && dyes && signature ? { texture, dyes, signature } : undefined);
            }
        }
    };
    const uploadPose = () => {
        faces = undefined;
        graphics?.upload(poseAvatar(model, pose));
    };
    const frame = () => {
        const framing = signature ? signatures[signature] : undefined;
        view.tilt = closeUp ? 0 : bodyView.tilt;
        view.center = closeUp ? framing?.center ?? 2.64 : bodyView.center;
        view.zoom = closeUp ? framing?.zoom ?? 1.65 : bodyView.zoom;
    };
    const showRenderer = () => {
        canvas.hidden = !graphics;
        fallback.hidden = Boolean(graphics);
    };
    showRenderer();
    canvas.addEventListener("webglcontextlost", () => {
        graphics = undefined;
        showRenderer();
        draw();
    });
    let drag: { id: number; x: number } | undefined;
    stage.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        drag = { id: event.pointerId, x: event.clientX };
        stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener("pointermove", (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        view.yaw += (event.clientX - drag.x) * .015;
        drag.x = event.clientX;
        draw();
    });
    const endDrag = (event: PointerEvent) => {
        if (drag?.id === event.pointerId) drag = undefined;
    };
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const)
        stage.addEventListener(name, endDrag);

    return {
        setLook(appearance: number, style: Wardrobe) {
            const id = ++generation;
            const next = signatureFor(appearance, style);
            if (next !== signature) projection = undefined;
            signature = next;
            dyes = next ? signatureDyes(next, surfaceWardrobe(appearance, style, next)) : undefined;
            frame();
            const upload = () => {
                if (generation !== id) return;
                model = avatarModel(appearance, style);
                uploadPose();
                draw();
            };
            if (next && !hasSignatureMesh(next)) {
                model = [];
                uploadPose();
                stage.setAttribute("aria-busy", "true");
                void loadSignatureMesh(next).then(upload).catch(console.error).finally(() => {
                    if (generation === id) stage.removeAttribute("aria-busy");
                });
            } else {
                stage.removeAttribute("aria-busy");
                upload();
            }
            if (next && !projection) {
                void loadAvatarProjection(next).then((image) => {
                    if (id !== generation || !image) return;
                    projection = image;
                    graphics?.setProjection(image);
                    draw();
                });
            }
            draw();
        },
        turn(angle: number) {
            view.yaw = (view.yaw + angle) % (2 * Math.PI);
            draw();
        },
        showFront() {
            view.yaw = 0;
            draw();
        },
        zoomFace(on: boolean) {
            closeUp = on;
            frame();
            draw();
        },
        setPose(next: "calm" | "poised" | "heroic") {
            pose = next === "calm" ? "rest" : next;
            uploadPose();
            if (next === "poised") {
                view.yaw = -.38;
                view.tilt = .02;
            } else if (next === "heroic") {
                view.yaw = .56;
                view.tilt = .12;
            } else {
                view.yaw = bodyView.yaw;
                view.tilt = closeUp ? 0 : bodyView.tilt;
            }
            draw();
        },
    };
}

export { paintAvatarModelSprite, paintAvatarPortrait } from "./avatar-sprites";
