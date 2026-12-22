import type { Page } from "@playwright/test";
import { DISHES } from "../src/domain/dishes";
import { Ferry } from "../src/domain/ferry-quest";
import { courtApproach } from "../src/domain/willowbank";
import { Zone } from "../src/domain/map";
import { SupperStep, supperWord } from "../src/domain/supper";
import { waitForTile } from "./map-route";
import { decodePersonal } from "../src/domain/personal-save";
import { Channel, Form, Stage } from "../src/domain/story";
import { Market } from "../src/domain/valley-events";
import { addPacked } from "../src/domain/valley-items";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

const oldFarm = {
    version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
    discovered: 0, collectedForage: 0, market: Market.Open, harvested: true,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm },
};
/** A Home Farm tile one step south of the spawn. */
const spot = [3, 5] as const;
const tart = DISHES.findIndex(({ name }) => name === "Moonberry Tart");
const quest = (page: Page) => page.locator("#supper-quest");
const board = (page: Page) => page.locator("#supper-board");
const click = (page: Page, name: string) => quest(page).getByRole("button", { name, exact: true }).click({ timeout: 40_000 });
async function open(page: Page, id = "chapter") {
    const panel = page.locator(`#${id}`);
    await expect(panel).toBeVisible({ timeout: 40_000 });
    if (!await panel.evaluate((el: HTMLDetailsElement) => el.open)) await panel.locator(":scope > summary").click();
}
async function dishBag(page: Page) {
    const personal = await page.evaluate(() => JSON.parse(localStorage.getItem("mythmeadow:profile")!).personal as number[]);
    return decodePersonal(personal).dishBag;
}

async function cook(page: Page, name: string) {
    await open(page, "game-menu");
    await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
    const row = page.locator("#hub-kitchen .list-row").filter({ hasText: name });
    await row.getByRole("button", { name: /^Cook/ }).click();
    await expect(row).toContainText("×1");
    await page.locator("#close-valley-hub").click();
}

async function readReply(page: Page, keeper: string) {
    await open(page, "delivery-board");
    await board(page).getByRole("button", { name: `Collect ${keeper}’s reply` }).click();
    await open(page);
    await click(page, "Walk to Iona");
    await click(page, "Read the reply with Iona");
    await expect(quest(page)).toContainText("Next time, could we eat a little closer to the farm?");
}

test("Alder’s ridge reply comes home after Go online", async ({ page }) => {
    test.setTimeout(120_000);
    const farm = await startFarmServer();
    try {
        await page.addInitScript(profile => localStorage.setItem("mythmeadow:profile", JSON.stringify(profile)), {
            homestead: { ...oldFarm, ferry: Ferry.Ridge, supper: SupperStep.Harvested, supperSpot: 0 },
            personal: personalFixture({ crops: 1 }),
        });
        await page.goto(`${farm.url}?solo=1`);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await click(page, "Walk to the ridge light");
        await click(page, "Check the light");
        await click(page, "Walk to Alder");
        await click(page, "Ask Alder about supper");
        await expect(quest(page)).toContainText("One more cart");
        await open(page, "journal");
        await expect(page.locator("#journal-entries")).toContainText(/checked the ridge light.*Alder.*Save a bowl/);
        await cook(page, "Herb & Fish Chowder");
        await open(page);
        await click(page, "Walk to the Delivery board");
        await open(page, "delivery-board");
        await board(page).getByRole("button", { name: "Save a bowl" }).click();
        await board(page).getByRole("button", { name: "Confirm: Save a bowl" }).click();
        await expect(board(page)).toContainText("Collect Alder’s reply");
        await open(page, "game-menu");
        await page.getByRole("button", { name: "Go online", exact: true }).click();
        await expect(page.locator("#room-code")).toHaveText(/^Room code: [A-Z0-9]+$/);
        await waitForTile(page, { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] }, 8000);
        await expect(page.locator(".world-label").filter({ hasText: "Iona’s bowl" })).toBeVisible();
        await readReply(page, "Alder");
        await expect(quest(page)).toContainText("halfway up the ridge");
        await click(page, "Propose this tile");
        await expect(quest(page)).toContainText("for good");
        await click(page, "Confirm supper spot");
        await expect(quest(page)).toContainText("Cook a Moonberry Tart");
        await expect(page.locator(".world-label").filter({ hasText: "Supper invitation" })).toBeVisible();
    } finally { await farm.close(); }
});

test("an unlit route waits for The Ferry Light", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript(homestead => localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead })),
            { ...oldFarm, supper: SupperStep.Invited, supperSpot: 0 });
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await expect(quest(page)).toContainText("Finish The Ferry Light first");
        await expect(page.getByRole("button", { name: "Walk to Nessa" })).toBeVisible();
    } finally { await farm.close(); }
});

// The room test in src/tests/game/supper-journey.test.ts plays both cooks through the bowl race, the restart, the reply,
// the Garden Bench proposal and the tart; this keeps the tart confirmation and its label at the supper spot.
test("a cook keeps or confirms the Moonberry Tart and the supper spot shows it", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript(profile => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify(profile));
        }, { homestead: { ...oldFarm, ferry: Ferry.Creek, supper: SupperStep.Hosted, supperSpot: supperWord(...spot) },
            personal: personalFixture({ crops: 1 }) });
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await open(page, "journal");
        const journal = page.locator("#journal-entries");
        await expect(journal).toContainText("Cook a Moonberry Tart");
        await cook(page, "Moonberry Tart");
        const bag = await dishBag(page);
        expect(bag).toBe(addPacked(0, tart, 1));
        await page.keyboard.press("ArrowDown");
        await waitForTile(page, { zone: Zone.Farm, x: spot[0], z: spot[1] }, 8000);
        await open(page);
        await click(page, "Add a Moonberry Tart");
        await expect(quest(page)).toContainText("won’t get a serving boost or crowns");
        await click(page, "Keep it");
        expect(await dishBag(page)).toBe(bag);
        await click(page, "Add a Moonberry Tart");
        await click(page, "Confirm: Add a Moonberry Tart");
        await expect(journal).toContainText("Moonberry Tart for everyone");
        await expect(quest(page)).toContainText("Moonberry Tart for everyone");
        await expect(page.locator(".world-label").filter({ hasText: "Supper · Moonberry Tart" })).toBeVisible();
        await expect.poll(() => dishBag(page)).toBe(0);
    } finally { await farm.close(); }
});
