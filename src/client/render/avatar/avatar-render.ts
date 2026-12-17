import { motion as reducedMotion } from "../../motion";
import { poseAvatar, type RigMesh, type RigPose } from "./avatar-rig";
import { hasSignatureMesh, loadSignatureMesh } from "./avatar-signatures";
import { fitHeight } from "./avatar-tailoring";
import { avatarModel } from "./avatar-models";
import { loadLookTexture, readAvatarTexturePixels, type LookTexture } from "./avatar-projection";
import { rigJoints, signatureDyes, signatureFor, signatures, type AvatarDyes, type SignatureName } from "./avatar-signatures";
import type { Wardrobe } from "../../../domain/characters";
import { avatarFaces, paintFaces, type AvatarFace, type View } from "./avatar-raster";
import { mountAvatarGl } from "./avatar-webgl";
export { avatarFaces } from "./avatar-raster";

const bodyView: View = { yaw: .34, tilt: .08, center: 1.59, zoom: .56 };
const MIN_ZOOM = .46;
const MAX_ZOOM = 3.4;
const MIN_CENTER = .24;
const MAX_CENTER = 3.05;
const MIN_TILT = -.22;
const MAX_TILT = .34;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export type PreviewFocus = "full" | "face" | "torso" | "shoes" | "manual";

