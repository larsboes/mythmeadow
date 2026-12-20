import type { Page } from "@playwright/test";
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
            }, { homestead: oldFarm, personal: personalFixture({ dishBag: bowl }) });
        }
        await captureInvite(page);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await click(page, "Walk to Iona");
        await click(page, "Take Iona’s wish");
        await guest.goto(await copyInvite(page));
        await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await chooseCharacter(guest, "Jun");
        await guest.getByRole("button", { name: "Join farm" }).click();
        for (const seat of [page, guest]) {
            await open(seat);
            await click(seat, "Walk to the Delivery board");
        }
        await open(page, "delivery-board");
        await board(page).getByRole("button", { name: "Tell Ellis Vale" }).click();
        await open(guest, "delivery-board");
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
    } finally {
        await friend.close();
        await farm.close();
    }
});
