import type { Page } from "@playwright/test";
import { saveHomestead } from "../src/domain/homestead-save";
import { TRAIL_GATE, Zone } from "../src/domain/map";
import { species } from "../src/domain/species";
import { valleyAccess, routeTo, type ValleyPosition } from "../src/domain/valley-map";
import { Channel, Form, Stage } from "../src/domain/story";
import { courtApproach } from "../src/domain/willowbank";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { holdUntil, selectDistrict, waitForTile } from "./map-route";

const tile = (zone: number, [x, z]: readonly [number, number]) => ({ zone, x, z });
const farmTile = (x: number, z: number) => ({ zone: Zone.Farm, x, z });
const quest = (page: Page) => page.locator("#chapter");
const board = (page: Page) => page.locator("#delivery-board");
const objective = (page: Page) => quest(page).locator("#objective");
const guidance = (page: Page) => quest(page).locator("#market-status");
const companions = (page: Page) => page.locator("#companion-panel");
const trainingNotice = (page: Page) => companions(page).locator("#companion-training > [role='status']");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const mosskip = tile(Zone.Willowbank, species.find(({ key }) => key === "mosskip")!.tile!);
/** A farm whose first chapter ended on the Rainmantle branch, ready for the Willowbank handoff. */
const rainmantleChapter = saveHomestead({ garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 0, collectedForage: 0, market: 0, ferry: 0,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm }, harvested: true });
const roadDirections = { "-1,0": "ArrowLeft", "1,0": "ArrowRight", "0,-1": "ArrowUp", "0,1": "ArrowDown" } as const;

async function open(panel: ReturnType<typeof quest>) {
    if (!await panel.evaluate((el: HTMLDetailsElement) => el.open)) await panel.locator(":scope > summary").click();
}

/** Use the keyboard along an authored route; every leg ends on a confirmed room tile. */
async function walk(page: Page, target: ValleyPosition) {
    const [zone, x, z] = (await page.locator("#place-name").getAttribute("data-tile"))!.split(":").map(Number);
    const access = valleyAccess({ stage: Stage.Arrival, channel: Channel.Dry, form: Form.Rillkin, experience: 0, proposal: Channel.Dry });
    const route = routeTo({ zone: zone!, x: x!, z: z! }, target, access);
    expect(route, `Common walking route to ${JSON.stringify(target)}`).toBeDefined();
    // A diagonal crosses only open ground, so its two straight parts walk the same way with one key at a time.
    const steps = route!.flatMap(([dx, dz]) => dx && dz ? [[dx, 0], [0, dz]] as const : [[dx, dz]] as const);
    let at = { zone: zone!, x: x!, z: z! };
    for (let i = 0; i < steps!.length;) {
        const [dx, dz] = steps![i]!;
        let count = 1;
        while (steps![i + count]?.[0] === dx && steps![i + count]?.[1] === dz) count++;
        at = { zone: at.zone, x: at.x + dx * count, z: at.z + dz * count };
        const key = roadDirections[`${dx},${dz}` as keyof typeof roadDirections];
        if (count === 1) {
            await page.keyboard.press(key);
            await waitForTile(page, at, 2500);
        } else await holdUntil(page, key, at);
        i += count;
    }
}

async function startChapter(page: Page, url: string) {
    await page.goto(url);
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await button(page, "Create farm").click();
    await waitForTile(page, farmTile(3, 4), 8000);
    await open(quest(page));
}

async function finishChapter(page: Page, reedwake: boolean) {
    await expect(guidance(page)).toBeHidden();
    await walk(page, farmTile(2, 4));
    await button(page, "Talk to Iona").click();
    await walk(page, farmTile(5, 4));
    await button(page, "Examine tracks").click();
    await walk(page, farmTile(6, 4));
    await button(page, "Harvest").click();
    await walk(page, farmTile(5, 2));
    await open(quest(page));
    await button(page, "Leave the golden crop").click();
    await expect(objective(page)).toHaveText("Everyone step back from the flat stone.");
    await walk(page, farmTile(7, 4));
    await button(page, reedwake ? "Water the clearing" : "Water the farm").click();
    await button(page, "Confirm channel").click();
    await walk(page, farmTile(2, 4));
    await button(page, "Rest until morning").click();
    await walk(page, farmTile(reedwake ? 6 : 4, 4));
    if (reedwake) await walk(page, farmTile(7, 4));
    await button(page, "Inspect the new channel").click();
    await button(page, reedwake ? "Practice wading" : "Practice carrying water").click();
    await button(page, reedwake ? "Evolve into Reedwake" : "Evolve into Rainmantle").click();
    if (!reedwake) await walk(page, farmTile(4, 5));
    await expect(guidance(page)).toBeHidden();
    await button(page, reedwake ? "Lay a reed crossing" : "Water the dry bed").click();
    await expect(objective(page)).toHaveText("Chapter complete");
    await expect(quest(page).locator("#dialogue")).toContainText(reedwake ? "Reedwake made a crossing" : "Rainmantle watered the far beds");
    await expect(guidance(page)).toContainText("Follow the south farm path to Willowbank");
}

