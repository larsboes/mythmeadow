import { SHOWCASE_TICKS } from "../src/domain/map";
import { TICKS_PER_SECOND } from "../src/domain/valley-events";
import { expect, test, throttlePage } from "./browser-test";
import { chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { captureInvite, copyInvite } from "./invite";
import { lanternMarker, showLantern } from "./showcase";

test("a guest finds Mira's lantern on arrival and both players see the showcase expire", async ({ page, browser }) => {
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
        const duration = SHOWCASE_TICKS * 1000 / TICKS_PER_SECOND;
        await expect(lanternMarker(guest)).toHaveCount(0, { timeout: duration + 8000 });
        await expect(lanternMarker(page)).toHaveCount(0);
        await expect(hint).toHaveCount(0);
        await guest.locator("#tools-panel > summary").click();
        await expect(guest.getByRole("button", { name: /^Show off Warm Lantern/ })).toBeVisible();
    } finally {
        await guest.close();
        await farm.close();
    }
});
