import { legacyStyleCollectionIds, styleCollections } from "../src/domain/characters";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("legacy and canonical look links select the same wardrobe presets", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        expect(legacyStyleCollectionIds.size).toBe(8);
        for (const [legacy, canonical] of legacyStyleCollectionIds) {
            const preset = styleCollections.find(({ id }) => id === canonical)!;
            for (const id of [legacy, canonical]) {
                await test.step(`Select ${preset.name} with its ${id === legacy ? "legacy" : "canonical"} link`, async () => {
                    const url = new URL(farm.url);
                    url.searchParams.set("look", id);
                    await page.goto(url.href, { waitUntil: "domcontentloaded" });
                    const selected = page.locator("#style-collections button[aria-pressed='true']");
                    await expect(selected).toHaveText(preset.name);
                });
            }
        }
    } finally {
        await farm.close();
    }
});
