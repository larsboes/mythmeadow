import type { Page } from "@playwright/test";
import { wardrobe } from "../src/domain/characters";
import { Zone } from "../src/domain/map";
import { speciesId } from "../src/tests/fixtures/breeding";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, roomTraffic, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { holdUntil, reachDistrict, waitForTile } from "./map-route";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const farmSummary = (page: Page, id: string) => page.locator(`#${id} > summary`);
const trainedPair = () => personalFixture({ crops: 2, roster: { activeSlot: 0, entries: [
    { species: speciesId("mosskip"), xp: 42, shiny: false }, { species: speciesId("dewfin"), xp: 42, shiny: false },
] } });

async function enterFarm(page: Page, url: string, personal = personalFixture()) {
    await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })), personal);
    await page.goto(url);
    await page.keyboard.press("Enter");
    await button(page, "Create farm").click();
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 4 });
}

async function openHub(page: Page) {
    await farmSummary(page, "game-menu").click();
    await button(page, "Town & Bonds").click();
    return page.locator("#valley-hub");
}

test("keyboard entry focuses the farm and Q opens the first task", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await expect(page.getByRole("button", { name: "Skip intro" })).toBeHidden();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("heading", { name: "Choose your character" })).toBeFocused();
        await page.keyboard.press("Enter");

        const place = page.locator("#place-name");
        await expect(place).toHaveAttribute("data-tile", "0:3:4");
        await expect(place).toBeFocused();
        await expect(page.locator("#status")).toContainText("Open Quest (Q) to find Iona");
        await page.keyboard.press("q");
        const quest = page.locator("#chapter > summary");
        await expect(quest).toBeFocused();
        await expect(quest).toHaveCSS("outline-width", "2px");
        await expect(page.locator("#objective")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.locator("#objective")).toBeHidden();
        await expect(quest).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(place).toHaveAttribute("data-tile", "0:3:5");
    } finally {
        await farm.close();
    }
});

test("trying on Boutique items keeps the keyboard in catalog order", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await expect(page.getByRole("button", { name: "Skip intro" })).toBeHidden();
        await page.keyboard.press("Enter");
        const boutique = page.getByRole("button", { name: "Boutique", exact: true });
        await boutique.focus();
        await page.keyboard.press("Enter");

        const items = page.locator("#boutique-catalog").getByRole("button");
        const first = items.nth(0);
        const next = items.nth(1);
        await page.keyboard.press("Tab");
        await expect(first).toBeFocused();
        await expect(first).toHaveAttribute("aria-pressed", "false");
        await page.keyboard.press("Enter");
        await expect(first).toHaveAttribute("aria-pressed", "true");
        await expect(first).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(next).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(next).toHaveAttribute("aria-pressed", "true");
        await expect(next).toBeFocused();

        await page.getByRole("button", { name: /^Buy selected/ }).click();
        await expect(next).toContainText("Owned · Try on");
    } finally {
        await farm.close();
    }
});

// The domain test for `chooseWardrobeItem` covers a top replacing a one-piece. No fitted look offers a one-piece yet.
test("trying on a Boutique top shows it in the clothing controls, which offer only fitted choices", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.keyboard.press("Enter");
        await button(page, "Clothing").click();
        const top = page.locator("#style-top");
        const onePiece = page.locator("#style-onePiece");
        await expect(onePiece.locator("option").filter({ hasText: wardrobe.onePiece[1] })).toBeDisabled();
        await expect(top.locator("option").filter({ hasText: wardrobe.top[2] })).toBeDisabled();

        const label = "Promenade pleated set";
        await button(page, "Boutique").click();
        await expect(page.locator("#boutique-catalog").getByRole("button").filter({ hasText: wardrobe.top[2] })).toBeHidden();
        await page.locator("#boutique-catalog").getByRole("button").filter({ hasText: label }).click();
        await button(page, "Clothing").click();
        await expect(onePiece).toHaveValue("0");
        await expect(top).toHaveValue(String(wardrobe.top.indexOf(label)));
    } finally {
        await farm.close();
    }
});

test("buying a Boutique item returns focus to the selected item when Buy disappears", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.keyboard.press("Enter");
        await button(page, "Boutique").click();
        const item = page.locator("#boutique-catalog").getByRole("button").first();
        await item.click();
        const buy = button(page, /^Buy selected/);
        await buy.focus();
        await expect(buy).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(buy).toBeHidden();
        await expect(item).toContainText("Owned · Try on");
        await expect(item).toBeFocused();
    } finally {
        await farm.close();
    }
});

