import type { Page } from "@playwright/test";
import { regionLandmarks } from "../src/domain/map";
import { Channel, Form, Stage } from "../src/domain/story";
import { expect, test, throttlePage } from "./browser-test";
import { chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { captureInvite, copyInvite } from "./invite";

const bell = (page: Page) => page.locator("#bell-quest");
const click = (page: Page, name: string) => bell(page).getByRole("button", { name, exact: true }).click({ timeout: 40_000 });
async function quest(page: Page) {
    const panel = page.locator("#chapter");
    await expect(panel).toBeVisible();
    if (!await panel.evaluate((el: HTMLDetailsElement) => el.open)) await panel.locator("summary").first().click();
}

test("friends pair the two calls on a farm that already knows the shrine", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const farm = await startFarmServer();
    const friend = await browser.newContext();
    try {
        const homestead = {
            version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
            town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
            discovered: 2 ** regionLandmarks.length - 1, collectedForage: 0, market: 0, harvested: true,
            story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Reedwake, experience: 1, proposal: Channel.Farm },
        };
        await captureInvite(page);
        await page.addInitScript(value => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead: value }));
        }, homestead);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await quest(page);
        await expect(bell(page)).toContainText("One long knock from the farm beds");
        await expect(page.locator("#market-status")).toContainText("Willowbank");
        await click(page, "Walk to the farm beds");
        await click(page, "Follow the knock");
        await expect(bell(page)).toContainText("There used to be an answer");
        const guest = await friend.newPage();
        await throttlePage(guest);
        await guest.goto(await copyInvite(page));
        await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await chooseCharacter(guest, "Jun");
        await guest.getByRole("button", { name: "Join farm" }).click();
        await quest(guest);
        await quest(page);
        await click(page, "Walk to The bellstone");
        await click(guest, "Walk to Bellstilt");
        await click(page, "Listen at the bellstone");
        await expect(bell(guest)).toContainText("One long knock as the water rises");
        await expect(bell(page)).toContainText("Ask a friend");
        await click(guest, "Watch Bellstilt");
        for (const seat of [page, guest]) {
            await expect(bell(seat)).toContainText(/One long knock.*Two quick taps.*shuttered shrine/);
        }
        for (const seat of [page, guest]) await click(seat, "Walk to The shuttered shrine");
        await expect(bell(page).getByRole("button", { name: "Trace the creek map" })).toBeVisible({ timeout: 40_000 });
        await click(guest, "Trace the creek map");
        await expect(bell(page)).toContainText("One line runs from the bellstone");
        await click(page, "Read the worn key");
        for (const seat of [page, guest]) {
            await expect(bell(seat)).toContainText(/keepers shut the gates.*creatures could cross.*answer never came/);
        }
        await click(page, "Walk to the reed bank");
        await click(page, "Tap one long beat");
        await expect(bell(guest)).toContainText("Bellstilt stays still");
        await click(page, "Tap two quick beats");
        await expect(bell(guest)).toContainText("Bellstilt echoes");
        await expect(bell(page)).toContainText(/Iona can move the seedlings.*Nessa can warn travelers/);
        await click(guest, "Propose the farm gate");
        await expect(bell(page)).toContainText("Nessa can warn travelers first");
        await click(page, "Propose the beds");
        await expect(bell(guest)).toContainText("Iona can move the seedlings first");
        await click(page, "Walk to the beds");
        await click(page, "Hang the bell by the beds");
        await expect(bell(guest)).toContainText("The bell hangs by the beds");
        await expect(page.locator(".world-label").filter({ hasText: "Answering bell" })).toBeVisible();
    } finally {
        await friend.close();
        await farm.close();
    }
});
