import type { Page } from "@playwright/test";
import { expect, test, throttlePage } from "./browser-test";
import { saveHomestead } from "../src/domain/homestead-save";
import { legendaryBits, legendaryVenues } from "../src/domain/legendary";
import { levelFor, TRAINING_XP_CAP } from "../src/domain/creature-roster";
import { regionLandmarks, SPAWN_TILES, Zone } from "../src/domain/map";
import { species } from "../src/domain/species";
import { Stage } from "../src/domain/story";
import { districts, surroundingDistricts } from "../src/domain/valley-map";
import { speciesId } from "../src/tests/fixtures/breeding";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";
import { reachDistrict, selectDistrict, waitForScenery, waitForTile } from "./map-route";

/** A farm that has seen every landmark, so the map offers Fast travel. */
const homestead = saveHomestead({ garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 2 ** regionLandmarks.length - 1, collectedForage: 0,
    market: 0, ferry: 0, story: { stage: Stage.Arrival, channel: 0, form: 0, experience: 0, proposal: 0 }, harvested: false });

async function createFarm(page: Page, url: string, personal: number[]) {
    await page.addInitScript((personal) => {
        const key = "mythmeadow:profile";
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ personal }));
    }, personal);
    await page.goto(url);
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
}

// The room tests in src/tests/game/legendary.test.ts walk from Home Farm through the briar to the ring, play every phase
// and continue between the win and the catch, and after it; this keeps the ring's pins and map button, and the battle panel.
test("reach a legendary ring, win the phases and catch the legendary", async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    const farm = await startFarmServer();
    try {
        const venue = legendaryVenues[0]!;
        const name = species[venue.opponent]!.name;
        const xp = Array.from({ length: TRAINING_XP_CAP + 1 }, (_, i) => i).find((xp) => levelFor(xp) === venue.recommendedLevel)!;
        const entries = ["cindernewt", "bramblefox"].map((key) => ({ species: speciesId(key), xp, shiny: false }));
        await page.addInitScript((profile) => localStorage.setItem("mythmeadow:profile", JSON.stringify(profile)),
            { homestead, personal: personalFixture({ roster: { entries, activeSlot: 0 } }) });
        await page.goto(`${farm.url}?perf=1`);
        await page.getByRole("button", { name: /^Continue/ }).click();
        const panel = page.locator("#companion-panel");
        await waitForTile(page, { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] }, 8000);
        await reachDistrict(page, venue.zone, 8000);
        // Fast travel arrives while the scenery is still being built. On a busy host the map then misses a click for seconds.
        await waitForScenery(page, surroundingDistricts(venue.zone));
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        const map = await selectDistrict(page, districts[venue.zone]!.name);
        await expect(map.locator(".map-arena-pin.is-legendary")).toHaveCount(legendaryVenues.length);
        await expect(map.locator(".map-arena-pin").and(map.locator(`[title="${venue.name}"]`))).toHaveCount(1);
        await map.getByRole("button", { name: `Walk to ${venue.name}`, exact: true }).click();
        await waitForTile(page, { zone: venue.zone, x: venue.tile[0], z: venue.tile[1] }, 25_000);
        await panel.locator("summary").click();
        const enter = panel.getByRole("button", { name: `Enter ${venue.name}`, exact: true });
        const claim = panel.getByRole("button", { name: `Catch ${name}`, exact: true });
        const strike = panel.getByRole("button", { name: "Strike", exact: true });
        const phase = panel.locator(".legendary-phase");
        const meter = panel.getByRole("progressbar", { name: `${name} stamina` });
        const breeding = panel.getByRole("region", { name: "Breeding" });
        await expect(breeding).toBeVisible();
        await enter.click();
        await expect(phase).toHaveText(/^Phase 1\//);
        await expect(meter).toHaveJSProperty("value", venue.phases[0].stamina);
        await expect(breeding).toBeHidden();
        await strike.click();
        await expect.poll(() => meter.evaluate((m: HTMLProgressElement) => m.value)).toBeLessThan(venue.phases[0].stamina);
        await strike.click();
        await expect(phase).toHaveText(`Phase 2/${venue.phases.length} · ${venue.phases[1].name}`);
        await expect(meter).toHaveJSProperty("value", venue.phases[1].stamina);
        await expect(breeding).toBeHidden();
        await page.locator("#region-banner").waitFor({ state: "hidden" });
        const bout = info.outputPath("legendary-later-phase.png");
        await page.screenshot({ path: bout });
        await info.attach("Confirmed phase 2", { path: bout, contentType: "image/png" });

        await strike.click();
        await expect.poll(() => meter.evaluate((m: HTMLProgressElement) => m.value)).toBeLessThan(venue.phases[1].stamina);
        await strike.click();
        await expect(claim).toBeEnabled();
        await expect(breeding).toBeVisible();
        await expect(enter).toHaveCount(0);
        await claim.click();
        const caught = panel.locator(".training-party .list-row").filter({ hasText: name });
        await expect(caught).toHaveCount(1);
        await expect(claim).toHaveCount(0);
    } finally {
        await farm.close();
    }
});

