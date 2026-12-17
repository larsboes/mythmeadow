import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { browserLaunch } from "../e2e/browser-launch";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { startFarmServer } from "../e2e/farm-server";
import { captureStory, heading, observeAvatar } from "./avatar-trace";
import {
    characters, chooseWardrobeItem, collectionName, collectionWardrobe,
    lookFields, lookOptions, type StyleCollection, type Wardrobe,
} from "../src/domain/characters";
import { chooseHairstyle, signatureWardrobe } from "../src/client/render/avatar/avatar-cast";
import { spriteLook } from "../src/client/render/avatar/avatar-bake";
import { avatarTextureUrl } from "../src/client/render/avatar/avatar-projection";
import { signatureFor } from "../src/client/render/avatar/avatar-signatures";
import { steps } from "../src/domain/tailoring";
import { studioGroups } from "../src/client/views/studio";
import { WARDROBE_SECTIONS } from "../src/client/views/wardrobe-panels";

const views = [[0, "front"], [1, "three-quarter"], [2, "right"], [4, "back"], [6, "left"]] as const;

type WardrobeEdit = readonly [keyof Wardrobe, number];
/** A card or Studio click with its expected fresh draft, or a collection with individual edits. */
export type ReviewLook = {
    appearance: number;
    preset?: StyleCollection;
    edits?: readonly WardrobeEdit[];
    select?: { source: "card" | "studio"; label: string; style: Wardrobe };
};
export const characterName = (appearance: number) => characters[appearance]!.name.toLowerCase();
/** Parse the saved index, not the slider's signed position. */
export function wardrobeEdit(value: string): WardrobeEdit {
    const [key, index, extra] = value.split("=");
    const field = lookFields.find(field => field === key);
    const choice = Number(index);
    if (!field || field === "independentHair" || field === "independentShoes" || extra !== undefined || !/^\d+$/.test(index ?? "") || choice >= lookOptions[field].length) {
        throw new Error(`Unknown wardrobe field or index: ${value}`);
    }
    return [field, choice];
}

async function applyEdits(page: Page, edits: readonly WardrobeEdit[]) {
    for (const [field, index] of edits) {
        if (field === "facePreset") {
            await page.locator("#wardrobe-tabs").getByRole("button", { name: "Face", exact: true }).click();
            await page.getByRole("group", { name: "Face preset" }).getByRole("button", { name: lookOptions.facePreset[index], exact: true }).click();
            continue;
        }
        if (field === "fabricVariant") {
            await page.locator("#wardrobe-tabs").getByRole("button", { name: "Looks", exact: true }).click();
            await page.getByRole("group", { name: "Fabric variants" }).locator(`button[value="${index}"]`).click();
            continue;
        }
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

/** Capture only after the requested mesh and texture load, then witness the corresponding pose draws. */
async function reviewLook(browser: Browser, origin: string, dir: string, choice: ReviewLook, motion: boolean) {
    const { appearance, preset, edits = [] } = choice;
    const character = characterName(appearance);
    const lookId = preset?.id;
    const style = choice.select ? { ...choice.select.style } : preset ? collectionWardrobe(preset, appearance) : signatureWardrobe(appearance);
    for (const [field, index] of edits) {
        if (field === "hairStyle") chooseHairstyle(appearance, style, index);
        else chooseWardrobeItem(style, field, index);
    }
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
        // Vite can serve identical UV sheets under another outfit's filename. Verify the actual payload.
        const expectedTexture = urlForTexture && await Bun.file(new URL(urlForTexture)).bytes();
        const [mesh, texture] = await Promise.all([
            page.waitForResponse(response => response.ok() && meshChunk.test(response.url())),
            expectedTexture && page.waitForResponse(async response =>
                response.ok() && response.url().endsWith(".webp") && (await response.body()).equals(expectedTexture)),
            (async () => {
                await page.goto(url.href);
                await page.getByRole("button", { name: /^Enter the Valley/ }).click();
                if (choice.select) {
                    const { source, label } = choice.select;
                    if (source === "studio") {
                        await page.locator("#wardrobe-tabs").getByRole("button", { name: "Studio", exact: true }).click();
                    }
                    const button = source === "card"
                        ? page.getByRole("group", { name: "Outfits", exact: true }).locator("button").filter({ has: page.getByText(label, { exact: true }) })
                        : page.locator(".fit-studio").getByRole("button", { name: label, exact: true });
                    await button.click();
                    await expect(button).toHaveAttribute("aria-pressed", "true");
                }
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
        await page.locator("#camera-toggle").click();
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
        const captures = await captureStory(page, dir, motion);
        const { replies, draws } = await page.evaluate(() => ({
            replies: window.avatarReview.replies, draws: window.avatarReview.draws,
        }));
        await Bun.write(join(dir, "evidence.json"), JSON.stringify({
            character, appearance, preset: choice.select?.label ?? lookId ?? "default", edits, style, look, signature, renderer, sceneRenderer: "canvas",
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

type Capture = (dir: string, choice: ReviewLook, motion: boolean) => Promise<void>;

/** Share a disposable production server and browser. Each look still gets a fresh context. */
export async function withReview(run: (capture: Capture) => Promise<void>) {
    const browser = await chromium.launch(browserLaunch.software);
    try {
        const farm = await startFarmServer();
        try {
            await run((dir, choice, motion) => reviewLook(browser, farm.url, dir, choice, motion));
        } finally { await farm.close(); }
    } finally { await browser.close(); }
}
