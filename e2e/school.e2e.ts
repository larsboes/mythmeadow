import type { Page } from "@playwright/test";
import { Channel, Form, Stage } from "../src/domain/story";
import { bookSite, firstPage, lessonBook } from "../src/domain/school";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { waitForTile } from "./map-route";

const oldFarm = {
    version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
    discovered: 0, collectedForage: 0, market: 0, harvested: true,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm },
};
const quest = (page: Page) => page.locator("#school-quest");
const click = (page: Page, name: string) => quest(page).getByRole("button", { name, exact: true }).click({ timeout: 40_000 });
async function open(page: Page, id = "chapter") {
    const panel = page.locator(`#${id}`);
    await expect(panel).toBeVisible({ timeout: 40_000 });
    if (!await panel.evaluate((el: HTMLDetailsElement) => el.open)) await panel.locator(":scope > summary").click();
}

async function practice(page: Page, lesson: typeof lessonBook[number], turn: number) {
    const { zone, tile: [x, z], name } = lesson.venue;
    await click(page, `Walk to ${name}`);
    await waitForTile(page, { zone, x, z }, 40_000);
    await expect(quest(page)).toContainText(`Open ${name} here`);
    await open(page, "companion-panel");
    const panel = page.locator("#companion-panel");
    const move = (label: string) => panel.getByRole("button", { name: label, exact: true }).click();
    const notice = panel.locator("#companion-training > [role='status']");
    await move(`Enter ${name}`);
    for (let i = 1; i < turn; i++) {
        await move("Brace");
        await expect(notice).toContainText(`Turn ${i} ·`);
    }
    await expect(notice).toContainText("is about to lunge");
    await move("Brace");
    await expect(notice).toContainText(`Turn ${turn} ·`);
    const strike = panel.getByRole("button", { name: "Strike", exact: true });
    const done = panel.getByRole("button", { name: "Continue", exact: true });
    for (let i = turn + 1; i <= 12 && !await done.isVisible(); i++) {
        await strike.click();
        await expect(notice).toContainText(new RegExp(`Turn ${i} ·|won|insight XP`));
    }
    await done.click();
    await expect(panel.getByRole("button", { name: `Enter ${name}` })).toBeVisible();
    await open(page);
}

test("Go online keeps a practiced page and leaves the other waiting at the cottage", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const reed = lessonBook[0]!;
        const lantern = lessonBook[1]!;
        await page.addInitScript(homestead => localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead })),
            { ...oldFarm, lessons: firstPage | reed.bit | lantern.bit, practiced: reed.bit, pinnedLesson: reed.id });
        await page.goto(`${farm.url}?solo=1`);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await expect(quest(page)).toContainText(reed.pupil);
        await open(page, "game-menu");
        await page.getByRole("button", { name: "Go online", exact: true }).click();
        await expect(page.locator("#room-code")).toHaveText(/^Room code: [A-Z0-9]+$/);
        await waitForTile(page, bookSite, 8000);
        await open(page);
        await expect(quest(page)).toContainText(reed.pupil);
        await expect(quest(page)).toContainText("Still waiting for a pupil: Lantern Steps");
        await click(page, "Propose Lantern Steps");
        await click(page, "Pin Lantern Steps");
        await expect(quest(page)).toContainText("Befriend a companion first");
        await expect(quest(page)).toContainText(reed.pupil);
    } finally { await farm.close(); }
});

// The room test in src/tests/game/school-journey.test.ts plays both readers through two pages, the proposal, the pin,
// a restart and the pupil's note; this keeps the lesson book's label and one bout through the battle panel.
test("the lesson book opens at the cottage and a braced lunge at Reed Ring writes its page", async ({ page }) => {
    test.setTimeout(180_000);
    const farm = await startFarmServer();
    try {
        await page.addInitScript(profile => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify(profile));
        }, { homestead: oldFarm, personal: personalFixture({ roster: { activeSlot: 0, entries: [
            { species: 0, xp: 0, shiny: false },
        ] } }) });
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await expect(quest(page)).toContainText("little Mosskip");
        await click(page, "Walk to Iona’s cottage");
        await click(page, "Start the lesson book");
        await expect(page.locator(".world-label").filter({ hasText: "Lesson book" })).toBeVisible();
        await open(page);
        const reed = lessonBook[0]!;
        await practice(page, reed, 3);
        await expect(quest(page)).toBeVisible();
        await expect(quest(page)).toContainText(reed.tip);
        await expect(quest(page).locator("li")).toHaveCount(1);
    } finally {
        await farm.close();
    }
});
