import { expect, test } from "@playwright/test";
import { dishEffect, DISHES } from "../src/domain/dishes";
import { personalBaseLength } from "../src/domain/personal-save";
import { startFarmServer } from "./farm-server";

test("cooked dishes survive Continue but an active HUD boost does not", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const chowder = DISHES[1];
        const legacy = Array<number>(personalBaseLength).fill(0);
        legacy[0] = 2 * chowder.crops;
        await page.addInitScript((personal) => {
            const key = "fablefurrow:profile";
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ personal }));
        }, legacy);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await expect(page.locator("#inventory")).toHaveText(String(legacy[0]));

        async function openKitchen() {
            await page.locator("#game-menu > summary").click();
            await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
        }
        await openKitchen();
        const row = page.locator("#hub-kitchen .list-row").filter({ hasText: chowder.name });
        for (const count of [1, 2]) {
            await row.getByRole("button", { name: `Cook (${chowder.crops} crop)` }).click();
            await expect(row).toContainText(`×${count}`);
        }
        await row.getByRole("button", { name: `Serve ${chowder.name}`, exact: true }).click();
        await expect(row).toContainText("×1");
        await page.locator("#close-valley-hub").click();
        const boost = page.locator(".dish-boost-badge");
        await expect(boost).toBeVisible();
        await expect(boost).toContainText(`${chowder.name}: ${dishEffect(chowder)}`);
        const initial = await boost.innerText();
        await expect(boost).not.toHaveText(initial);

        await page.reload();
        await page.getByRole("button", { name: /^Continue/ }).click();
        await openKitchen();
        await expect(row).toContainText("×1");
        await page.locator("#close-valley-hub").click();
        await expect(boost).toBeHidden();
    } finally {
        await farm.close();
    }
});
