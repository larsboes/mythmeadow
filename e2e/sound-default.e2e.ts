import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("sound starts off and keeps the player's choice after a reload", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        const toggle = page.locator("#sound-toggle");
        await expect(toggle).toHaveText("Sound: Off");
        await expect(toggle).toHaveAttribute("aria-pressed", "false");
        await toggle.click();
        await expect(toggle).toHaveText("Sound: On");
        await page.reload();
        await expect(toggle).toHaveText("Sound: On");
        await expect(toggle).toHaveAttribute("aria-pressed", "true");
    } finally {
        await farm.close();
    }
});
