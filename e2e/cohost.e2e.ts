import type { Page } from "@playwright/test";
import { expect, test, throttlePage } from "./browser-test";
import { startFarmServer } from "./farm-server";

const crops = (page: Page) => page.locator("#inventory");
const harvest = (page: Page) => page.getByRole("button", { name: "Harvest", exact: true });
const location = (page: Page) => page.locator("#place-name");

async function skipIntro(page: Page) {
    const skip = page.getByRole("button", { name: "Skip intro" });
    if (await skip.isVisible()) await skip.click();
}

async function openCohosts(page: Page) {
    await page.getByRole("button", { name: "Cloud save", exact: true }).click();
    await expect(page.locator("#cohosts")).toBeVisible();
}

test("an owner's co-host reopens and saves the farm until the owner revokes the invite", async ({ page, browser }, info) => {
    test.slow();
    const server = await startFarmServer();
    try {
        // The owner creates the farm on the server and harvests once.
        await page.goto(server.url);
        await skipIntro(page);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await expect(location(page)).toHaveText("Home Farm");
        await expect(location(page)).toHaveAttribute("data-tile", "0:3:4");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.down("ArrowRight");
        try { await expect(harvest(page)).toBeEnabled(); }
        finally { await page.keyboard.up("ArrowRight"); }
        await harvest(page).click();
        await expect(crops(page)).toHaveText("1");
        // The checkpoint keeps the owner's tile beside the crop. Crops are personal, the tile is the farm's record.
        const saved = await location(page).getAttribute("data-tile");
        expect(saved).not.toBe("0:3:4");
        await page.goto("about:blank");

        // Back on the welcome screen, the owner issues an invite.
        await page.goto(server.url);
        await openCohosts(page);
        await page.getByRole("textbox", { name: "Friend’s name" }).fill("Sam");
        await page.getByRole("button", { name: "Create invite link" }).click();
        const link = page.getByRole("textbox", { name: "Co-host invite link" });
        await expect(link).toHaveValue(/\?cohost=cohost%3A/);
        const invite = await link.inputValue();
        await expect(page.locator("#cohost-list")).toContainText("Sam");
        await page.locator("#cloud-save").screenshot({ path: info.outputPath("cohosts-wide.png") });
        await page.setViewportSize({ width: 390, height: 760 });
        await page.locator("#cloud-save").screenshot({ path: info.outputPath("cohosts-narrow.png") });

        // The co-host opens the owner's farm where the owner left it.
        const cohostContext = await browser.newContext({ reducedMotion: "reduce" });
        try {
            const cohost = await cohostContext.newPage();
            await throttlePage(cohost);
            await cohost.goto(invite);
            await skipIntro(cohost);
            await cohost.getByRole("button", { name: /^Continue/ }).first().click();
            await expect(location(cohost)).toHaveText("Home Farm");
            await expect(location(cohost)).toHaveAttribute("data-tile", saved!);
            await cohost.goto("about:blank");

            // After revocation the same link is refused with a message.
            await page.getByRole("button", { name: "Revoke Sam" }).click();
            await expect(page.locator("#cohost-list")).toContainText("No co-hosts yet.");
            await cohost.goto(invite);
            await skipIntro(cohost);
            await cohost.getByRole("button", { name: /^Continue/ }).first().click();
            await expect(cohost.locator("#status")).toContainText("This co-host invite was revoked.");
        } finally {
            await cohostContext.close();
        }
    } finally {
        await server.close();
    }
});
