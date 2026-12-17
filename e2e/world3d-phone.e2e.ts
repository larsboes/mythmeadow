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

// The 3D world needs WebGPU, which the functional tests turn off. A phone's coarse pointer picks the phone tier in `quality.ts`.
test.use({ launchOptions: browserLaunch.world3d, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

test("a narrow phone screen starts the 3D world on the phone tier and keeps the HUD", async ({ page, farm }) => {
    await page.goto(farm.url);
    const adapter = await page.evaluate(async () => Boolean(await navigator.gpu?.requestAdapter()));
    test.skip(!adapter, "This browser has no WebGPU adapter, so the game keeps Storybook by design.");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const skip = page.getByRole("button", { name: "Skip intro" });
    if (await skip.isVisible()) await skip.tap();
    await page.getByRole("button", { name: /^Enter the Valley/ }).tap();
    await page.getByRole("button", { name: "Create farm", exact: true }).tap();
    await expect(page.locator(".farm-render")).toHaveAttribute("data-world", "3d", { timeout: 15_000 });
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
