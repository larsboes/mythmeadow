import type { Page } from "@playwright/test";
import { expect, test, throttlePage } from "./browser-test";
import { startFarmServer } from "./farm-server";

const location = (page: Page) => page.locator("#place-name");

async function enterFarm(page: Page, action: "Create farm" | "Join farm") {
    const picker = action === "Join farm" ? /^Choose your character to join/ : /^Enter the Valley/;
    await page.getByRole("button", { name: picker }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
    await expect(location(page)).toHaveText("Home Farm");
}

async function openTown(page: Page) {
    const menu = page.locator("#game-menu");
    if (!await menu.evaluate((el) => (el as HTMLDetailsElement).open)) await page.locator("#game-menu > summary").click();
    await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
    return page.locator("#valley-hub");
}

test("a guest proposes Nessa's move-in and the farm owner confirms or declines it", async ({ page, browser }, info) => {
    test.slow();
    const farm = await startFarmServer();
    try {
        await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
            value: { writeText: async (value: string) => sessionStorage.setItem("test:invite", value) },
        }));
        await page.goto(farm.url);
        await enterFarm(page, "Create farm");
        await page.locator("#game-menu > summary").click();
        await page.getByRole("button", { name: "Copy invite", exact: true }).click();
        const invite = await (await page.waitForFunction(() => sessionStorage.getItem("test:invite"))).jsonValue();
        if (!invite) throw new Error("Copy invite did not supply a URL.");

        const guestContext = await browser.newContext({ reducedMotion: "reduce" });
        try {
            const guest = await guestContext.newPage();
            await throttlePage(guest);
            await guest.goto(invite);
            await enterFarm(guest, "Join farm");

            const guestTown = await openTown(guest);
            await guestTown.getByRole("button", { name: "Propose Nessa's move-in" }).click();
            await expect(guestTown.getByRole("button", { name: "Proposed · the owner decides" })).toBeDisabled();

            const ownerTown = await openTown(page);
            await expect(ownerTown.locator("#hub-town")).toContainText("proposed Nessa's move-in.");
            await expect(ownerTown.getByRole("button", { name: /^Confirm \(/ })).toBeVisible();
            await ownerTown.locator("#hub-town").screenshot({ path: info.outputPath("move-in-owner.png") });
            await ownerTown.getByRole("button", { name: "Decline", exact: true }).click();
            await expect(guestTown.getByRole("button", { name: "Propose Nessa's move-in" })).toBeEnabled();
        } finally {
            await guestContext.close();
        }
    } finally {
        await farm.close();
    }
});
