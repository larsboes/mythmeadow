import { avatarModel } from "./avatar-models";
import { loadMiraProjection, paintProjectedMira, readProjectionPixels } from "./avatar-projection";
import { isMiraSignature } from "./mira-model";
import { defaultWardrobe, wardrobeFields, type Wardrobe } from "./characters";
import { faceNormal, type Mesh, type Vec3 } from "./creature-models";

export type AvatarFace = { vertices: [Vec3, Vec3, Vec3]; normal: Vec3; normals: [Vec3, Vec3, Vec3]; color: Vec3; vertexColors?: [Vec3, Vec3, Vec3] };
type View = { yaw: number; tilt: number; center: number; zoom: number };

export const bodyView: View = { yaw: .34, tilt: .08, center: 1.59, zoom: .56 };

export function avatarFaces(parts: Mesh[]): AvatarFace[] {
    return parts.flatMap(({ color, vertices, faces, normals, vertexColors }) => {
        const channel = (i: number) => parseInt(color.slice(i, i + 2), 16) / 255;
        const rgb: Vec3 = [channel(1), channel(3), channel(5)];
        return faces.map(([a, b, c]) => {
            const points = [vertices[a]!, vertices[b]!, vertices[c]!] as [Vec3, Vec3, Vec3];
            const normal = faceNormal(...points);
            const shading: [Vec3, Vec3, Vec3] = normals ?
                [normals[a]!, normals[b]!, normals[c]!] : [normal, normal, normal];
            const painted: [Vec3, Vec3, Vec3] | undefined = vertexColors ?
                [vertexColors[a]!, vertexColors[b]!, vertexColors[c]!] : undefined;
            return { vertices: points, normal, normals: shading, color: rgb, vertexColors: painted };
        });
    });
}

function paintFaces(ctx: CanvasRenderingContext2D, faces: AvatarFace[], view: View, art?: ImageData) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    const ct = Math.cos(view.tilt), st = Math.sin(view.tilt);
    const transform = ([x, y, z]: Vec3, center = 0): Vec3 => {
        const depth = -sy * x + cy * z;
        return [cy * x + sy * z, (y - center) * ct - depth * st, (y - center) * st + depth * ct];
    };
    const unit = h * view.zoom * .5;
    if (art) {
        paintProjectedMira(ctx, faces, transform, view.center, unit, art);
        return;
    }
    const projected = faces.flatMap((face) => {
        if (transform(face.normal)[2] <= 0) return [];
        const light = .59 + .41 * face.normals.reduce((total, normal) => {
            const [nx, ny, nz] = transform(normal);
            return total + Math.max(0, nx * -.4 + ny * .72 + nz * .56) / 3;
        }, 0);
        const points = face.vertices.map((v) => transform(v, view.center));
        const rgb = face.vertexColors ?
            [0, 1, 2].map((i) => face.vertexColors!.reduce((sum, color) => sum + color[i]!, 0) / 3) : face.color;
        const brightness = face.vertexColors ? .90 + light * .10 : light;
        return [{ points, depth: points.reduce((sum, p) => sum + p[2], 0),
            color: `rgb(${rgb.map((value) => Math.round(value * brightness * 255)).join(" ")})` }];
    }).sort((a, b) => a.depth - b.depth);
    ctx.clearRect(0, 0, w, h);
    for (const { points, color } of projected) {
        ctx.beginPath();
        points.forEach(([x, y], index) => {
            if (index) ctx.lineTo(w / 2 + x * unit, h / 2 - y * unit);
            else ctx.moveTo(w / 2 + x * unit, h / 2 - y * unit);
        });
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = .65;
        ctx.fill();
        ctx.stroke();
    }
}

