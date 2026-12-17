import type { Page } from "@playwright/test";
import { Zone } from "../src/domain/map";
import { test as browserTest, expect } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { holdUntil, reachDistrict, waitForTile } from "./map-route";

const test = browserTest.extend<{ farmUrl: string }>({
    farmUrl: async ({}, use) => {
        const farm = await startFarmServer();
        try { await use(farm.url); }
        finally { await farm.close(); }
    },
});

const place = (page: Page) => page.locator("#place-name");
const menu = (page: Page) => page.locator("#game-menu > summary");

async function enterFarm(page: Page, url: string) {
    await page.goto(url);
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 4 });
}

const dialogs = [
    { dialog: "valley-map", opener: "open-map", closer: "close-map", location: "farm" },
    { dialog: "valley-hub", opener: "open-valley-hub", closer: "close-valley-hub", location: "menu" },
    { dialog: "style-shop", opener: "visit-style-shop", closer: "close-style-shop", location: "menu" },
    { dialog: "cloud-save", opener: "open-cloud", closer: "cloud-close", location: "intro" },
    { dialog: "bond-visit", opener: "talk-villager", closer: "close-bond-visit", location: "willowbank" },
] as const;

for (const { dialog, opener, closer, location } of dialogs) {
    test(`${dialog} moves focus inside and returns it to its opener`, async ({ page, farmUrl }) => {
        if (location === "intro") await page.goto(farmUrl);
        else await enterFarm(page, farmUrl);
        if (location === "menu") await menu(page).click();
        if (location === "willowbank") {
            await reachDistrict(page, Zone.Willowbank, 20_000);
            await holdUntil(page, "ArrowDown", { zone: Zone.Willowbank, x: 6, z: 4 });
            await page.keyboard.press("ArrowLeft");
            await waitForTile(page, { zone: Zone.Willowbank, x: 5, z: 4 });
        }
        const trigger = page.locator(`#${opener}`);
        await expect(trigger).toBeVisible();
        await expect(trigger).not.toBeFocused();
        // Activation need not move focus first (e.g. the app's shortcuts call click()).
        await trigger.evaluate((button: HTMLButtonElement) => button.click());
        const modal = page.locator(`#${dialog}`);
        await expect(modal).toBeVisible();
        await expect(modal.locator(":focus")).toHaveCount(1);
        await page.locator(`#${closer}`).click();
        await expect(modal).toBeHidden();
        await expect(trigger).toBeFocused();
    });
}

async function openProbeDialog(page: Page) {
    // A native dialog unknown to the application, as a regression guard against lists of modal IDs.
    await page.evaluate(() => {
        const dialog = document.createElement("dialog");
        dialog.id = "probe-dialog";
        const button = document.createElement("button");
        button.textContent = "Test dialog";
        dialog.append(button);
        document.body.append(dialog);
        dialog.showModal();
    });
    return page.locator("#probe-dialog");
}

test("Escape closes the top dialog before the underlying dialog and HUD panel", async ({ page, farmUrl }) => {
    await enterFarm(page, farmUrl);
    await menu(page).click();
    const opener = page.locator("#open-valley-hub");
    await opener.click();
    const hub = page.locator("#valley-hub");
    await expect(hub).toBeVisible();
    const top = await openProbeDialog(page);
    await expect(top.getByRole("button")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(top).toBeHidden();
    await expect(hub).toBeVisible();
    await expect(page.locator("#game-menu")).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(hub).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#game-menu")).not.toHaveAttribute("open", "");
    await expect(menu(page)).toBeFocused();
});

test("Escape closes a HUD panel even when focus has left the HUD", async ({ page, farmUrl }) => {
    await enterFarm(page, farmUrl);
    await page.keyboard.press("t");
    const summary = page.locator("#tools-panel > summary");
    await expect(summary).toBeFocused();
    await summary.evaluate((element) => element.blur());
    await page.keyboard.press("Escape");
    await expect(page.locator("#tools-panel")).not.toHaveAttribute("open", "");
    await expect(summary).toBeFocused();
});

test("idle movement does not poll the DOM and an open dialog cancels a held direction", async ({ page, farmUrl }) => {
    await enterFarm(page, farmUrl);
    const polls = await page.evaluate(async () => {
        let count = 0;
        const query = document.querySelector;
        document.querySelector = new Proxy(query, {
            apply(target, receiver, args) {
                if (args[0] === "dialog[open]") count++;
                return Reflect.apply(target, receiver, args);
            },
        });
        try {
            for (let i = 0; i < 6; i++) await new Promise(resolve => requestAnimationFrame(resolve));
            return count;
        } finally {
            document.querySelector = query;
        }
    });
    expect(polls).toBe(0);
    await page.keyboard.down("ArrowDown");
    try {
        await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 });
        const dialog = await openProbeDialog(page);
        await expect(dialog).toBeVisible();
        await page.waitForTimeout(300);
        const tile = await place(page).getAttribute("data-tile");
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        // Keep holding through more than one cooldown after dismissal.
        await page.waitForTimeout(450);
        expect(await place(page).getAttribute("data-tile")).toBe(tile);
    } finally {
        await page.keyboard.up("ArrowDown");
    }
});

const movementDialogs = [
    { name: "the style shop", open: async (page: Page) => {
        await menu(page).click();
        await page.locator("#visit-style-shop").click();
        return page.locator("#style-shop");
    } },
    { name: "a newly added dialog", open: openProbeDialog },
];

for (const { name, open } of movementDialogs) {
    test(`holding a movement key does not walk while ${name} is open`, async ({ page, farmUrl }) => {
        await enterFarm(page, farmUrl);
        const modal = await open(page);
        await expect(modal).toBeVisible();
        await expect(modal.locator(":focus")).toHaveCount(1);
        const startingTile = "0:3:4";
        await expect(place(page)).toHaveAttribute("data-tile", startingTile);
        await page.keyboard.down("ArrowDown");
        try {
            // Hold through more than one normal movement interval and allow for room confirmation.
            await page.waitForTimeout(1000);
            await expect(place(page)).toHaveAttribute("data-tile", startingTile);
        } finally {
            await page.keyboard.up("ArrowDown");
        }
        await page.keyboard.press("Escape");
        await expect(modal).toBeHidden();
        await page.keyboard.press("ArrowDown");
        await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 });
    });
}
