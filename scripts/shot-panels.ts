import type { Page } from "@playwright/test";

/** HUD overlays in the order a new player meets them. Each also opens its first nested section. */
const panels = [
    { id: "chapter", name: "quest" },
    { id: "tools-panel", name: "tools" },
    { id: "companion-panel", name: "companions" },
    { id: "game-menu", name: "menu" },
] as const;

/** Narrow layout that matches a phone held upright. */
export const narrowPhone = { width: 390, height: 844 } as const;

/** Wait for entry transitions so a capture never shows a half-faded panel. */
async function settled(page: Page) {
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map(({ finished }) => finished.catch(() => undefined))));
}

/** Open each HUD overlay on the current and the narrow viewport, then the Town & Bonds dialog. */
export async function capturePanels(page: Page, file: (name: string) => string) {
    const wide = page.viewportSize();
    for (const size of [wide, narrowPhone]) {
        if (!size) continue;
        await page.setViewportSize(size);
        const suffix = size === narrowPhone ? "-narrow" : "";
        for (const { id, name } of panels) {
            const panel = page.locator(`#${id}`);
            if (await panel.isHidden()) continue;
            await panel.locator("> summary").click();
            // Nested sections may close each other, so open only the first visible one.
            const nested = panel.locator("details:visible > summary").first();
            if (await nested.count()) await nested.click();
            await settled(page);
            await page.screenshot({ path: file(`panel-${name}${suffix}`), fullPage: size === narrowPhone });
            console.log(file(`panel-${name}${suffix}`));
            await panel.locator("> summary").click();
        }
    }
    if (!wide) return;
    await page.setViewportSize(wide);
    await page.locator("#game-menu > summary").click();
    await page.getByRole("button", { name: "Town & Bonds" }).click();
    const hub = page.locator("#valley-hub");
    await hub.waitFor();
    await settled(page);
    await hub.screenshot({ path: file("panel-town") });
    console.log(file("panel-town"));
    await page.keyboard.press("Escape");
}
