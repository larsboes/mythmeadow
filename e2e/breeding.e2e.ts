import { expect, test } from "./browser-test";
import { EGG_TICKS } from "../src/domain/breeding";
import { TICKS_PER_SECOND } from "../src/domain/valley-events";
import { speciesId } from "../src/tests/fixtures/breeding";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";

const hatchMs = 1000 * EGG_TICKS / TICKS_PER_SECOND;

test("breed on the cottage path, Continue with the egg, and see it hatch into the roster", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const personal = personalFixture({ roster: { activeSlot: 0, entries: ["mosskip", "dewfin"].map((key) => ({
            species: speciesId(key), xp: 42, shiny: false,
        })) } });
        await page.addInitScript((value) => {
            const key = "mythmeadow:profile";
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ personal: value }));
        }, personal);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        const panel = page.locator("#companion-panel");
        const breeding = panel.getByRole("region", { name: "Breeding" });
        const rows = panel.locator(".training-party .list-row");
        await panel.locator("summary").click();
        await expect(rows).toHaveCount(2);
        const breed = breeding.getByRole("button", { name: "Breed", exact: true });
        await breeding.getByLabel("First parent").selectOption("1");
        await expect(breed).toBeDisabled();
        await breeding.getByLabel("Second parent").selectOption("0");
        await breed.click();
        const egg = breeding.getByText("Egg · Dewfin + Mosskip", { exact: true });
        await expect(egg).toBeVisible();
        await expect(breeding.getByText(/^Hatches in \d+s$/)).toBeVisible();
        await expect(rows).toHaveCount(2);

        await farm.restart();
        await page.reload();
        await page.getByRole("button", { name: /^Continue/ }).click();
        await panel.locator("summary").click();
        await expect(egg).toBeVisible();
        await expect(breeding.getByText(/^Hatches in \d+s$/)).toBeVisible();
        await expect(rows.nth(2).locator(".list-row-label")).toHaveText("Siltwhorl #3", { timeout: hatchMs + 8_000 });
        await expect(rows.nth(2).locator(".list-row-tags .tag")).toContainText(["Lv. 1", "0 XP"]);
        await expect(egg).toHaveCount(0);
        await expect(rows).toHaveCount(3);
    } finally {
        await farm.close();
    }
});
