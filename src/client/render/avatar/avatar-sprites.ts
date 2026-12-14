import type { Wardrobe } from "../../../domain/characters";
import { signatureFor, spriteFrame } from "./avatar-signatures";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth, type SpriteContacts, type SpriteJob, type SpriteReply } from "./avatar-bake";
import { loadAvatarTexture, readAvatarTexturePixels } from "./avatar-projection";
import { gaitFrame, gaitFrames, gaitPose } from "./avatar-gait";
import { paintAvatarStandIn } from "./avatar-stand-in";
import { avatarSpriteBox, paintStrideSprite, type AvatarSpriteSink, type Stride } from "./avatar-stride-sprite";
import { headings, type Heading } from "../scene/heading";
import { drawingCanvas } from "../canvas";

type Sprite = HTMLCanvasElement | ImageBitmap;
type SpriteEntry = { image: Sprite; contacts?: SpriteContacts };
export type { AvatarSpriteSink } from "./avatar-stride-sprite";
type SpriteRequest = { job: SpriteJob; ready?: () => void };
const sprites = new Map<string, SpriteEntry>();
const queue: SpriteRequest[] = [];
const requested = new Map<string, SpriteRequest>();
const failed = new Map<string, number>();
let worker: Worker | undefined;
let workerUnavailable = false;
let active: SpriteRequest | undefined;

function remember(key: string, sprite: SpriteEntry) {
    if (sprites.size >= 96) {
        const oldest = sprites.keys().next().value!;
        const removed = sprites.get(oldest)?.image;
        if (removed && "close" in removed) removed.close();
        sprites.delete(oldest);
    }
    sprites.set(key, sprite);
}

function complete(sprite?: SpriteEntry) {
    if (!active) return;
    const { job, ready } = active;
    active = undefined;
    requested.delete(job.key);
    if (sprite) remember(job.key, sprite);
    else {
        if (failed.size >= 32) failed.delete(failed.keys().next().value!);
        failed.set(job.key, performance.now());
    }
    ready?.();
    runNext();
}

function disableWorker() {
    worker?.terminate();
    worker = undefined;
    workerUnavailable = true;
    if (active) {
        queue.unshift(active);
        active = undefined;
    }
    // Never run speculative raster jobs on the main thread.
    for (let i = queue.length - 1; i >= 0; i--) {
        if (!queue[i]!.ready) requested.delete(queue.splice(i, 1)[0]!.job.key);
    }
}

