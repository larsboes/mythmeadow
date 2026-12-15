import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("a save written under the old name opens under the new one", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const profile = JSON.stringify({ hasHomestead: false });
        await page.addInitScript((value) => {
            if (localStorage.getItem("mythmeadow:profile") === null) localStorage.setItem("fablefurrow:profile", value);
        }, profile);
        await page.goto(farm.url);
        await page.waitForFunction(() => localStorage.getItem("fablefurrow:profile") === null);
        const stored = await page.evaluate(() => ({
            current: localStorage.getItem("mythmeadow:profile"),
            old: localStorage.getItem("fablefurrow:profile"),
        }));
        expect(stored).toEqual({ current: profile, old: null });
    } finally {
        await farm.close();
    }
});
