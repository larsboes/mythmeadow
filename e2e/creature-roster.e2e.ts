import { expect, test } from "./browser-test";
import { species } from "../src/domain/species";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";

test("Continue restores two Mosskip with their own XP and the selected companion", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const mosskip = species.findIndex(({ key }) => key === "mosskip");
        const personal = personalFixture({ caughtTotal: 2, roster: { activeSlot: 0, entries: [
            { species: mosskip, xp: 24, shiny: false }, { species: mosskip, xp: 0, shiny: true },
        ] } });
        await page.addInitScript((personal) => {
            const key = "mythmeadow:profile";
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ personal }));
        }, personal);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        const panel = page.locator("#companion-panel");
        const rows = panel.locator(".training-party .list-row");
        await panel.locator("summary").click();
        await expect(rows).toHaveCount(2);
        const tags = (row: number) => rows.nth(row).locator(".list-row-tags .tag");
        await expect(rows.nth(0).locator(".list-row-label")).toHaveText("Mosskip #1");
        await expect(tags(0)).toHaveText(["Lv. 3", "24 XP", "Meadow", "Active"]);
        await expect(rows.nth(0).getByRole("progressbar", { name: "Next level at 42 XP" })).toBeVisible();
        await rows.nth(1).getByRole("button", { name: "Switch to #2" }).click();
        await expect(tags(1)).toHaveText(["Lv. 1", "0 XP", "Shiny", "Meadow", "Active"]);

        await farm.restart();
        await page.reload();
        await page.getByRole("button", { name: /^Continue/ }).click();
        await panel.locator("summary").click();
        await expect(rows).toHaveCount(2);
        await expect(tags(0)).toHaveText(["Lv. 3", "24 XP", "Meadow"]);
        await expect(tags(1)).toHaveText(["Lv. 1", "0 XP", "Shiny", "Meadow", "Active"]);

        await page.locator("#game-menu > summary").click();
        await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
        const journal = page.locator("#hub-dex .list-row").filter({ hasText: "Mosskip" });
        await expect(journal).toHaveCount(2);
        await expect(journal.nth(1).locator(".list-row-tags .tag")).toHaveText(["Lv. 1", "0 XP", "Shiny", "Meadow", "Active"]);
    } finally {
        await farm.close();
    }
});
