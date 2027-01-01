import type { Page } from "@playwright/test";
import { regionLandmarks } from "../src/domain/map";
import { Channel, Form, Stage } from "../src/domain/story";
import { bookSite, firstPage, lessonBook } from "../src/domain/school";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test } from "./browser-test";
import { surroundingDistricts } from "../src/domain/valley-map";
import { startFarmServer } from "./farm-server";
import { reachDistrict, waitForScenery, waitForTile } from "./map-route";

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

// The room test in src/tests/game/school-journey.test.ts practices a page alone, carries it through Go online and pins the
// next one beside a guest; this keeps the written pages and the Propose and Pin buttons.
test("Quest lists the written pages and pins a proposed one from the cottage path", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const reed = lessonBook[0]!;
        const lantern = lessonBook[1]!;
        await page.addInitScript(homestead => localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead })),
            { ...oldFarm, lessons: firstPage | reed.bit | lantern.bit, practiced: reed.bit, pinnedLesson: reed.id });
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, bookSite, 8000);
        await open(page);
        await expect(quest(page).locator("li")).toHaveCount(2);
        await expect(quest(page)).toContainText(reed.pupil);
        await expect(quest(page)).toContainText("Still waiting for a pupil: Lantern Steps");
        await click(page, "Propose Lantern Steps");
        await click(page, "Pin Lantern Steps");
        await expect(quest(page)).toContainText("Befriend a companion first");
        await expect(quest(page)).toContainText(reed.pupil);
    } finally { await farm.close(); }
});

// The same room test plays both readers through two rings, the proposal, the pin, a restart and the pupil's note; this
// keeps the lesson book's label, the prompt at the ring and a page written from the battle panel.
test("the lesson book opens at the cottage and a braced lunge at Reed Ring writes its page", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript(profile => localStorage.setItem("mythmeadow:profile", JSON.stringify(profile)), {
            homestead: { ...oldFarm, discovered: 2 ** regionLandmarks.length - 1 },
            personal: personalFixture({ roster: { activeSlot: 0, entries: [{ species: 0, xp: 0, shiny: false }] } }),
        });
        await page.goto(`${farm.url}?perf=1`);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await open(page);
        await expect(quest(page)).toContainText("little Mosskip");
        await click(page, "Walk to Iona’s cottage");
        await click(page, "Start the lesson book");
        await expect(page.locator(".world-label").filter({ hasText: "Lesson book" })).toBeVisible();

        const { venue: { zone, tile: [x, z], name }, tip } = lessonBook[0]!;
        await reachDistrict(page, zone, 8000);
        await waitForScenery(page, surroundingDistricts(zone));
        await open(page);
        await click(page, `Walk to ${name}`);
        await waitForTile(page, { zone, x, z }, 40_000);
        await expect(quest(page)).toContainText(`Open ${name} here`);
        await open(page, "companion-panel");
        const panel = page.locator("#companion-panel");
        const move = (label: string) => panel.getByRole("button", { name: label, exact: true }).click();
        const notice = panel.locator("#companion-training > [role='status']");
        await move(`Enter ${name}`);
        for (const turn of [1, 2]) {
            await move("Brace");
            await expect(notice).toContainText(`Turn ${turn} ·`);
        }
        await expect(notice).toContainText("is about to lunge");
        await move("Brace");
        await expect(notice).toContainText("Turn 3 ·");
        await open(page);
        await expect(quest(page)).toContainText(tip);
        await expect(quest(page).locator("li")).toHaveCount(1);
    } finally {
        await farm.close();
    }
});
