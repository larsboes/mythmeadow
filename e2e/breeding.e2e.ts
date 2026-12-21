import { expect, test } from "./browser-test";
import { speciesId } from "../src/tests/fixtures/breeding";
import { personalFixture } from "../src/tests/fixtures/personal";
import { startFarmServer } from "./farm-server";

// The room test in src/tests/game/breeding.test.ts carries the egg through Continue and hatches it.
test("the companion panel breeds two trained companions on the cottage path and shows the egg's countdown", async ({ page }) => {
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
    } finally {
        await farm.close();
    }
});
