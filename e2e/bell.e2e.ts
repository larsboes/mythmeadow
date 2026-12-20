import type { Page } from "@playwright/test";
import { bellSites, Clue, echoed } from "../src/domain/bell";
import { FARM_GATE, regionLandmarks, Zone } from "../src/domain/map";
import { Channel, Form, Stage } from "../src/domain/story";
import { personalFixture } from "../src/tests/fixtures/personal";
import { waitForTile } from "./map-route";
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

const oldFarm = {
    version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
    discovered: 2 ** regionLandmarks.length - 1, collectedForage: 0, market: 0, harvested: true,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Reedwake, experience: 1, proposal: Channel.Farm },
};

async function join(page: Page, guest: Page) {
    await guest.goto(await copyInvite(page));
    await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
    await chooseCharacter(guest, "Jun");
    await guest.getByRole("button", { name: "Join farm" }).click();
    await quest(guest);
    await quest(page);
}

test("friends pair two calls at known landmarks and answer Iona after Continue", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const farm = await startFarmServer();
    const friend = await browser.newContext();
    try {
        await captureInvite(page);
        await page.addInitScript(value => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead: value }));
        }, oldFarm);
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
        await join(page, guest);
        await click(page, "Walk to the bellstone");
        await click(guest, "Walk to Bellstilt");
        await click(page, "Listen at the bellstone");
        await expect(bell(guest)).toContainText("One long knock as the water rises");
        await expect(bell(page)).toContainText("Ask a friend");
        await click(guest, "Watch Bellstilt");
        for (const seat of [page, guest]) {
            await expect(bell(seat)).toContainText(/One long knock.*Two quick taps.*shuttered shrine/);
        }
        for (const seat of [page, guest]) await click(seat, "Walk to the shuttered shrine");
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
        const [x, z] = bellSites.find(site => site.key === "beds")!.tile;
        const beds = { zone: Zone.Farm, x, z };
        await waitForTile(page, beds, 8000);
        await click(page, "Hang the bell by the beds");
        await expect(bell(guest)).toContainText("The bell hangs by the beds");
        await expect(page.locator(".world-label").filter({ hasText: "Answering bell" })).toBeVisible();
        await click(page, "Leave a call");
        await expect(bell(page)).toContainText("Leave it for a friend");
        await expect(bell(guest)).toContainText("Answer from the garden");
        await expect(bell(page).getByRole("button")).toHaveCount(0);

        await guest.goto("about:blank");
        await page.goto("about:blank");
        await farm.restart();
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, beds, 8000);
        await quest(page);
        await expect(bell(page)).toContainText("Answer from the garden");
        await join(page, guest);
        const journal = page.locator("#journal-entries");
        await page.locator("#journal > summary").click();
        await expect(journal).toBeVisible();
        await expect(journal).toContainText(/One long knock as the water rises.*Two quick taps.*keepers shut the gates/);
        await expect(journal).toContainText("One long knock still waits. Answer Iona from the garden.");
        await click(guest, "Answer Iona with two quick taps");
        await expect(journal).toContainText("Iona heard the answer. Reedwake repeated it at home: Tap, tap!");
        await expect(journal).not.toContainText("still waits");
        for (const seat of [page, guest]) {
            await expect(bell(seat)).toContainText("Reedwake repeats the reply");
        }
        await expect(page.locator(".world-label").filter({ hasText: "Tap, tap!" })).toBeVisible();
        await click(page, "Leave a call");
        await expect(bell(guest)).toContainText("Answer from the garden");
        await expect(page.locator(".world-label").filter({ hasText: "Tap, tap!" })).toHaveCount(0);
        await expect(journal).toContainText("One long knock still waits.");
    } finally {
        await friend.close();
        await farm.close();
    }
});

test("Go online carries Rainmantle’s gate call to a friend at the lookout", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const farm = await startFarmServer();
    const friend = await browser.newContext();
    try {
        const homestead = { ...oldFarm, bellClues: echoed ^ Clue.Reply, bellSite: 0, callPending: 0,
            story: { ...oldFarm.story, form: Form.Rainmantle, experience: 2 } };
        await captureInvite(page);
        await page.addInitScript(profile => localStorage.setItem("mythmeadow:profile", JSON.stringify(profile)),
            { homestead, personal: personalFixture({ crops: 3 }) });
        await page.goto(`${farm.url}?solo=1`);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await quest(page);
        await click(page, "Walk to the dry bed");
        await click(page, "Drip two quick beats");
        await click(page, "Propose the farm gate");
        await click(page, "Walk to the farm gate");
        const gate = { zone: Zone.Farm, x: FARM_GATE[0], z: FARM_GATE[1] };
        await waitForTile(page, gate, 40_000);
        await click(page, "Hang the bell by the farm gate");
        await click(page, "Leave a call");
        await expect(bell(page)).toContainText("Nessa");
        await page.locator("#game-menu > summary").click();
        await page.getByRole("button", { name: "Go online", exact: true }).click();
        await expect(page.locator("#room-code")).toHaveText(/^Room code: [A-Z0-9]+$/);
        await waitForTile(page, gate, 8000);
        await expect(page.locator("#inventory")).toHaveText("3");
        await quest(page);
        const guest = await friend.newPage();
        await throttlePage(guest);
        await join(page, guest);
        await expect(guest.locator("#inventory")).toHaveText("0");
        await click(guest, "Walk to Willowbank’s Ferry lookout");
        await click(guest, "Answer Nessa with two quick taps");
        for (const seat of [page, guest]) {
            await expect(bell(seat)).toContainText("Drip, drip! At Home Farm, Rainmantle repeats the reply. Nessa heard it.");
        }
    } finally {
        await friend.close();
        await farm.close();
    }
});
