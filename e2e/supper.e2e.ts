import type { Page } from "@playwright/test";
import { Ferry } from "../src/domain/ferry-quest";
import { courtApproach } from "../src/domain/willowbank";
import { GARDEN_PLOTS, Zone } from "../src/domain/map";
import { species } from "../src/domain/species";
import { SupperStep, supperSeeds } from "../src/domain/supper";
import { waitForTile } from "./map-route";
import { decodePersonal } from "../src/domain/personal-save";
import { Channel, Form, Stage } from "../src/domain/story";
import { Market } from "../src/domain/valley-events";
import { addPacked } from "../src/domain/valley-items";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test, throttlePage } from "./browser-test";
import { chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { captureInvite, copyInvite } from "./invite";

const oldFarm = {
    version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
    discovered: 0, collectedForage: 0, market: Market.Open, harvested: true,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm },
};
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

async function grow(page: Page) {
    await click(page, "Walk to wild seeds");
    await waitForTile(page, { zone: Zone.Farm, x: supperSeeds[0], z: supperSeeds[1] }, 40_000);
    await open(page, "tools-panel");
    await page.getByRole("button", { name: "Gather Tea Leaf & Starbloom seeds" }).click();
    const seeds = page.getByLabel("Seed type");
    await expect(seeds.locator("option[value='2']")).toHaveText("Tea Leaf (2)");
    await open(page);
    await click(page, "Walk to the supper garden");
    await waitForTile(page, { zone: Zone.Farm, x: GARDEN_PLOTS[0]![0], z: GARDEN_PLOTS[0]![1] }, 8000);
    await open(page, "tools-panel");
    await seeds.selectOption("2");
    for (const name of ["Plant plot", "Water plot", "Harvest plot"]) await page.getByRole("button", { name }).click();
    await expect(page.locator("#inventory")).toHaveText("1");
}

async function cook(page: Page, name: string) {
    await open(page, "game-menu");
    await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
    const row = page.locator("#hub-kitchen .list-row").filter({ hasText: name });
    await row.getByRole("button", { name: /^Cook/ }).click();
    await expect(row).toContainText("×1");
    await page.locator("#close-valley-hub").click();
}

async function join(page: Page, guest: Page) {
    await guest.goto(await copyInvite(page));
    await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
    await chooseCharacter(guest, "Jun");
    await guest.getByRole("button", { name: "Join farm" }).click();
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

test("two cooks offer chowder at once and only one gives up a bowl", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const farm = await startFarmServer();
    const friend = await browser.newContext();
    try {
        const guest = await friend.newPage();
        await throttlePage(guest);
        const bowl = addPacked(0, 1, 1);
        for (const seat of [page, guest]) {
            await seat.addInitScript(profile => {
                if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify(profile));
            }, { homestead: { ...oldFarm, ferry: Ferry.Creek }, personal: seat === guest ? personalFixture({ dishBag: bowl, crops: 1 })
                : personalFixture({ roster: { activeSlot: 0, entries: [
                    { species: species.findIndex(s => s.key === "mosskip"), xp: 0, shiny: false },
                ] } }) });
        }
        await captureInvite(page);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await click(page, "Walk to Iona");
        await click(page, "Take Iona’s wish");
        await join(page, guest);
        for (const seat of [page, guest]) {
            await open(seat);
            await click(seat, "Walk to the Delivery board");
        }
        await open(page, "delivery-board");
        await board(page).getByRole("button", { name: "Tell Ellis Vale" }).click();
        await open(guest);
        await click(guest, "Walk to the creek light");
        await open(page);
        await grow(page);
        await click(guest, "Check the light");
        await click(guest, "Walk to Nessa");
        await click(guest, "Ask Nessa about supper");
        await open(page);
        await expect(quest(page)).toContainText("last boat");
        await cook(page, "Herb & Fish Chowder");
        for (const seat of [page, guest]) {
            await open(seat);
            await click(seat, "Walk to the Delivery board");
            await open(seat, "delivery-board");
        }
        for (const seat of [page, guest]) {
            await board(seat).getByRole("button", { name: "Save a bowl" }).click();
            await expect(board(seat)).toContainText("won’t get a serving boost or crowns");
            expect(await dishBag(seat)).toBe(bowl);
        }
        const cooks = [page, guest];
        const confirms = cooks.map(seat => board(seat).getByRole("button", { name: "Confirm: Save a bowl" }));
        for (const confirm of confirms) await expect(confirm).toBeEnabled();
        // Resolve both controls before dispatch so one replication cannot win during Playwright's actionability wait.
        const controls = await Promise.all(confirms.map(confirm => confirm.elementHandle()));
        await Promise.all(controls.map(control => control.evaluate(button => {
            if (!(button instanceof HTMLButtonElement) || !button.isConnected || button.disabled) throw new Error("Missing cook");
            button.click();
        })));
        for (const seat of cooks) {
            await expect(board(seat)).toContainText("Iona’s ribbon");
            await open(seat);
            await expect(quest(seat)).toContainText("Iona’s ribbon");
        }
        await expect.poll(async () => (await Promise.all(cooks.map(dishBag))).sort()).toEqual([0, bowl]);
        const bags = await Promise.all(cooks.map(dishBag));
        await guest.goto("about:blank");
        await page.goto("about:blank");
        await farm.restart();
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] }, 8000);
        await join(page, guest);
        await open(guest);
        await expect(quest(guest)).toContainText("Collect Nessa’s reply");
        await open(guest, "journal");
        await expect(guest.locator("#journal-entries")).toContainText(/Ellis kept a seat.*Collect Nessa’s reply/);
        expect(await Promise.all(cooks.map(dishBag))).toEqual(bags);
        await click(guest, "Walk to the Delivery board");
        await readReply(guest, "Nessa");
        await open(page);
        await expect(quest(page)).toContainText("ribbon from the river");
        await open(page, "journal");
        const journal = page.locator("#journal-entries");
        await expect(journal).toContainText("We read the reply with Iona at home.");
        await open(guest, "tools-panel");
        await guest.getByLabel("Farm decor").selectOption("1");
        await guest.getByRole("button", { name: "Place decor" }).click();
        await guest.getByRole("button", { name: /^Show off Garden Bench/ }).click();
        await open(guest);
        await click(guest, "Propose the Garden Bench");
        await expect(quest(page)).toContainText("Proposed: Home Farm");
        await click(page, "Walk to the supper spot");
        await click(page, "Confirm supper spot");
        await expect(journal).toContainText("Cook a Moonberry Tart");
        await cook(guest, "Moonberry Tart");
        await open(guest);
        await click(guest, "Add a Moonberry Tart");
        await expect(quest(guest)).toContainText("won’t get a serving boost or crowns");
        await click(guest, "Keep it");
        expect(await dishBag(guest)).toBe(bags[1]! + 1);
        await click(guest, "Add a Moonberry Tart");
        await click(guest, "Confirm: Add a Moonberry Tart");
        await expect(journal).toContainText("Moonberry Tart for everyone");
        for (const seat of cooks) {
            await expect(quest(seat)).toContainText("Moonberry Tart for everyone");
            await expect(seat.locator(".world-label").filter({ hasText: "Supper · Moonberry Tart" })).toBeVisible();
        }
        await expect.poll(() => dishBag(guest)).toBe(bags[1]);
    } finally {
        await friend.close();
        await farm.close();
    }
});
