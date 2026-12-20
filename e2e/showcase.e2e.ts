import { expect, test, throttlePage } from "./browser-test";
import { chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { captureInvite, copyInvite } from "./invite";
import { lanternMarker, showLantern } from "./showcase";

test("a guest finds Mira's lantern on arrival and moves the shared heart to Jun's bench", async ({ page, browser }) => {
    const farm = await startFarmServer();
    const guest = await browser.newPage({ reducedMotion: "reduce" });
    try {
        await captureInvite(page);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await chooseCharacter(page, "Mira");
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        const invite = await copyInvite(page);
        await page.locator("#game-menu > summary").click();
        await showLantern(page);

        await throttlePage(guest);
        await guest.goto(invite);
        await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await chooseCharacter(guest, "Jun");
        await guest.getByRole("button", { name: "Join farm", exact: true }).click();
        const hint = guest.getByRole("status").filter({ hasText: "Mira wants to show you the Warm Lantern." });
        await expect(hint).toBeVisible();
        for (const seat of [page, guest]) {
            await expect(lanternMarker(seat)).toBeVisible();
            await expect(lanternMarker(seat)).toBeInViewport();
        }
        // The stepped room test drives the expiry tick. Exercise replacement here without a wall-clock wait.
        const tools = guest.locator("#tools-panel > summary");
        await tools.click();
        await guest.getByLabel("Farm decor").selectOption("1");
        await guest.getByRole("button", { name: "Place decor" }).click();
        await guest.getByRole("button", { name: /^Show off Garden Bench/ }).click();
        await expect(guest.getByRole("button", { name: /^Show off Warm Lantern/ })).toBeVisible();
        await tools.click();
        await expect(hint).toHaveCount(0);
        for (const seat of [page, guest]) {
            await expect(lanternMarker(seat)).toHaveCount(0);
            await expect(seat.locator(".world-labels").getByText("Garden Bench", { exact: true })).toBeInViewport();
            await expect(seat.getByRole("status").filter({ hasText: "Jun wants to show you the Garden Bench." })).toBeVisible();
        }
    } finally {
        await guest.close();
        await farm.close();
    }
});
