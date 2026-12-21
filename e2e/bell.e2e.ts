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

// The room test in src/tests/game/bell-journey.test.ts plays both friends from the knock through the shrine, the reply,
// the proposals, a restart and the answer; these keep the bell's buttons and world labels at Home Farm.
test("the bell hangs by the beds from Quest with its label, then takes a call", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript(value => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead: value }));
        }, { ...oldFarm, bellClues: echoed, bellSite: 0, callPending: 0 });
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await quest(page);
        await expect(bell(page)).toContainText(/Iona can move the seedlings.*Nessa can warn travelers/);
        await click(page, "Propose the beds");
        await expect(bell(page)).toContainText("Iona can move the seedlings first");
        // The spawn is one step from the beds, close enough to hang the bell without walking.
        const [x, z] = bellSites.find(site => site.key === "beds")!.tile;
        await waitForTile(page, { zone: Zone.Farm, x, z: z - 1 }, 8000);
        await click(page, "Hang the bell by the beds");
        await expect(bell(page)).toContainText("The bell hangs by the beds");
        await expect(page.locator(".world-label").filter({ hasText: "Answering bell" })).toBeVisible();
        await click(page, "Leave a call");
        await expect(bell(page)).toContainText("Leave it for a friend");
        await expect(bell(page).getByRole("button")).toHaveCount(0);
    } finally {
        await farm.close();
    }
});

test("an answered call echoes at home until someone leaves the next one", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript(value => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead: value }));
        }, { ...oldFarm, bellClues: echoed | Clue.Answered, bellSite: 1, callPending: 0 });
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await quest(page);
        await expect(bell(page)).toContainText("Reedwake repeats the reply");
        const echo = page.locator(".world-label").filter({ hasText: "Tap, tap!" });
        await expect(echo).toBeVisible();
        await click(page, "Leave a call");
        await expect(bell(page)).toContainText("Leave it for a friend");
        await expect(echo).toHaveCount(0);
    } finally {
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