test("capture a sheet of the three legendary portraits from the roster", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        const entries = legendaryVenues.map(({ opponent }) => ({ species: opponent, xp: 0, shiny: false }));
        await createFarm(page, farm.url, personalFixture({ roster: { entries, activeSlot: 0 },
            caughtTotal: entries.length, legendary: { defeated: legendaryBits, caught: legendaryBits } }));
        const panel = page.locator("#companion-panel");
        await panel.locator("summary").click();
        await expect(panel.locator(".training-party .list-row")).toHaveCount(entries.length);
        const portraits = [];
        for (const [slot, creature] of entries.entries()) {
            if (slot) await panel.getByRole("button", { name: `Switch to #${slot + 1}`, exact: true }).click();
            const { name, affinity } = species[creature.species]!;
            const sprite = panel.locator(".legendary-profile").filter({ hasText: `${name} · Active` }).locator("canvas");
            await expect(sprite).toBeVisible();
            const src = await sprite.evaluate((canvas: HTMLCanvasElement) => {
                if (!canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data
                    .some((alpha, i) => i % 4 === 3 && alpha > 0)) throw new Error("Empty portrait");
                return canvas.toDataURL();
            });
            portraits.push({ name, affinity, src });
        }
        expect(new Set(portraits.map(({ src }) => src)).size).toBe(entries.length);
        const gallery = await page.context().newPage();
        await throttlePage(gallery);
        await gallery.setContent(`<!doctype html><title>Valley legendaries</title>
            <style>
                body { background: #263d34; color: #f4ead1; font: 18px system-ui; padding: 28px; margin: 0; width: max-content; }
                h1 { font: bold 32px Georgia, serif; margin: 0 0 18px; }
                main { display: flex; gap: 12px; }
                figure { text-align: center; margin: 0; padding: 10px 22px 18px; border-radius: 14px; background: #ece7cc; color: #25352d; }
                img { display: block; width: 220px; margin: 0 auto; }
                small { display: block; margin-top: 4px; }
            </style><h1>Valley legendaries</h1><main></main>`);
        await gallery.locator("main").evaluate(async (main, portraits) => {
            for (const { src, name, affinity } of portraits) {
                const image = new Image();
                image.src = src;
                await image.decode();
                const figure = document.createElement("figure");
                const caption = document.createElement("figcaption");
                const note = document.createElement("small");
                caption.textContent = name;
                note.textContent = affinity;
                caption.append(note);
                figure.append(image, caption);
                main.append(figure);
            }
        }, portraits);
        await expect(gallery.locator("figure")).toHaveCount(entries.length);
        const sheet = info.outputPath("legendary-sheet.png");
        await gallery.locator("body").screenshot({ path: sheet });
        await info.attach(`${entries.length} distinct legendary portraits`, { path: sheet, contentType: "image/png" });
        await gallery.close();
    } finally {
        await farm.close();
    }
});
