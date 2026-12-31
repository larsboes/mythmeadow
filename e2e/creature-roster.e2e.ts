import { expect, test } from "./browser-test";
import { species } from "../src/domain/species";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";

// The room test in src/tests/game/creature-roster.test.ts restarts the server and continues with both Mosskip, their XP and
// the selected one; this keeps the roster rows, the Switch button and the field guide's copy of them.
test("two Mosskip show their own XP and Switch marks the other one active", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const mosskip = species.findIndex(({ key }) => key === "mosskip");
        const personal = personalFixture({ caughtTotal: 2, roster: { activeSlot: 0, entries: [
            { species: mosskip, xp: 24, shiny: false }, { species: mosskip, xp: 0, shiny: true },
        ] } });
        await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })), personal);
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
        await expect(tags(0)).toHaveText(["Lv. 3", "24 XP", "Meadow"]);

        await page.locator("#game-menu > summary").click();
        await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
        const journal = page.locator("#hub-dex .list-row").filter({ hasText: "Mosskip" });
        await expect(journal).toHaveCount(2);
        await expect(journal.nth(1).locator(".list-row-tags .tag")).toHaveText(["Lv. 1", "0 XP", "Shiny", "Meadow", "Active"]);
    } finally {
        await farm.close();
    }
});
