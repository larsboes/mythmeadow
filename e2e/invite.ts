import type { Page } from "@playwright/test";

/** Capture this disposable farm's invitation without touching the system clipboard. Call before navigation. */
export async function captureInvite(page: Page) {
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (value: string) => sessionStorage.setItem("test:invite", value) },
    }));
}

/** Open Menu and copy the invite. Leave Menu open for the caller. */
export async function copyInvite(page: Page) {
    await page.evaluate(() => sessionStorage.removeItem("test:invite"));
    await page.locator("#game-menu > summary").click();
    await page.getByRole("button", { name: "Copy invite", exact: true }).click();
    const invite = await (await page.waitForFunction(() => sessionStorage.getItem("test:invite"))).jsonValue();
    if (!invite) throw new Error("Copy invite did not supply a URL.");
    return invite;
}
