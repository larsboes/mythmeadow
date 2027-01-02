import type { Page } from "@playwright/test";
import { showers } from "../src/client/world3d/weather";
import { expect, test as base } from "./browser-test";
import { browserLaunch } from "./browser-launch";
import { startFarmServer } from "./farm-server";

const test = base.extend<{ farm: Awaited<ReturnType<typeof startFarmServer>> }>({
    farm: async ({}, use) => {
        const farm = await startFarmServer();
        try {
            await use(farm);
        } finally {
            await farm.close();
        }
    },
});

// A phone's coarse pointer picks the phone tier in `quality.ts`.
test.use({ launchOptions: browserLaunch.world3d, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

async function startPhone(page: Page, url: string) {
    await page.goto(url);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const skip = page.getByRole("button", { name: "Skip intro" });
    if (await skip.isVisible()) await skip.tap();
    await page.getByRole("button", { name: /^Enter the Valley/ }).tap();
    await page.getByRole("button", { name: "Create farm", exact: true }).tap();
    await expect(page.locator(".farm-render")).toHaveAttribute("data-world", "3d", { timeout: 15_000 });
}

test("a narrow phone screen starts the 3D world on the phone tier and keeps the HUD", async ({ page, farm }) => {
    await startPhone(page, farm.url);
    const world = page.locator("#farm-world");
    await expect(world).toBeVisible();
    const box = (await world.boundingBox())!;
    expect(box.width).toBeGreaterThan(300);
    expect(box.x + box.width).toBeLessThanOrEqual(390 + 1);
    await expect(page.locator("#place-name")).toHaveText("Home Farm");
    await expect(page.locator("#place-name")).toBeInViewport();
    await expect(page.getByRole("group", { name: "Touch controls" })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("the first golden hour brings petals that stop under reduced motion", async ({ page, farm }) => {
    // A solo room keeps its clock in the tab, so the test can skip the first day phase.
    await page.clock.install();
    await startPhone(page, `${farm.url}?solo=1`);
    const petals = page.locator(".world-petals span");
    await expect(petals).toHaveCount(0);
    await expect(page.locator("#time-weather")).toHaveText("Day · Clear");
    // The room catches up at most a few ticks per frame, so skip the minute in short jumps.
    const weather = page.locator("#time-weather");
    for (let jumps = 0; jumps < 1_200 && await weather.textContent() === "Day · Clear"; jumps++) await page.clock.fastForward(100);
    await expect(page.locator("#time-weather")).toHaveText("Golden hour · Petals");
    await expect(petals).toHaveCount(showers.petals.count);
    await expect(page.locator(".world-rain")).toHaveCount(0);
    const petal = petals.first();
    await expect(petal).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(petal).toHaveCSS("animation-name", "petal-drift");
    const transform = () => petal.evaluate(node => getComputedStyle(node).transform);
    const initial = await transform();
    await expect.poll(transform).not.toBe(initial);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(petal).toHaveCSS("animation-name", "none");
    await expect(petal).toBeVisible();
});
