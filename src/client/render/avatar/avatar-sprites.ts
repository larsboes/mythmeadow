import type { Wardrobe } from "../../../domain/characters";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth, type SpriteJob, type SpriteReply } from "./avatar-bake";
import { loadAvatarProjection, readProjectionPixels } from "./avatar-projection";
import { gaitFrames, gaitPose, type Gait } from "./avatar-gait";
import type { RigPose } from "./avatar-rig";
import { paintAvatarStandIn } from "./avatar-stand-in";
import { headings, type Heading } from "../scene/heading";

const chooserSheet = new URL("../../../../art/characters/ui/chooser-portraits.webp", import.meta.url).href;
let portraits: Promise<HTMLImageElement> | undefined;

function sharpenPortrait(ctx: CanvasRenderingContext2D, width: number, height: number) {
    const image = ctx.getImageData(0, 0, width, height);
    const { data } = image;
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const idx = (y * width + x) * 4;
            if (copy[idx + 3]! < 16) continue;
            for (let c = 0; c < 3; c++) {
                const center = copy[idx + c]!;
                const blur = (copy[idx - 4 + c]! + copy[idx + 4 + c]! +
                    copy[idx - width * 4 + c]! + copy[idx + width * 4 + c]!) * .25;
                data[idx + c] = Math.max(0, Math.min(255, center + (center - blur) * .35));
            }
        }
    }
    ctx.putImageData(image, 0, 0);
}

export function paintAvatarPortrait(ctx: CanvasRenderingContext2D, appearance: number) {
    portraits ??= new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = chooserSheet;
    });
    void portraits.then((image) => {
        const { width, height } = ctx.canvas;
        ctx.clearRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, appearance * 100, 0, 100, 90, 0, 0, width, height);
        sharpenPortrait(ctx, width, height);
    }).catch(() => { portraits = undefined; });
}

type Sprite = HTMLCanvasElement | ImageBitmap;
export type AvatarSpriteSink = (sprite: Sprite, x: number, y: number, width: number, height: number, alpha: number) => void;
type SpriteRequest = { job: SpriteJob; ready?: () => void };
const sprites = new Map<string, Sprite>();
const queue: SpriteRequest[] = [];
const requested = new Map<string, SpriteRequest>();
const failed = new Map<string, number>();
let worker: Worker | undefined;
let workerUnavailable = false;
let active: SpriteRequest | undefined;

function remember(key: string, sprite: Sprite) {
    if (sprites.size >= 96) {
        const oldest = sprites.keys().next().value!;
        const removed = sprites.get(oldest);
        if (removed && "close" in removed) removed.close();
        sprites.delete(oldest);
    }
    sprites.set(key, sprite);
}

function complete(sprite?: Sprite) {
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
            if (active?.job.key === data.key) complete(data.bitmap);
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
        const sprite = document.createElement("canvas");
        sprite.width = spriteWidth;
        sprite.height = spriteHeight;
        const context = sprite.getContext("2d")!;
        void bakeAvatarSprite(context, request.job, async (name) => {
            const image = await loadAvatarProjection(name);
            return image ? readProjectionPixels(image) : undefined;
        }).then(() => complete(sprite)).catch(() => complete());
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
    stride?: { gait: Gait; frame: typeof gaitFrames[number]; prefetch: boolean }, emit?: AvatarSpriteSink,
) {
    const look = spriteLook(appearance, style);
    const key = `${look}:${direction}:rest`;
    const rest = readSprite(key);
    if (!rest) {
        requestSprite({ key, look, appearance, style, direction, pose: "rest" }, onReady);
        paintAvatarStandIn(ctx, appearance, style, x, y, size, direction);
        return false;
    }

    const left = x - size * .47;
    const top = y - size * .88;
    const posed = stride && paintReadyStride(look, appearance, style, direction, stride, onReady);
    if (emit) emit(posed || rest, left, top, size * .94, size, 1);
    else ctx.drawImage(posed || rest, left, top, size * .94, size);
    return true;
}

function paintReadyStride(
    look: string, appearance: number, style: Wardrobe, direction: Heading,
    { gait, frame, prefetch }: { gait: Gait; frame: typeof gaitFrames[number]; prefetch: boolean }, ready: () => void,
) {
    const job = (offset: number): SpriteJob => {
        const pose: RigPose = gaitPose(gait, gaitFrames[(frame + offset + gaitFrames.length) % gaitFrames.length]!);
        return { key: `${look}:${direction}:${pose}`, look, appearance, style, direction, pose };
    };
    const target = job(0);
    const exact = readSprite(target.key);
    if (!workerUnavailable && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
        if (!exact) requestSprite(target, ready);
        if (prefetch) requestSprite(job(1));
    }
    // A nearby sample is a single silhouette. Blending two poses gives the avatar extra feet.
    return exact ?? readSprite(job(-1).key) ?? readSprite(job(1).key);
}