test("Town & Bonds keeps focus and scroll when the kitchen adds an action", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await enterFarm(page, farm.url, personalFixture({ crops: 3 }));
        const hub = await openHub(page);
        const tart = hub.locator("#hub-kitchen .list-row").filter({ hasText: "Moonberry Tart" });
        const cook = tart.getByRole("button", { name: /^Cook/ });
        await cook.focus();
        const before = await hub.evaluate((dialog) => dialog.scrollTop);
        expect(before).toBeGreaterThan(0);
        await page.keyboard.press("Enter");
        await expect(tart).toContainText("Moonberry Tart ×1");
        await expect(cook).toBeFocused();
        expect(await hub.evaluate((dialog) => dialog.scrollTop)).toBe(before);
        await page.keyboard.press("Tab");
        const serve = tart.getByRole("button", { name: /^Serve/ });
        await expect(serve).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(tart).toContainText("Moonberry Tart ×0");
        await expect(cook).toBeFocused();
    } finally {
        await farm.close();
    }
});

test("the Charm Workshop keeps keyboard focus when materials and stock update", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await enterFarm(page, farm.url, personalFixture({ wood: 12, crops: 3 }));
        const hub = await openHub(page);
        const row = hub.locator("#hub-workshop .list-row").filter({ hasText: "Woven Charm" });
        const craft = row.getByRole("button", { name: /^Craft/ });
        await craft.focus();
        await page.keyboard.press("Enter");
        await expect(row).toContainText("Woven Charm (×1)");
        await expect(craft).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(row).toContainText("Woven Charm (×2)");
    } finally {
        await farm.close();
    }
});

test("the Quest returns focus to its summary when the next choice is unavailable", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await enterFarm(page, farm.url);
        await page.keyboard.press("ArrowLeft");
        await waitForTile(page, { zone: Zone.Farm, x: 2, z: 4 });
        const quest = farmSummary(page, "chapter");
        await quest.click();
        await button(page, "Talk to Iona").focus();
        await page.keyboard.press("Enter");
        await expect(button(page, "Examine tracks")).toBeDisabled();
        await expect(quest).toBeFocused();
    } finally {
        await farm.close();
    }
});

test("a confirmed favorite dish moves focus to Leave in a bond visit", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await enterFarm(page, farm.url, personalFixture({ dishBag: 1 }));
        await reachDistrict(page, Zone.Willowbank, 20_000);
        await holdUntil(page, "ArrowDown", { zone: Zone.Willowbank, x: 6, z: 4 });
        await page.keyboard.press("ArrowLeft");
        await waitForTile(page, { zone: Zone.Willowbank, x: 5, z: 4 });
        await button(page, "Talk to Ellis").click();
        const dialog = page.locator("#bond-visit");
        await dialog.getByRole("button", { name: "Share a Moonberry Tart" }).focus();
        await page.keyboard.press("Enter");
        await expect(dialog.getByRole("status")).toHaveText("Favorite discovered · In Town & Bonds");
        await expect(dialog.getByRole("button", { name: "Leave" })).toBeFocused();
    } finally {
        await farm.close();
    }
});

test("breeding keeps the chosen parent and keyboard focus when their label changes", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await enterFarm(page, farm.url, trainedPair());
        await farmSummary(page, "companion-panel").click();
        const first = page.getByLabel("First parent");
        await first.selectOption("1");
        await first.focus();
        // Send a real room action without triggering the outside-click disclosure handler.
        await page.locator("#feed-companion").evaluate((feed: HTMLButtonElement) => {
            feed.addEventListener("click", (event) => event.stopPropagation(), { once: true });
            feed.click();
        });
        await expect(page.locator("#companion-panel")).toHaveAttribute("open", "");
        await expect(first.locator("option").first()).toContainText("62 XP");
        await expect(first).toBeFocused();
        await expect(first).toHaveValue("1");
        await expect(button(page, "Breed")).toBeDisabled();
    } finally {
        await farm.close();
    }
});