function getWorker() {
    if (workerUnavailable || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return;
    if (worker) return worker;
    try {
        worker = new Worker(new URL("./avatar-bake.worker.ts", import.meta.url), { type: "module" });
        worker.addEventListener("message", ({ data }: MessageEvent<SpriteReply>) => {
            if (active?.job.key === data.key) complete(data.bitmap && { image: data.bitmap, contacts: data.contacts });
            else data.bitmap?.close();
        });
        const fallback = () => {
            disableWorker();
            runNext();
        };
        worker.addEventListener("error", fallback);
        worker.addEventListener("messageerror", fallback);
        return worker;
    } catch {
        disableWorker();
    }
}

function runNext() {
    if (active) return;
    const request = queue.shift();
    if (!request) return;
    const background = getWorker();
    if (!background && !request.ready) {
        requested.delete(request.job.key);
        runNext();
        return;
    }
    active = request;
    if (background) {
        try {
            background.postMessage(request.job);
        } catch {
            disableWorker();
            runNext();
        }
        return;
    }
    const bake = () => {
        const scale = request.job.scale ?? 1;
        const { canvas: sprite, context } = drawingCanvas(spriteWidth * scale, spriteHeight * scale);
        void bakeAvatarSprite(context, request.job, async (name) => {
            const image = await loadAvatarTexture(name);
            return image && readAvatarTexturePixels(image);
        }).then((contacts) => complete({ image: sprite, contacts })).catch(() => complete());
    };
    if ("requestIdleCallback" in window) requestIdleCallback(bake, { timeout: 180 });
    else setTimeout(bake, 60);
}

function priority({ job, ready }: SpriteRequest) {
    return !ready ? 0 : job.pose === "rest" ? 2 : 1;
}

function requestSprite(job: SpriteJob, ready?: () => void) {
    if (sprites.has(job.key) || performance.now() - (failed.get(job.key) ?? -Infinity) < 2000) return;
    const existing = requested.get(job.key);
    if (existing) {
        if (!ready || existing.ready) return;
        existing.ready = ready;
        if (existing === active) return;
        queue.splice(queue.indexOf(existing), 1);
    }
    const request = existing ?? { job, ready };
    const rank = priority(request);
    if (queue.length >= 8) {
        const tail = queue.at(-1)!;
        if (rank <= priority(tail)) return;
        requested.delete(queue.pop()!.job.key);
    }
    requested.set(job.key, request);
    const later = queue.findIndex((entry) => priority(entry) < rank);
    if (later >= 0) queue.splice(later, 0, request);
    else queue.push(request);
    runNext();
}

/** Queue the equipped look's rest facings once, without repainting unused headings. */
export function warmAvatarFacings(appearance: number, style: Wardrobe, heading: Heading) {
    if (workerUnavailable || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return;
    const look = spriteLook(appearance, style);
    if (look === warmedLook) return;
    warmedLook = look;
    for (let i = queue.length - 1; i >= 0; i--) {
        const request = queue[i]!;
        if (!request.ready && request.job.look !== look) requested.delete(queue.splice(i, 1)[0]!.job.key);
    }
    for (const direction of [heading, ...headings.filter((direction) => direction !== heading)]) {
        requestSprite({ key: `${look}:${direction}:rest`, look, appearance, style, direction, pose: "rest" });
    }
}

let warmedLook: string | undefined;

function readSprite(key: string) {
    const sprite = sprites.get(key);
    if (sprite) {
        sprites.delete(key);
        sprites.set(key, sprite);
    }
    return sprite;
}

export function paintAvatarModelSprite(
    ctx: CanvasRenderingContext2D, appearance: number, style: Wardrobe,
    x: number, y: number, size: number, direction: Heading, onReady: () => void,
    stride?: Stride, emit?: AvatarSpriteSink, hiRes = false,
) {
    const look = spriteLook(appearance, style);
    const key = `${look}:${direction}:rest`;
    let rest = readSprite(key);
    if (hiRes) {
        const hiKey = `${key}@2x`;
        const hiRest = readSprite(hiKey);
        if (hiRest) rest = hiRest;
        else if (!workerUnavailable && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
            requestSprite({ key: hiKey, look, appearance, style, direction, pose: "rest", scale: 2 }, onReady);
        }
    }
    if (!rest) {
        requestSprite({ key, look, appearance, style, direction, pose: "rest" }, onReady);
        paintAvatarStandIn(ctx, appearance, style, x, y, size, direction);
        return false;
    }

    const posed = stride && paintReadyStride(look, appearance, style, direction, stride, onReady, hiRes);
    const { padding } = spriteFrame(signatureFor(appearance, style) ?? "rowan");
    paintStrideSprite(ctx, (posed ?? rest).image, avatarSpriteBox(x, y, size, padding), direction, stride, posed?.contacts, emit);
    return true;
}

function paintReadyStride(
    look: string, appearance: number, style: Wardrobe, direction: Heading,
    { gait, phase, prefetch }: Stride, ready: () => void, hiRes = false,
) {
    const frameCount = gaitFrames.length;
    const supportStart = phase < .5 ? 0 : frameCount / 2;
    const supportEnd = supportStart + frameCount / 2;
    const sampledFrame = gaitFrame(phase);
    const frame = sampledFrame < supportStart ? sampledFrame + frameCount : sampledFrame;
    const job = (sample: number, scale: 1 | 2 = 1): SpriteJob => {
        const pose = gaitPose(gait, gaitFrames[sample % frameCount]!);
        const suffix = scale === 2 ? "@2x" : "";
        return { key: `${look}:${direction}:${pose}${suffix}`, look, appearance, style, direction, pose, scale };
    };
    const scale: 1 | 2 = hiRes ? 2 : 1;
    const target = job(frame, scale);
    const exact = readSprite(target.key);
    const fallback = (sample: number) => hiRes ? readSprite(job(sample).key) : undefined;
    const adjacent = (sample: number) => readSprite(job(sample, scale).key) ?? fallback(sample);
    if (!workerUnavailable && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
        if (!exact) requestSprite(target, ready);
        if (prefetch) requestSprite(job(frame + 1, scale));
    }
    // Both feet touch at the support boundaries. Beyond them the active heel lifts.
    return exact ?? fallback(frame) ?? (frame > supportStart ? adjacent(frame - 1) : undefined) ??
        (frame < supportEnd ? adjacent(frame + 1) : undefined);
}