async function departForWillowbank(page: Page) {
    await open(quest(page));
    await button(page, "Open Valley map").click();
    const map = await selectDistrict(page, "Willowbank");
    await map.getByRole("button", { name: "Walk there" }).click();
    await waitForTile(page, tile(Zone.Willowbank, TRAIL_GATE), 20_000);
}

async function meetMosskip(page: Page) {
    await open(quest(page));
    await button(page, "Walk to Mosskip").click();
    await waitForTile(page, mosskip, 8_000);
    await expect(guidance(page)).toContainText("Befriend Mosskip in Companions");
    await button(page, "Open Companions").click();
    await expect(button(page, "Befriend Mosskip")).toBeEnabled();
}

test("Reedwake’s fresh chapter points to Willowbank and Mosskip", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        await startChapter(page, farm.url);
        await finishChapter(page, true);
        await page.screenshot({ path: info.outputPath("reedwake-handoff.png") });
        await departForWillowbank(page);
        await meetMosskip(page);
        const cards = button(page, "Field cards");
        await expect(cards).toBeHidden();
        await button(page, "Befriend Mosskip").click();
        await cards.click();
        const card = companions(page).getByRole("listitem").filter({ hasText: "Mosskip" });
        await expect(card).toContainText("Willowbank");
        await expect(card).toContainText("The flood marker");
        await expect(card.locator("canvas")).toHaveCount(2);
        await card.getByRole("button", { name: /Ping Willowbank/ }).click();
        await expect(card).toContainText("Willowbank pinged");
        await button(page, "Valley map").click();
        const map = await selectDistrict(page, "Willowbank");
        await expect(map.locator(".valley-map-detail")).toContainText("Ping: you");
    } finally {
        await farm.close();
    }
});

// The room test in src/tests/game/willowbank-journey.test.ts plays the shared market, Continue, the Ferry Light
// and Moss Court; this keeps the keyboard-driven practice match and the court board.
test("Rainmantle’s practice match plays from the keyboard and the court board lists the market tasks", async ({ page }, info) => {
    test.setTimeout(180_000);
    const farm = await startFarmServer();
    try {
        await page.addInitScript((homestead) => {
            if (!localStorage.getItem("mythmeadow:profile")) localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead }));
        }, rainmantleChapter);
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, farmTile(3, 4), 8000);
        await open(quest(page));
        await expect(objective(page)).toHaveText("Chapter complete");
        await expect(guidance(page)).toContainText("Follow the south farm path to Willowbank");

        await departForWillowbank(page);
        await meetMosskip(page);
        const training = companions(page);
        const notice = trainingNotice(page);
        const liveNotice = await notice.elementHandle();
        await button(page, "Befriend Mosskip").focus();
        await page.keyboard.press("Enter");
        await expect(training).toContainText("Roster 1/");
        const practice = button(page, "Practice match");
        await expect(practice).toBeFocused();
        await open(quest(page));
        await expect(guidance(page)).toContainText("Choose Practice match near Mosskip");

        await button(page, "Open Companions").click();
        await practice.focus();
        await page.keyboard.press("Enter");
        const strike = button(page, "Strike");
        const brace = button(page, "Brace");
        const spore = button(page, "Spore Mist");
        await expect(strike).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(brace).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(spore).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(notice).toContainText("Turn 1");
        await expect(spore).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Shift+Tab");
        await expect(strike).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(notice).toContainText("about to lunge");
        await expect(strike).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(brace).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(notice).toContainText("Turn 3");
        await expect(notice).not.toContainText("about to lunge");
        await expect(brace).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(strike).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(notice).toContainText("won and earned 10 XP");
        const continuePractice = training.getByRole("button", { name: "Continue", exact: true });
        await expect(continuePractice).toBeFocused();
        expect(await liveNotice.evaluate((element) => element.isConnected)).toBe(true);
        await page.keyboard.press("Enter");
        await expect(practice).toBeFocused();
        await open(quest(page));
        const step = (seat: Page, text: string) => guidance(seat).locator(".quest-steps li").filter({ hasText: text });
        await expect(guidance(page)).toBeVisible();
        await expect(step(page, "Win a Willowbank practice match")).toHaveAttribute("data-done", "true");
        await expect(step(page, "Donate two crops at the market court")).toHaveAttribute("data-done", "false");
        await expect(step(page, "Inspect the River-dye terraces")).toHaveAttribute("data-done", "false");
        await page.screenshot({ path: info.outputPath("market-after-practice.png") });

        await walk(page, tile(Zone.Willowbank, courtApproach));
        await page.keyboard.press("e");
        await expect(board(page).locator("li")).toHaveText([
            "Crops donated: 0/2", "Inspect the River-dye terraces", "Done: Win a Willowbank practice match",
        ]);
    } finally {
        await farm.close();
    }
});