test("repeating the shortcuts hint does not rewrite the live status", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await enterFarm(page, farm.url);
        const status = page.locator("#status");
        await expect(status).toHaveAttribute("role", "status");
        await status.evaluate((node) => {
            let count = 0;
            new MutationObserver((records) => {
                count += records.length;
                node.dataset.textUpdates = String(count);
            }).observe(node, { childList: true, characterData: true, subtree: true });
        });
        await page.keyboard.press("?");
        await expect(status).toContainText("Shortcuts:");
        await expect(status).toHaveAttribute("data-text-updates", "1");
        await page.keyboard.press("?");
        expect(await status.getAttribute("data-text-updates")).toBe("1");
    } finally {
        await farm.close();
    }
});

test("an HTTP LAN link explains that the 3D world needs HTTPS or localhost", async ({ page }) => {
    const farm = await startFarmServer({ lan: { address: process.env.E2E_LAN_ADDRESS } });
    try {
        if (!farm.lanUrl) throw new Error("LAN test server did not advertise its address");
        const traffic = roomTraffic(page);
        await page.goto(farm.lanUrl);
        expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
        await expect(page.locator("#status")).toContainText("HTTPS or on localhost to play");
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await expect(page.getByRole("button", { name: "Create farm", exact: true })).toBeHidden();
        await page.getByRole("button", { name: "Fresh chapter (temporary)", exact: true }).click();
        await expect(page.getByRole("heading", { name: "This browser can’t run Mythmeadow" })).toBeFocused();
        await expect(page.locator("#world-insecure")).toContainText("Open the game over HTTPS or on localhost");
        expect(traffic).toEqual({ reservations: 0, sockets: 0 });
        await expect(page.getByRole("main")).toBeHidden();
    } finally {
        await farm.close();
    }
});

test.describe("phone entry", () => {
    test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 700 }, reducedMotion: "no-preference" });

    test("touch scene controls are large and remain usable after reducing motion", async ({ page }) => {
        const farm = await startFarmServer();
        try {
            await page.clock.install();
            await page.goto(farm.url);
            const dawn = page.getByRole("button", { name: "Scene 1: Dawn" });
            const home = page.getByRole("button", { name: "Scene 4: Home" });
            await expect(dawn).toHaveAttribute("aria-pressed", "true");
            const area = await home.boundingBox();
            expect(area?.width).toBeGreaterThanOrEqual(44);
            expect(area?.height).toBeGreaterThanOrEqual(44);
            const pause = page.locator(".intro-cinema-bar").getByRole("button", { name: "Pause", exact: true });
            await expect(pause).toBeVisible();
            // The browser must paint the initial preference before it can dispatch a change.
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await page.emulateMedia({ reducedMotion: "reduce" });
            // Advance every frame through a scene change. A single time jump would hit the film's delta cap.
            await expect(pause).toBeHidden();
            await page.clock.runFor(4_600);
            await expect(dawn).toHaveAttribute("aria-pressed", "true");
            await home.tap();
            await expect(home).toHaveAttribute("aria-pressed", "true");
            await page.getByRole("button", { name: /^Enter the Valley/ }).tap();
            await page.getByRole("button", { name: "Create farm", exact: true }).tap();
            const place = page.locator("#place-name");
            await expect(place).toHaveAttribute("data-tile", "0:3:4");
            await expect(page.locator("#status")).toContainText("Tap Quest to find Iona");
            await page.getByRole("button", { name: "Walk south" }).tap();
            await expect(place).toHaveAttribute("data-tile", "0:3:5");
            await page.setViewportSize({ width: 320, height: 568 });
            await page.getByRole("button", { name: "Valley map", exact: true }).tap();
            const map = page.getByRole("dialog", { name: "Valley map" });
            const close = map.getByRole("button", { name: "Close map", exact: true });
            const island = map.getByRole("button", { name: "Shellbank", exact: true });
            await expect(island.locator(".map-node-compact")).toHaveText("Shell");
            await expect(close).toBeInViewport({ ratio: 1 });
            await island.tap();
            await expect(map.locator(".valley-map-detail-head strong")).toHaveText("Shellbank");
            const content = map.locator(".valley-map-content");
            await content.evaluate((element) => { element.scrollTop = 0; });
            await expect(close).toBeInViewport({ ratio: 1 });
            const scrollTop = await content.evaluate((element) => {
                element.scrollTop = element.scrollHeight;
                return element.scrollTop;
            });
            expect(scrollTop).toBeGreaterThan(0);
            await expect(close).toBeInViewport({ ratio: 1 });
            await close.tap();
            await expect(map).toBeHidden();
        } finally {
            await farm.close();
        }
    });
});
