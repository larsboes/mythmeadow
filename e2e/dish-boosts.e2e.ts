import { expect, test } from "./browser-test";
import { dishEffect, DISHES } from "../src/domain/dishes";
import { addPacked } from "../src/domain/valley-items";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";

// The room test in src/tests/game/dish-boosts.test.ts cooks beside a legacy bag, serves and continues without the boost;
// this keeps the kitchen's Serve button and the badge that counts down on the HUD.
test("a dish served from the kitchen counts down in the HUD badge", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const chowder = DISHES[1];
        await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })),
            personalFixture({ dishBag: addPacked(0, 1, 2) }));
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        const boost = page.locator(".dish-boost-badge");
        await expect(page.locator("#place-name")).toHaveText("Home Farm");
        await expect(boost).toBeHidden();
        await page.locator("#game-menu > summary").click();
        await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
        const row = page.locator("#hub-kitchen .list-row").filter({ hasText: chowder.name });
        await expect(row).toContainText("×2");
        await row.getByRole("button", { name: `Serve ${chowder.name}`, exact: true }).click();
        await expect(row).toContainText("×1");
        await page.locator("#close-valley-hub").click();
        await expect(boost).toBeVisible();
        await expect(boost).toContainText(`${chowder.name}: ${dishEffect(chowder)}`);
        const initial = await boost.innerText();
        await expect(boost).not.toHaveText(initial);
    } finally {
        await farm.close();
    }
});
