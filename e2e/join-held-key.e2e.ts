import { expect, test, throttlePage } from "./browser-test";
import { captureInvite, copyInvite } from "./invite";
import { startFarmServer } from "./farm-server";

test("a tap during a slow guest join moves exactly once after spawn", async ({ page, browser }) => {
    const farm = await startFarmServer();
    const guest = await browser.newPage({ reducedMotion: "reduce" });
    try {
        await captureInvite(page);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await throttlePage(guest);
        const connect = Promise.withResolvers<void>();
        const waiting = Promise.withResolvers<void>();
        await guest.routeWebSocket("**/game?*", async socket => {
            waiting.resolve();
            await connect.promise;
            socket.connectToServer();
        });
        await guest.goto(await copyInvite(page));
        await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await guest.getByRole("button", { name: "Join farm", exact: true }).click();
        await waiting.promise;
        const place = guest.locator("#place-name");
        await expect(place).toHaveText("Home Farm");
        await guest.keyboard.press("ArrowDown");
        await guest.waitForTimeout(1000); // Keep the socket pending beyond the normal released-tap buffer.
        expect(await place.getAttribute("data-tile")).toBeFalsy();
        connect.resolve();
        await expect(place).toHaveAttribute("data-tile", "0:4:5");
        await guest.waitForTimeout(600);
        await expect(place).toHaveAttribute("data-tile", "0:4:5");
    } finally {
        await guest.close();
        await farm.close();
    }
});

test("a movement key held while the room joins moves the player once it joins", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        const place = page.locator("#place-name");
        // The room has not confirmed a tile yet, so this press arrives before the player can move.
        expect(await place.getAttribute("data-tile")).toBeFalsy();
        await page.keyboard.down("ArrowDown");
        try {
            await expect(place).toHaveAttribute("data-tile", /^0:3:([5-9]|\d\d)$/);
        } finally {
            await page.keyboard.up("ArrowDown");
        }
    } finally {
        await farm.close();
    }
});
