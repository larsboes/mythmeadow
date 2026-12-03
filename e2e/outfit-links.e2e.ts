import { styleCollections } from "../src/domain/characters";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("each look link selects its wardrobe preset", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        // The personal preset is labelled with each character's own look name, so match the fixed names only.
        for (const preset of styleCollections.filter(({ id }) => id !== "personal")) {
            await test.step(`Select ${preset.name}`, async () => {
                const url = new URL(farm.url);
                url.searchParams.set("look", preset.id);
                await page.goto(url.href, { waitUntil: "domcontentloaded" });
                await expect(page.locator("#style-collections button[aria-pressed='true']")).toHaveText(preset.name);
            });
        }
    } finally {
        await farm.close();
    }
});
