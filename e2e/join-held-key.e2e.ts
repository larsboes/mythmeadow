import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("a movement key held while the room joins moves the player once it joins", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        const place = page.locator("#place-name");
        // The room has not confirmed a tile yet, so this press arrives before the player can move.
        expect(await place.getAttribute("data-tile")).toBeFalsy();
        await page.keyboard.down("ArrowDown");
        try {
            await expect(place).toHaveAttribute("data-tile", /^0:3:([5-9]|\d\d)$/);
        } finally {
            await page.keyboard.up("ArrowDown");
        }
    } finally {
        await farm.close();
    }
});
