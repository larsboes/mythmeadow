import { expect, test as base, type Page } from "@playwright/test";
import { personalBaseLength } from "../src/domain/personal-save";
import { species } from "../src/domain/progression";
import { startFarmServer } from "./farm-server";

const test = base.extend<{ farm: Awaited<ReturnType<typeof startFarmServer>> }>({
    farm: async ({}, use) => {
        const farm = await startFarmServer();
        try {
            await use(farm);
        } finally {
            await farm.close();
        }
    },
});

const location = (page: Page) => page.locator("#place-name");
const crops = (page: Page) => page.locator("#inventory");
const harvest = (page: Page) => page.getByRole("button", { name: "Harvest", exact: true });

async function enterFarm(page: Page, action: "Create farm" | "Join farm") {
    const picker = action === "Join farm" ? /^Choose your character to join/ : /^Enter the Valley/;
    await page.getByRole("button", { name: picker }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
    await expect(location(page)).toHaveText("Home Farm");
    await expect(location(page)).toBeVisible();
}

async function walkToCrop(page: Page) {
    // From either spawn, step onto the crop's row. The crop blocks further eastward movement.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.down("ArrowRight");
    try {
        await expect(harvest(page)).toBeEnabled();
    } finally {
        await page.keyboard.up("ArrowRight");
    }
}

test("Continue restores the confirmed district and harvest after the server restarts", async ({ page, farm }) => {
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    await walkToCrop(page);
    await harvest(page).click();
    await expect(crops(page)).toHaveText("1");

    await page.getByRole("button", { name: "Valley map", exact: true }).click();
    const map = page.getByRole("dialog", { name: "Valley map" });
    await map.getByRole("button", { name: /^Willowbank/ }).click();
    await map.getByRole("button", { name: "Walk there", exact: true }).click();
    await expect(location(page)).toHaveText("Willowbank");

    // Disconnect cleanly without clearing the browser's saved profile.
    await page.goto("about:blank");
    await farm.restart();
    await page.goto(farm.url);
    await page.getByRole("button", { name: /^Continue/ }).click();
    await expect(location(page)).toHaveText("Willowbank");
    await expect(crops(page)).toHaveText("1");
});

test("the valley map distinguishes a gate unlocked by an owned companion from locked gates", async ({ page, farm }) => {
    await page.setViewportSize({ width: 390, height: 650 });
    const personal = Array<number>(personalBaseLength).fill(0);
    const owned = (key: string) => 1 << species.findIndex((creature) => creature.key === key);
    personal[12] = owned("mosskip") | owned("bramblefox"); // Mosskip stays the active partner.
    await page.addInitScript((personal) => localStorage.setItem("fablefurrow:profile", JSON.stringify({ personal })), personal);
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    await page.getByRole("button", { name: "Valley map", exact: true }).click();

    const map = page.getByRole("dialog", { name: "Valley map" });
    const selectDistrict = (name: string) => map.locator(".map-region-node").filter({ has: page.getByText(name, { exact: true }) }).click();
    await selectDistrict("Briarwood Vale");
    const gates = map.getByRole("list", { name: "Ability gates" });
    await expect(gates).toHaveText("Briar gap · Passable · Requires Bramblefox");
    await expect(gates).toBeInViewport({ ratio: 1 });
    await expect(map.locator('.map-gate-pin[data-passable="true"]')).toHaveAttribute("title", "Briar gap");
    await expect(map.locator('.map-gate-pin[data-passable="false"]')).toHaveCount(3);

    await selectDistrict("Frostpeak Pass");
    await expect(gates).toHaveText("Frost drift · Locked · Requires Cindernewt");
});

test("an invited guest sees the owner harvest the shared crop without receiving it", async ({ page, farm, browser }) => {
    // Capture the invite from the real button without using the machine's clipboard.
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
        await guest.goto(invite);
        await enterFarm(guest, "Join farm");
        await walkToCrop(guest);
        await walkToCrop(page);
        await expect(crops(guest)).toHaveText("0");

        await harvest(page).click();
        await expect(crops(page)).toHaveText("1");
        await expect(harvest(guest)).toBeHidden();
        await expect(crops(guest)).toHaveText("0");
    } finally {
        await guestContext.close();
    }
});
