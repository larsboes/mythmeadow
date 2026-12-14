import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { mkdir, mkdtemp, rename } from "node:fs/promises";
import { join } from "node:path";
import { startFarmServer } from "../e2e/farm-server";
import { holdUntil, waitForTile } from "../e2e/map-route";
import {
    characters, chooseWardrobeItem, collectionName, collectionWardrobe, defaultWardrobe, styleCollections,
    lookFields, lookOptions, type StyleCollection, type Wardrobe,
} from "../src/domain/characters";
import { SPAWN_TILES, Zone } from "../src/domain/map";
import type { ValleyPosition } from "../src/domain/valley-map";
import { spriteLook, type SpriteJob, type SpriteReply } from "../src/client/render/avatar/avatar-bake";
import { avatarTextureUrl } from "../src/client/render/avatar/avatar-projection";
import { signatureFor } from "../src/client/render/avatar/avatar-signatures";
import { stepHeading } from "../src/client/render/scene/heading";
import { steps } from "../src/domain/tailoring";
import { studioGroups } from "../src/client/views/studio";
import { WARDROBE_SECTIONS } from "../src/client/views/wardrobe-panels";

const output = "avatar-review";
const [x, z] = SPAWN_TILES[0];
const spawn = { zone: Zone.Farm, x, z };
const route = { zone: spawn.zone, x, z: z + 2 };
const heading = stepHeading(x, z, route.x, route.z);
const views = [[0, "front"], [1, "three-quarter"], [2, "right"], [4, "back"], [6, "left"]] as const;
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
function observeAvatar({ appearance, style, look, fields, heading }: {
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

async function captureStory(page: Page, dir: string) {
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
    return captures;
}

type WardrobeEdit = readonly [keyof Wardrobe, number];
type ReviewLook = { appearance: number; preset?: StyleCollection; edits?: readonly WardrobeEdit[] };
const characterName = (appearance: number) => characters[appearance]!.name.toLowerCase();
const label = ({ appearance, preset, edits }: ReviewLook) =>
    `${characterName(appearance)}-${preset?.id ?? "default"}${edits?.length ? "-mixed" : ""}`;

function wardrobeEdit(value: string): WardrobeEdit {
    const [key, index, extra] = value.split("=");
    const field = lookFields.find(field => field === key);
    const choice = Number(index);
    if (!field || extra !== undefined || !/^\d+$/.test(index ?? "") || choice >= lookOptions[field].length) {
        throw new Error(`Unknown wardrobe field or index: ${value}`);
    }
    return [field, choice];
}

async function applyEdits(page: Page, edits: readonly WardrobeEdit[]) {
    for (const [field, index] of edits) {
        const section = WARDROBE_SECTIONS.find(section => section.fields.some(([slot]) => slot === field));
        await page.locator("#wardrobe-tabs").getByRole("button", { name: section?.name ?? "Studio", exact: true }).click();
        if (!section) {
            const group = studioGroups.find(group => group.fields.some(([slot]) => slot === field))!;
            await page.locator(".fit-studio").getByRole("button", { name: group.name, exact: true }).click();
        }
        const control = page.locator(`#style-${field}`);
        if (lookOptions[field] === steps) await control.fill(String(steps[index]));
        else await control.selectOption(String(index));
    }
}

async function reviewLook(browser: Browser, origin: string, dir: string, choice: ReviewLook) {
    const { appearance, preset, edits = [] } = choice;
    const character = characterName(appearance);
    const lookId = preset?.id;
    const style = preset ? collectionWardrobe(preset, appearance) : { ...defaultWardrobe };
    for (const [field, index] of edits) chooseWardrobeItem(style, field, index);
    const look = spriteLook(appearance, style);
    const signature = signatureFor(appearance, style)!;
    const viewport = { width: 1440, height: 960 };
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2,
        recordVideo: motion ? { dir, size: viewport } : undefined });
    console.log(`Captures: ${dir}/`);
    try {
        page.setDefaultTimeout(8000);
        const faults: string[] = [];
        page.on("pageerror", fault => faults.push(fault.message));
        await page.addInitScript(observeAvatar, { appearance, style, look, fields: lookFields, heading });
        const url = new URL(origin);
        url.searchParams.set("character", character);
        url.searchParams.set("solo", "1");
        // The probe witnesses drawImage on the scene canvas, not uploads to the GPU atlas.
        url.searchParams.set("renderer", "canvas");
        if (lookId) url.searchParams.set("look", lookId);
        const meshChunk = new RegExp(`/${signature}-[\\w-]{8}\\.js$`);
        const urlForTexture = await avatarTextureUrl(signature);
        const texturePattern = urlForTexture && new RegExp(`/${urlForTexture.split("/").at(-1)!.replace(".", "(?:-[^/]+)?\\.")}$`);
        const [mesh, texture] = await Promise.all([
            page.waitForResponse(response => response.ok() && meshChunk.test(response.url())),
            texturePattern && page.waitForResponse(response => response.ok() && texturePattern.test(response.url())),
            (async () => {
                await page.goto(url.href);
                await page.getByRole("button", { name: /^Enter the Valley/ }).click();
                await applyEdits(page, edits);
                const zoom = page.locator("#face-zoom");
                if (await zoom.getAttribute("aria-pressed") === "true") await zoom.click();
            })(),
        ]);
        if (texture) await texture.finished();
        const stage = page.locator("#turntable");
        await expect(stage).toHaveAttribute("aria-label", `${characters[appearance]!.name} in your chosen wardrobe`);
        await expect(stage).not.toHaveAttribute("aria-busy", "true");
        if (preset && !edits.length) {
            await expect(page.locator("#style-collections").getByRole("button", {
                name: collectionName(preset, appearance), exact: true, pressed: true, includeHidden: true,
            })).toHaveCount(1);
        }
        // Snap each turn to its target. Otherwise the screenshot can catch the eased camera mid-turn.
        await page.emulateMedia({ reducedMotion: "reduce" });
        const preview = stage.locator("canvas:visible");
        await expect(preview).toBeVisible();
        const renderer = await preview.getAttribute("id");
        await page.locator("#show-front").click();
        let turn = 0;
        for (const [eighths, view] of views) {
            for (; turn < eighths; turn++) await page.locator("#turn-right").click();
            await preview.screenshot({ path: join(dir, `dressing-${view}.png`) });
        }
        if (motion) {
            await page.locator("#show-front").click();
            await page.locator("#face-zoom").click();
            await preview.screenshot({ path: join(dir, "portrait.png") });
            // A fringe or eyelid can hide a defect on one side. Keep the same zoom for both.
            for (const side of ["right", "left"]) {
                for (const angle of ["three-quarter", "profile"]) {
                    await page.locator(`#turn-${side}`).click();
                    await preview.screenshot({ path: join(dir, `portrait-${side}-${angle}.png`) });
                }
                await page.locator("#show-front").click();
            }
            await page.locator("#face-zoom").click();
        }
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const captures = await captureStory(page, dir);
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
        const { replies, draws } = await page.evaluate(() => ({
            replies: window.avatarReview.replies, draws: window.avatarReview.draws,
        }));
        await Bun.write(join(dir, "evidence.json"), JSON.stringify({
            character, appearance, preset: lookId ?? "default", edits, style, look, signature, renderer, sceneRenderer: "canvas",
            mesh: new URL(mesh.url()).pathname, texture: texture ? new URL(texture.url()).pathname : null,
            faults, captures, replies, draws,
        }, null, 2));
        expect(faults).toEqual([]);
        console.log(`Dressing: ${signature} via #${renderer}; ${views.length} views`);
        for (const { phase, pose, cssSize, bitmapSize, banded } of captures) {
            console.log(`Storybook (Canvas) ${phase}: ${pose} captured (${draws[pose]} matching scene draws${banded ? ", banded" : ""}), ` +
                `${cssSize.join("×")} CSS, ${bitmapSize.join("×")} backing`);
        }
    } finally {
        const video = page.video();
        await page.context().close();
        if (video) await rename(await video.path(), join(dir, "motion.webm"));
    }
}

