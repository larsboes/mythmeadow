import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("pause freezes the scene and the same motion preference follows the player onto the farm", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.goto(farm.url);
        const film = page.locator("#intro-canvas");
        await film.click({ position: { x: 45, y: 65 } });
        await page.getByRole("button", { name: "Pause", exact: true }).click();
        const frame = () => film.evaluate((node: HTMLCanvasElement) => node.toDataURL());
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const held = await frame();
        await page.waitForTimeout(300);
        expect(await frame() === held).toBe(true);
        await page.getByRole("button", { name: /Scene 2:/ }).click();
        await expect.poll(async () => await frame() !== held).toBe(true);
        const spring = await frame();
        await page.waitForTimeout(300);
        expect(await frame() === spring).toBe(true);
        await page.getByRole("button", { name: "Resume" }).click();
        await expect.poll(async () => await frame() !== spring).toBe(true);
        const settings = page.locator("#entry-settings summary");
        await settings.click();
        const motion = page.locator("#motion-toggle");
        await motion.click();
        await expect(motion).toHaveAttribute("aria-pressed", "true");
        await page.keyboard.press("Escape");
        await expect(settings).toBeFocused();
        await page.reload();
        await page.locator("#enter-valley").click();
        await page.locator("#create").click();
        await page.locator("#game-menu > summary").click();
        await page.locator("#game-menu summary").filter({ hasText: "Settings" }).click();
        await expect(motion).toHaveText("Motion: Reduced");
        await expect(motion).toBeInViewport({ ratio: 1 });
        await motion.click();
        await expect(motion).toHaveText("Motion: System");
        await expect(page.locator("main")).not.toHaveClass(/calm/);
    } finally {
        await farm.close();
    }
});

test("sound starts off and keeps the player's choice after a reload", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.locator("#entry-settings summary").click();
        const toggle = page.locator("#sound-toggle");
        await expect(toggle).toHaveText("Sound: Off");
        await expect(toggle).toHaveAttribute("aria-pressed", "false");
        await toggle.click();
        await expect(toggle).toHaveText("Sound: On");
        await page.reload();
        await page.locator("#entry-settings summary").click();
        await expect(toggle).toHaveText("Sound: On");
        await expect(toggle).toHaveAttribute("aria-pressed", "true");
    } finally {
        await farm.close();
    }
});
