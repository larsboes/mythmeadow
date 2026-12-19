import type { Page } from "@playwright/test";

/** Dressing-room tabs that `--dressing` captures, in tab order. */
const tabs = ["Looks", "Clothing"] as const;

/**
 * Open the dressing room from Menu on the current farm and capture each tab in `tabs`.
 * Writes the `dressing-looks` and `dressing-clothing` captures, then closes the room and Menu again.
 */
export async function captureDressing(page: Page, file: (name: string) => string, settle: number) {
    const menu = page.locator("#game-menu");
    await menu.locator("> summary").click();
    await page.locator("#visit-style-shop").click();
    const room = page.locator("#style-shop");
    await room.waitFor();
    for (const tab of tabs) {
        await room.locator("#wardrobe-tabs").getByText(tab, { exact: true }).click();
        // One dressing-room animation never finishes, so wait a fixed time instead of for every animation.
        await page.waitForTimeout(settle);
        const name = `dressing-${tab.toLowerCase()}`;
        await page.screenshot({ path: file(name) });
        console.log(file(name));
    }
    await room.locator("#close-style-shop").click();
    await room.waitFor({ state: "hidden" });
    if (await menu.evaluate((node: HTMLDetailsElement) => node.open)) await menu.locator("> summary").click();
}