const args = process.argv.slice(2);
const motion = args[0] === "--motion";
if (motion) args.shift();
const set = args.indexOf("--set");
const [first, second, ...extra] = set < 0 ? args : args.slice(0, set);
const edits = set < 0 ? [] : args.slice(set + 1).map(wardrobeEdit);
const catalogue = first === "--catalog";
const character = (catalogue ? second : first)?.toLowerCase();
const appearance = characters.findIndex((_, index) => characterName(index) === character);
const preset = catalogue ? undefined : styleCollections.find(({ id }) => id === second);
if (extra.length || (motion && catalogue) || (set >= 0 && (catalogue || !edits.length)) ||
    (character !== undefined && appearance < 0) || (!catalogue && (!character || (second && !preset)))) {
    console.error(`Usage: bun run review:avatar [--motion] <character> [preset-id] [--set field=index ...]\n` +
        `       bun run review:avatar --catalog [character]\n` +
        `Characters: ${characters.map((_, index) => characterName(index)).join(", ")}\n` +
        `Presets (omit for default): ${styleCollections.map(({ id }) => id).join(", ")}`);
    process.exit(1);
}
const selected = appearance >= 0 ? [appearance] : characters.map((_, index) => index);
const choices: ReviewLook[] = catalogue
    ? selected.flatMap(appearance => [undefined, ...styleCollections].map(preset => ({ appearance, preset })))
    : [{ appearance, preset, edits }];
const browser = await chromium.launch();
try {
    const farm = await startFarmServer();
    try {
        await mkdir(output, { recursive: true });
        const root = await mkdtemp(join(output, `${catalogue ? `catalog${character ? `-${character}` : ""}` : label(choices[0]!)}-`));
        const failures: string[] = [];
        for (const choice of choices) {
            const dir = catalogue ? join(root, label(choice)) : root;
            if (catalogue) await mkdir(dir);
            try {
                await reviewLook(browser, farm.url, dir, choice);
            } catch (error) {
                if (!catalogue) throw error;
                const failure = `${label(choice)}: ${String(error)}`;
                failures.push(failure);
                console.error(failure);
            }
        }
        if (catalogue) {
            console.log(`${choices.length - failures.length}/${choices.length} looks captured at ${root}/`);
            await Bun.write(join(root, "summary.json"), JSON.stringify({ looks: choices.length, failures }, null, 2));
            if (failures.length) process.exitCode = 1;
        }
    } finally { await farm.close(); }
} finally { await browser.close(); }