export function mountAvatarPreview(
    stage: HTMLElement, canvas: HTMLCanvasElement, fallback: HTMLCanvasElement,
    onZoomChange?: (focus: PreviewFocus) => void,
) {
    let graphics: ReturnType<typeof mountAvatarGl>;
    try { graphics = mountAvatarGl(canvas); } catch { graphics = undefined; }
    let faces: AvatarFace[] | undefined;
    let model: RigMesh[] = [];
    let pose: RigPose = "rest";
    const view = { ...bodyView };
    const target = { ...bodyView };
    let signature: SignatureName | undefined;
    let focus: PreviewFocus = "full";
    const setFocus = (next: PreviewFocus) => {
        if (next === focus) return;
        focus = next;
        onZoomChange?.(next);
    };
    let joints: ReturnType<typeof rigJoints> | undefined;
    let faceCenter = 2.64;
    let projection: LookTexture | undefined;
    let facePreset = 0;
    let dyes: AvatarDyes | undefined;
    let generation = 0;
    let yawVelocity = 0;
    let rafId = 0;
    let lastFrameAt = 0;


    const draw = () => {
        if (graphics) graphics.draw(view, projection, dyes, signature);
        else {
            const ctx = fallback.getContext("2d");
            const texture = projection && readAvatarTexturePixels(projection);
            if (ctx) {
                faces ??= avatarFaces(poseAvatar(model, pose, joints));
                paintFaces(ctx, faces, view, texture && dyes && signature ? { texture, dyes, signature } : undefined);
            }
        }
    };
    const snapToTarget = () => {
        view.yaw = target.yaw;
        view.tilt = target.tilt;
        view.center = target.center;
        view.zoom = target.zoom;
        yawVelocity = 0;
        draw();
    };
    const stepAnimation = (now: number) => {
        rafId = 0;
        const dt = Math.min(.05, Math.max(.001, (now - lastFrameAt) / 1000));
        lastFrameAt = now;
        if (Math.abs(yawVelocity) > .01) {
            target.yaw += yawVelocity * dt;
            yawVelocity *= Math.exp(-dt * 8.5);
        } else {
            yawVelocity = 0;
        }
        const blend = 1 - Math.exp(-dt * 15);
        view.yaw += (target.yaw - view.yaw) * blend;
        view.tilt += (target.tilt - view.tilt) * blend;
        view.center += (target.center - view.center) * blend;
        view.zoom += (target.zoom - view.zoom) * blend;
        draw();
        const settled = Math.abs(target.yaw - view.yaw) < 5e-4 && Math.abs(target.tilt - view.tilt) < 5e-4 &&
            Math.abs(target.center - view.center) < 5e-4 && Math.abs(target.zoom - view.zoom) < 5e-4 &&
            Math.abs(yawVelocity) <= .01;
        if (settled) {
            snapToTarget();
        } else {
            rafId = requestAnimationFrame(stepAnimation);
        }
    };
    const schedule = (instant = false) => {
        if (instant || reducedMotion?.matches || typeof requestAnimationFrame !== "function") {
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            snapToTarget();
            return;
        }
        if (!rafId) {
            lastFrameAt = performance.now();
            rafId = requestAnimationFrame(stepAnimation);
        }
    };
    const poseTilt = () => pose === "poised" ? .02 : pose === "heroic" ? .12 : bodyView.tilt;
    const uploadPose = () => {
        faces = undefined;
        graphics?.upload(poseAvatar(model, pose, joints));
    };
    // The square canvas can extend beyond a tall mirror. Keep both shoes and shoulders in view.
    let aspect = 1;
    function frame(next: Exclude<PreviewFocus, "manual">) {
        setFocus(next);
        yawVelocity = 0;
        const framing = signature ? signatures[signature] : undefined;
        const width = Math.min(1, aspect);
        if (next === "shoes") {
            const zoom = Math.min(2.45, 2.23 * aspect);
            Object.assign(target, { center: .86 / zoom, zoom, tilt: .06 });
        }
        if (next === "face") {
            const zoom = Math.min(framing?.zoom ?? 1.65, 3 * width);
            Object.assign(target, { center: Math.min(faceCenter, 3.27 - .87 / zoom), zoom, tilt: 0 });
        }
        if (next === "torso") Object.assign(target, { center: 2.16, zoom: Math.min(1.36, 1.5 * width), tilt: .015 });
        if (next === "full") Object.assign(target, { center: bodyView.center, zoom: bodyView.zoom, tilt: poseTilt() });
        schedule();
    }
    new ResizeObserver(entries => {
        const { width, height } = entries[0]!.contentRect;
        if (!width || !height) return;
        aspect = width / height;
        if (focus !== "manual") frame(focus);
    }).observe(stage.parentElement!);
    const zoomAt = (factor: number, cursorNormY = 0) => {
        const prevZoom = target.zoom;
        const nextZoom = clamp(prevZoom * factor, MIN_ZOOM, MAX_ZOOM);
        if (Math.abs(nextZoom - prevZoom) < 1e-4) return;
        // Anchor the vertical world point under the cursor while zooming in; ease back toward body center when zooming out.
        if (nextZoom > prevZoom) {
            const worldY = target.center - cursorNormY / prevZoom;
            const shifted = worldY + cursorNormY / nextZoom;
            target.center = clamp(shifted, MIN_CENTER, MAX_CENTER);
        } else {
            const fullRatio = clamp((nextZoom - bodyView.zoom) / (1.2 - bodyView.zoom), 0, 1);
            target.center = clamp(bodyView.center + (target.center - bodyView.center) * fullRatio, MIN_CENTER, MAX_CENTER);
        }
        setFocus("manual");
        target.zoom = nextZoom;
        if (nextZoom <= bodyView.zoom + .12) target.tilt = poseTilt();
        schedule();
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

    const pointers = new Map<number, { x: number; y: number }>();
    let lastMoveAt = 0;
    let pinch: { dist: number; midY: number } | undefined;
    const pinchState = () => {
        const [a, b] = Array.from(pointers.values());
        if (!a || !b) return undefined;
        return { dist: Math.hypot(b.x - a.x, b.y - a.y), midY: (a.y + b.y) / 2 };
    };
    stage.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 && event.pointerType === "mouse") return;
        yawVelocity = 0;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        lastMoveAt = performance.now();
        pinch = pointers.size === 2 ? pinchState() : undefined;
        stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener("pointermove", (event) => {
        const prev = pointers.get(event.pointerId);
        if (!prev) return;
        const dx = event.clientX - prev.x;
        const dy = event.clientY - prev.y;
        prev.x = event.clientX;
        prev.y = event.clientY;
        if (pointers.size === 2) {
            const next = pinchState();
            if (pinch && next && pinch.dist > 8) {
                const rect = stage.getBoundingClientRect();
                const normY = rect.height ? ((next.midY - rect.top) / rect.height) * 2 - 1 : 0;
                zoomAt(next.dist / pinch.dist, normY);
                if (rect.height) {
                    const panY = (next.midY - pinch.midY) * (2 / (rect.height * target.zoom));
                    setFocus("manual");
                    target.center = clamp(target.center + panY, MIN_CENTER, MAX_CENTER);
                    schedule();
                }
            }
            pinch = next;
            return;
        }
        if (pointers.size !== 1) return;
        const now = performance.now();
        const dt = Math.max(.008, (now - lastMoveAt) / 1000);
        lastMoveAt = now;
        const yawDelta = dx * .014;
        target.yaw += yawDelta;
        view.yaw = target.yaw;
        yawVelocity = clamp(yawDelta / dt, -8, 8);
        const rect = stage.getBoundingClientRect();
        if (target.zoom > .78 && rect.height) {
            if (dy) setFocus("manual");
            target.center = clamp(target.center + dy * (2 / (rect.height * target.zoom)), MIN_CENTER, MAX_CENTER);
            view.center = target.center;
        } else {
            target.tilt = clamp(target.tilt + dy * .004, MIN_TILT, MAX_TILT);
            view.tilt = target.tilt;
        }
        draw();
    });
    const endDrag = (event: PointerEvent) => {
        if (!pointers.delete(event.pointerId)) return;
        pinch = pointers.size === 2 ? pinchState() : undefined;
        if (pointers.size === 0 && Math.abs(yawVelocity) > .25 && !reducedMotion?.matches) {
            schedule();
        } else if (pointers.size === 0) {
            yawVelocity = 0;
        }
    };
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const)
        stage.addEventListener(name, endDrag);

    stage.addEventListener("wheel", (event) => {
        event.preventDefault();
        yawVelocity = 0;
        // Two-finger horizontal trackpad swipe rotates the character natively.
        if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.15) {
            target.yaw -= event.deltaX * .0085;
            schedule();
            return;
        }
        const rect = stage.getBoundingClientRect();
        const normY = rect.height ? ((event.clientY - rect.top) / rect.height) * 2 - 1 : 0;
        const delta = clamp(event.deltaY, -140, 140);
        const factor = Math.exp(-delta * (event.ctrlKey ? .012 : .0024));
        zoomAt(factor, normY);
    }, { passive: false });

    stage.addEventListener("dblclick", (event) => {
        yawVelocity = 0;
        if (focus !== "full" && (focus !== "manual" || target.zoom > .95)) {
            frame("full");
            return;
        }
        const rect = stage.getBoundingClientRect();
        const normY = rect.height ? ((event.clientY - rect.top) / rect.height) * 2 - 1 : 0;
        const clickedY = target.center - normY / target.zoom;
        if (clickedY < .62) target.yaw = .82;
        frame(clickedY > 2.65 ? "face" : clickedY < .62 ? "shoes" : "torso");
    });

    stage.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") { target.yaw -= Math.PI / 8; }
        else if (event.key === "ArrowRight") { target.yaw += Math.PI / 8; }
        else if (event.key === "ArrowUp") { target.center = clamp(target.center + .18, MIN_CENTER, MAX_CENTER); }
        else if (event.key === "ArrowDown") { target.center = clamp(target.center - .18, MIN_CENTER, MAX_CENTER); }
        else if (event.key === "+" || event.key === "=") { zoomAt(1.25); event.preventDefault(); return; }
        else if (event.key === "-" || event.key === "_") { zoomAt(1 / 1.25); event.preventDefault(); return; }
        else if (event.key === "0" || event.key === "Home") { target.yaw = 0; frame("full"); event.preventDefault(); return; }
        else return;
        if (event.key === "ArrowUp" || event.key === "ArrowDown") setFocus("manual");
        event.preventDefault();
        schedule();
    });

    return {
        setLook(appearance: number, style: Wardrobe) {
            const id = ++generation;
            const next = signatureFor(appearance, style);
            if (next !== signature || facePreset !== style.facePreset) projection = undefined;
            facePreset = style.facePreset;
            signature = next;
            joints = next && rigJoints(next, style);
            faceCenter = next ? signatures[next]!.center : 2.64;
            faceCenter = fitHeight(style, faceCenter);
            if (focus === "face") frame("face");
            const upload = () => {
                if (generation !== id) return;
                dyes = next ? signatureDyes(next, style) : undefined;
                model = avatarModel(appearance, style);
                uploadPose();
                draw();
            };
            if (next && !hasSignatureMesh(next, style)) {
                // Keep the previous frame visible until the latest request can replace it.
                stage.setAttribute("aria-busy", "true");
                void loadSignatureMesh(next, style).then(upload).catch(console.error).finally(() => {
                    if (generation === id) stage.removeAttribute("aria-busy");
                });
            } else {
                stage.removeAttribute("aria-busy");
                upload();
            }
            if (next && !projection) {
                void loadLookTexture(next, style).then((image) => {
                    if (id !== generation || !image) return;
                    projection = image;
                    graphics?.setProjection(image);
                    draw();
                });
            }
        },
        turn(angle: number) {
            yawVelocity = 0;
            target.yaw += angle;
            schedule();
        },
        frame(next: Exclude<PreviewFocus, "manual">) {
            if (next === "shoes") target.yaw = .82;
            frame(next);
        },
        showFront(back = false) {
            yawVelocity = 0;
            const delta = (back ? Math.PI : 0) - target.yaw;
            target.yaw += Math.atan2(Math.sin(delta), Math.cos(delta));
            schedule();
        },
        zoomBy(factor: number) {
            yawVelocity = 0;
            zoomAt(factor, target.zoom <= .7 ? -.28 : 0);
        },
        setPose(next: "calm" | "poised" | "heroic") {
            pose = next === "calm" ? "rest" : next;
            uploadPose();
            if (focus === "full") target.tilt = poseTilt();
            schedule();
        },
    };
}

export { paintAvatarModelSprite } from "./avatar-sprites";
export { paintAvatarPortrait } from "./avatar-portraits";