function mountGraphics(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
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
        layout(location=3) in float painted;
        uniform vec4 view;
        uniform float aspect;
        out vec3 color;
        out vec3 modelPosition;
        out vec3 modelNormal;
        vec3 rotate(vec3 p) {
            float cy = cos(view.x), sy = sin(view.x);
            float ct = cos(view.y), st = sin(view.y);
            float z = -sy * p.x + cy * p.z;
            return vec3(cy * p.x + sy * p.z, p.y * ct - z * st, p.y * st + z * ct);
        }
        void main() {
            vec3 p = rotate(position - vec3(0., view.z, 0.));
            gl_Position = vec4(p.x * view.w / aspect, p.y * view.w, -p.z * .4, 1.);
            vec3 light = normalize(vec3(-.4, .72, .56));
            float brightness = .62 + .38 * max(0., dot(rotate(normal), light));
            color = tint * mix(brightness, .90 + brightness * .10, painted);
            modelPosition = position;
            modelNormal = normal;
        }`);
    const fragment = shader(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float;
        in vec3 color;
        in vec3 modelPosition;
        in vec3 modelNormal;
        uniform sampler2D projection;
        uniform bool useProjection;
        out vec4 pixel;
        vec3 painting(vec2 at) {
            return texture(projection, (at + .5) / vec2(1536., 1024.)).rgb;
        }
        void main() {
            if (!useProjection) {
                pixel = vec4(color, 1.);
                return;
            }
            vec3 point = modelPosition * (1004. / 3.16);
            float row = 1010. - point.y;
            float head = 1. - smoothstep(130., 157., row);
            float front = mix(clamp(.5 + modelNormal.z * 2.2, 0., 1.), smoothstep(-12., 16., point.z), head);
            float side = clamp((abs(modelNormal.x) - .51) * 2., 0., 1.);
            if (row > 305. && row < 540. && abs(point.x) > 89.) side *= .05;
            if (row > 460. && row < 785.) side *= .46;
            if (row > 145. && row < 460.) side *= .58;
            float headProfile = (1. - smoothstep(14., 33., point.z)) * smoothstep(-43., -22., point.z);
            side = mix(side, headProfile, head);
            vec3 base = mix(painting(vec2(1212. - point.x, row)), painting(vec2(323. + point.x, row)), front);
            pixel = vec4(mix(base, painting(vec2(756. + point.z, row)), side), 1.);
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
    const texture = gl.createTexture();
    if (!buffer || !texture) {
        if (buffer) gl.deleteBuffer(buffer);
        if (texture) gl.deleteTexture(texture);
        gl.deleteProgram(program);
        return undefined;
    }
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 4; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, i === 3 ? 1 : 3, gl.FLOAT, false, 40, i * 12);
    }
    const viewLocation = gl.getUniformLocation(program, "view");
    const useProjection = gl.getUniformLocation(program, "useProjection");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1f(gl.getUniformLocation(program, "aspect"), canvas.width / canvas.height);
    let count = 0;
    let textured = false;
    return {
        setProjection(image: HTMLImageElement) {
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            textured = true;
        },
        upload(faces: AvatarFace[]) {
            const values = new Float32Array(faces.length * 30);
            let i = 0;
            for (const { vertices, normals, color, vertexColors } of faces) {
                for (const [index, vertex] of vertices.entries()) {
                    values.set(vertex, i);
                    values.set(normals[index]!, i + 3);
                    values.set(vertexColors?.[index] ?? color, i + 6);
                    values[i + 9] = vertexColors ? 1 : 0;
                    i += 10;
                }
            }
            count = faces.length * 3;
            gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
        },
        draw(view: View, projecting: boolean) {
            gl.uniform1i(useProjection, Number(projecting && textured));
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform4f(viewLocation, view.yaw, view.tilt, view.center, view.zoom);
            gl.drawArrays(gl.TRIANGLES, 0, count);
        },
    };
}

export function mountAvatarPreview(
    stage: HTMLElement, canvas: HTMLCanvasElement, fallback: HTMLCanvasElement,
) {
    let graphics: ReturnType<typeof mountGraphics>;
    try { graphics = mountGraphics(canvas); } catch { graphics = undefined; }
    let faces: AvatarFace[] = [];
    const view = { ...bodyView };
    let projecting = false;
    let signature = false;
    let closeUp = false;
    let projection: HTMLImageElement | undefined;
    let requested = false;
    const draw = () => {
        if (graphics) graphics.draw(view, projecting);
        else {
            const ctx = fallback.getContext("2d");
            const art = projecting && projection ? readProjectionPixels(projection) : undefined;
            if (ctx) paintFaces(ctx, faces, view, art);
        }
    };
    const frame = () => {
        view.tilt = closeUp ? 0 : bodyView.tilt;
        view.center = closeUp ? (signature ? 2.88 : 2.64) : bodyView.center;
        view.zoom = closeUp ? (signature ? 2.55 : 1.65) : bodyView.zoom;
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
            faces = avatarFaces(avatarModel(appearance, style));
            graphics?.upload(faces);
            signature = isMiraSignature(appearance, style);
            projecting = signature && !style.coat && !style.hair && !style.skin;
            frame();
            if (projecting && !requested) {
                requested = true;
                void loadMiraProjection().then((image) => {
                    if (!image) return;
                    projection = image;
                    graphics?.setProjection(image);
                    if (projecting) draw();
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
    };
}

export function paintAvatarPortrait(ctx: CanvasRenderingContext2D, appearance: number) {
    const frame = isMiraSignature(appearance, defaultWardrobe) ? { center: 2.87, zoom: 2.17 } :
        { center: 2.57, zoom: 1.40 };
    paintFaces(ctx, avatarFaces(avatarModel(appearance)), { ...bodyView, ...frame });
}

const sprites = new Map<string, HTMLCanvasElement>();
export function paintAvatarModelSprite(
    ctx: CanvasRenderingContext2D, appearance: number, style: Wardrobe,
    x: number, y: number, size: number, direction: number,
) {
    const key = [appearance, direction, ...wardrobeFields.map((field) => style[field])].join(":");
    let sprite = sprites.get(key);
    if (!sprite) {
        sprite = document.createElement("canvas");
        sprite.width = 112;
        sprite.height = 120;
        const drawing = sprite.getContext("2d");
        if (!drawing) return;
        paintFaces(drawing, avatarFaces(avatarModel(appearance, style)), {
            yaw: .53 + direction * Math.PI / 2, tilt: .33, center: 1.43, zoom: .61,
        });
        if (sprites.size >= 48) sprites.delete(sprites.keys().next().value!);
        sprites.set(key, sprite);
    }
    ctx.drawImage(sprite, x - size * .47, y - size * .88, size * .94, size);
}
