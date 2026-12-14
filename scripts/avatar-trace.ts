import type { Page } from "@playwright/test";
import { join } from "node:path";
import { holdUntil, waitForTile } from "../e2e/map-route";
import type { lookFields } from "../src/domain/characters";
import { SPAWN_TILES, Zone } from "../src/domain/map";
import type { ValleyPosition } from "../src/domain/valley-map";
import type { SpriteJob, SpriteReply } from "../src/client/render/avatar/avatar-bake";
import { stepHeading } from "../src/client/render/scene/heading";

const [x, z] = SPAWN_TILES[0];
const spawn = { zone: Zone.Farm, x, z };
const route = { zone: spawn.zone, x, z: z + 2 };
export const heading = stepHeading(x, z, route.x, route.z);
const strides = [
    { name: "walk", pose: "walk", keys: ["ArrowDown"] },
    { name: "sprint", pose: "run", keys: ["Shift", "ArrowDown"] },
] as const;
type Target = { pose: "rest" | typeof strides[number]["pose"]; tile: string };
const tileKey = ({ zone, x, z }: ValleyPosition) => `${zone}:${x}:${z}`;
type Bake = { key: string; pose: SpriteJob["pose"]; heading: SpriteJob["direction"]; contacts: boolean };
type Frame = Bake & { tile: string; cssSize: number[]; bitmapSize: number[]; banded: boolean; png: string };
type Probe = {
    target?: Target;
    frame?: Frame;
    replies: Bake[];
    draws: Record<string, number>;
};

declare global {
    interface Window { avatarReview: Probe }
}

// Runs in the fresh page only. Tag the transferred object, not just its job or cache key.
export function observeAvatar({ appearance, style, look, fields, heading }: {
    appearance: number; style: SpriteJob["style"]; look: string; fields: typeof lookFields;
    heading: SpriteJob["direction"];
}) {
    const probe: Probe = { replies: [], draws: {} };
    window.avatarReview = probe;
    const bitmaps = new WeakMap<ImageBitmap, Bake>();
    const NativeWorker = Worker;
    window.Worker = class extends NativeWorker {
        #jobs = new Map<string, SpriteJob>();
        constructor(url: string | URL, options?: WorkerOptions) {
            super(url, options);
            this.addEventListener("message", (event: MessageEvent<SpriteReply>) => {
                const { key, bitmap, contacts } = event.data;
                const job = this.#jobs.get(key);
                if (!job) return;
                this.#jobs.delete(key);
                if (!bitmap) return;
                const bake = { key, pose: job.pose, heading: job.direction, contacts: Boolean(contacts) };
                probe.replies.push(bake);
                bitmaps.set(bitmap, bake);
            });
        }
        postMessage(message: unknown, ...args: unknown[]) {
            const job = message as Partial<SpriteJob> | undefined;
            if (job?.appearance === appearance && job.look === look &&
                job.pose && job.key === `${look}:${job.direction}:${job.pose}` &&
                fields.every(field => job.style?.[field] === style[field])) {
                this.#jobs.set(job.key, job as SpriteJob);
            }
            Reflect.apply(NativeWorker.prototype.postMessage, this, [message, ...args]);
        }
    };

    const nativeDraw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(this: CanvasRenderingContext2D, image: CanvasImageSource, ...args: number[]) {
        Reflect.apply(nativeDraw, this, [image, ...args]);
        // Count a banded pose once, on its first source slice.
        const banded = args.length === 8 && args[0] === 0 && args[1] === 0;
        if (this.canvas.id !== "farm-scene" || this.canvas.hidden || !(image instanceof ImageBitmap) ||
            (!banded && args.length !== 4) || !(args.at(-2)! > 0 && args.at(-1)! > 0) || !image.width || !image.height) return;
        const bake = bitmaps.get(image);
        if (!bake) return;
        probe.draws[bake.pose] = (probe.draws[bake.pose] ?? 0) + 1;
        const target = probe.target;
        if (!target || probe.frame) return;
        const tile = document.querySelector<HTMLElement>("#place-name")?.dataset.tile;
        const matches = target.pose === "rest" ? bake.pose === "rest" :
            bake.pose.startsWith(`${target.pose}-`) && bake.contacts && bake.heading === heading;
        if (!matches || tile !== target.tile) return;
        const canvas = this.canvas;
        // Read after the rest of this scene draw, before another animation frame can change the pose.
        queueMicrotask(() => {
            if (probe.frame) return;
            probe.frame = {
                ...bake, tile, banded, cssSize: [canvas.clientWidth, canvas.clientHeight],
                bitmapSize: [canvas.width, canvas.height], png: canvas.toDataURL("image/png").split(",")[1]!,
            };
        });
    } as typeof nativeDraw;
}

async function armCapture(page: Page, target: Target) {
    await page.evaluate(target => {
        window.avatarReview.frame = undefined;
        window.avatarReview.target = target;
    }, target);
}

async function writeCapture(page: Page, dir: string, phase: string) {
    const { png, ...evidence } = await page.evaluate(() => window.avatarReview.frame!);
    await Bun.write(join(dir, `story-${phase}.png`), Buffer.from(png, "base64"));
    return { phase, ...evidence };
}

/** Collect verified stills and optionally film the warmed cycles in both directions. */
export async function captureStory(page: Page, dir: string, motion: boolean) {
    // Arm rest before entering so we can sample the first matching frame even if the scene goes idle.
    await armCapture(page, { pose: "rest", tile: tileKey(spawn) });
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await waitForTile(page, spawn, 8000);
    await page.waitForFunction(() => window.avatarReview.frame !== undefined, undefined, { timeout: 8000 });
    const captures = [await writeCapture(page, dir, "rest")];
    for (const stride of strides) {
        for (let attempt = 1; ; attempt++) {
            await armCapture(page, { pose: stride.pose, tile: tileKey(route) });
            // Retry a missed draw: the cache may still be baking the gait on its first pass.
            try {
                for (const key of stride.keys) await page.keyboard.down(key);
                await waitForTile(page, route, 5000);
                await page.waitForFunction(() => window.avatarReview.frame !== undefined, undefined, { timeout: 500 });
                break;
            } catch (error) {
                if (!(error instanceof Error && error.name === "TimeoutError") || attempt === 3) {
                    throw new Error(`No verified ${stride.name} capture`, { cause: error });
                }
            } finally {
                for (const key of [...stride.keys].reverse()) await page.keyboard.up(key);
            }
            await holdUntil(page, "ArrowUp", spawn);
        }
        captures.push(await writeCapture(page, dir, stride.name));
        if (stride !== strides.at(-1)) await holdUntil(page, "ArrowUp", spawn);
    }
    if (motion) {
        // Film warmed cycles in both directions after verifying the first draws.
        await holdUntil(page, "ArrowUp", spawn);
        for (const { pose } of strides) {
            if (pose === "run") await page.keyboard.down("Shift");
            for (let pass = 0; pass < 2; pass++) {
                await holdUntil(page, "ArrowDown", route);
                await holdUntil(page, "ArrowUp", spawn);
            }
            if (pose === "run") await page.keyboard.up("Shift");
        }
    }
    return captures;
}
