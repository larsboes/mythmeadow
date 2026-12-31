import { expect, test } from "./browser-test";
import { TOWN_BUILDINGS } from "../src/domain/map";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";

const cottage = TOWN_BUILDINGS.find((building) => "moveIn" in building)!;

// The room test in src/tests/game/villager-move-in.test.ts reads this row on both seats while a guest proposes and the
// owner declines, then confirms; this keeps the drawn row and its button in Town & Bonds.
test("the farm owner builds Nessa's move-in from Town & Bonds", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })),
            personalFixture({ wood: cottage.wood }));
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await expect(page.locator("#place-name")).toHaveText("Home Farm");
        const crowns = page.locator("#field-crowns");
        const before = Number(await crowns.innerText());
        await page.locator("#game-menu > summary").click();
        await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
        const row = page.locator("#hub-town .list-row").filter({ hasText: cottage.name });
        await row.getByRole("button", { name: `Build (${cottage.price}c + ${cottage.wood}w)`, exact: true }).click();
        await expect(row.getByRole("button", { name: "Built ✓", exact: true })).toBeDisabled();
        await page.locator("#close-valley-hub").click();
        await expect(crowns).toHaveText(String(before - cottage.price));
    } finally {
        await farm.close();
    }
});
