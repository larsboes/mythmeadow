import type { Page } from "@playwright/test";
import { DISHES } from "../src/domain/dishes";
import { Ferry } from "../src/domain/ferry-quest";
import { courtApproach } from "../src/domain/willowbank";
import { regionLandmarks, SPAWN_TILES, Zone } from "../src/domain/map";
import { SupperStep, supperWord } from "../src/domain/supper";
import { reachDistrict, waitForScenery, waitForTile } from "./map-route";
import { decodePersonal } from "../src/domain/personal-save";
import { Channel, Form, Stage } from "../src/domain/story";
import { Market } from "../src/domain/valley-events";
import { addPacked } from "../src/domain/valley-items";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test } from "./browser-test";
import { surroundingDistricts } from "../src/domain/valley-map";
import { startFarmServer } from "./farm-server";

const oldFarm = {
    version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
    discovered: 0, collectedForage: 0, market: Market.Open, harvested: true,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm },
};
/** A Home Farm tile one step south of the spawn. */
const spot = [3, 5] as const;
const home = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
const chowder = DISHES.findIndex(({ name }) => name === "Herb & Fish Chowder");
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

// The room test in src/tests/game/supper-journey.test.ts plays the ridge light, Alder, the reply and the supper spot; this
// keeps the Delivery board's confirmation and the switch to an online room from outside Home Farm.
test("a bowl saved at the Delivery board is still there after Go online", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript(profile => localStorage.setItem("mythmeadow:profile", JSON.stringify(profile)), {
            homestead: { ...oldFarm, discovered: 2 ** regionLandmarks.length - 1, ferry: Ferry.Ridge, supper: SupperStep.Ready, supperSpot: 0 },
            personal: personalFixture({ dishBag: addPacked(0, chowder, 1) }),
        });
        await page.goto(`${farm.url}?solo=1&perf=1`);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, home, 8000);
        await reachDistrict(page, Zone.Willowbank, 8000);
        await waitForScenery(page, surroundingDistricts(Zone.Willowbank));
        await open(page);
        await click(page, "Walk to the Delivery board");
        const court = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] };
        await waitForTile(page, court, 20_000);
        await open(page, "delivery-board");
        await board(page).getByRole("button", { name: "Save a bowl" }).click();
        await board(page).getByRole("button", { name: "Confirm: Save a bowl" }).click();
        await expect(board(page)).toContainText("Collect Alder’s reply");
        await open(page, "game-menu");
        await page.getByRole("button", { name: "Go online", exact: true }).click();
        await expect(page.locator("#room-code")).toHaveText(/^Room code: [A-Z0-9]+$/);
        await waitForTile(page, court, 8000);
        await expect(page.locator(".world-label").filter({ hasText: "Iona’s bowl" })).toBeVisible();
        await open(page, "delivery-board");
        await board(page).getByRole("button", { name: "Collect Alder’s reply" }).click();
        await open(page);
        await expect(quest(page)).toContainText("Read it with Iona at Home Farm");
        expect(await dishBag(page)).toBe(0);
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
