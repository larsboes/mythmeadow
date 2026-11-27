import { poseAvatar, type RigPose } from "./avatar-rig";
import { hasSignatureMesh, loadSignatureMesh } from "./avatar-signatures";
import { avatarModel } from "./avatar-models";
import { loadAvatarProjection, readProjectionPixels } from "./avatar-projection";
import { signatureDyes, signatureFor, signatures, surfaceWardrobe, type AvatarDyes, type SignatureName } from "./avatar-signatures";
import type { Wardrobe } from "../../../domain/characters";
import type { Mesh } from "../mesh";
import { avatarFaces, paintFaces, type AvatarFace, type View } from "./avatar-raster";
import { mountAvatarGl } from "./avatar-webgl";
export { avatarFaces } from "./avatar-raster";

const bodyView: View = { yaw: .34, tilt: .08, center: 1.59, zoom: .56 };

export function mountAvatarPreview(
    stage: HTMLElement, canvas: HTMLCanvasElement, fallback: HTMLCanvasElement,
) {
    let graphics: ReturnType<typeof mountAvatarGl>;
    try { graphics = mountAvatarGl(canvas); } catch { graphics = undefined; }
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
