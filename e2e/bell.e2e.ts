import type { Page } from "@playwright/test";
import { bellSites, Clue, echoed } from "../src/domain/bell";
import { regionLandmarks, Zone } from "../src/domain/map";
import { Channel, Form, Stage } from "../src/domain/story";
import { waitForTile } from "./map-route";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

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

// The room tests in src/tests/game/bell-journey.test.ts play both friends from the knock through the shrine, the reply,
// the proposals, a restart and the answer, and carry a gate call through Go online; these keep the bell's buttons and
// world labels at Home Farm.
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
