import { expect, test } from "./browser-test";
import { chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { lanternMarker, showLantern } from "./showcase";

// The room test in src/tests/game/showcase.test.ts brings in a guest who finds the lantern on arrival and moves the
// shared heart to their own bench; this keeps the Tools buttons, the hint and the marker drawn in view.
test("Show off draws Mira's lantern in view, and a second piece takes over its marker and hint", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await chooseCharacter(page, "Mira");
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await showLantern(page);
        const hint = (piece: string) => page.getByRole("status").filter({ hasText: `Mira wants to show you the ${piece}.` });
        await expect(hint("Warm Lantern")).toBeVisible();
        await expect(lanternMarker(page)).toBeInViewport();

        const tools = page.locator("#tools-panel > summary");
        await tools.click();
        await page.getByLabel("Farm decor").selectOption("1");
        await page.getByRole("button", { name: "Place decor" }).click();
        await page.getByRole("button", { name: /^Show off Garden Bench/ }).click();
        await expect(page.getByRole("button", { name: /^Show off Warm Lantern/ })).toBeVisible();
        await tools.click();
        await expect(hint("Garden Bench")).toBeVisible();
        await expect(page.locator(".world-labels").getByText("Garden Bench", { exact: true })).toBeInViewport();
        await expect(hint("Warm Lantern")).toHaveCount(0);
        await expect(lanternMarker(page)).toHaveCount(0);
    } finally {
        await farm.close();
    }
});
