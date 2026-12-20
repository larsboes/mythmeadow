import type { Page } from "@playwright/test";
import { GARDEN_PLOTS, RIVER_DYE_TERRACES, TRAIL_GATE, Zone } from "../src/domain/map";
import { species } from "../src/domain/species";
import { districtArena } from "../src/domain/district-arenas";
import { ferrySites } from "../src/domain/ferry-quest";
import { valleyAccess, routeTo, type ValleyPosition } from "../src/domain/valley-map";
import { Channel, Form, Stage } from "../src/domain/story";
import { courtApproach } from "../src/domain/willowbank";
import { expect, test, throttlePage } from "./browser-test";
import { chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { holdUntil, reachDistrict, selectDistrict, waitForTile } from "./map-route";

const tile = (zone: number, [x, z]: readonly [number, number]) => ({ zone, x, z });
const farmTile = (x: number, z: number) => ({ zone: Zone.Farm, x, z });
const quest = (page: Page) => page.locator("#chapter");
const board = (page: Page) => page.locator("#delivery-board");
const delivery = "Mira is bringing the crops.";
const objective = (page: Page) => quest(page).locator("#objective");
const guidance = (page: Page) => quest(page).locator("#market-status");
const companions = (page: Page) => page.locator("#companion-panel");
const trainingNotice = (page: Page) => companions(page).locator("#companion-training > [role='status']");
const rosterTags = (page: Page) => companions(page).locator(".training-party .list-row-tags .tag");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const mosskip = tile(Zone.Willowbank, species.find(({ key }) => key === "mosskip")!.tile!);
const terraces = tile(RIVER_DYE_TERRACES.zone, RIVER_DYE_TERRACES.tile);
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

async function followLead(page: Page, label: string, target: ValleyPosition) {
    await open(quest(page));
    await button(page, label).click();
    await waitForTile(page, target, 40_000);
    await open(quest(page));
}

async function restoreFerry(page: Page) {
    const { nessa, lens, alder } = ferrySites;
    await followLead(page, "Walk to Nessa", tile(nessa.zone, nessa.tile));
    await button(page, "Ask Nessa about the ferry").click();
    await followLead(page, "Walk to the ferry lens", tile(lens.zone, lens.tile));
    await button(page, "Lift the ferry lens from the reeds").click();
    await followLead(page, "Walk to Alder", tile(alder.zone, alder.tile));
    await button(page, "Test the signal with Alder").click();
    await followLead(page, "Walk to Nessa", tile(nessa.zone, nessa.tile));
    await button(page, "Light the creek landing").click();
    await expect(guidance(page)).toContainText("Build the Battle Pavilion");
}

async function prepareMossCourt(page: Page) {
    const town = page.locator("#valley-hub");
    await button(page, "Open Town & Bonds").click();
    const pavilion = town.locator(".list-row").filter({ hasText: "Battle Pavilion" });
    await pavilion.getByRole("button", { name: /^Build/ }).click();
    await expect(pavilion).toContainText("Built");
    await page.locator("#close-valley-hub").click();
    const [x, z] = GARDEN_PLOTS[0]!;
    await followLead(page, "Walk to the garden", farmTile(x - 1, z));
    await button(page, "Open Tools").click();
    for (const action of ["Plant plot", "Water plot", "Harvest plot"]) await button(page, action).click();
    await expect(page.locator("#inventory")).toHaveText("1");
    await open(quest(page));
    await button(page, "Open Town & Bonds").click();
    await town.locator("#hub-kitchen .list-row").filter({ hasText: "Herb & Fish Chowder" })
        .getByRole("button", { name: /^Cook/ }).click();
    await expect(page.locator("#inventory")).toHaveText("0");
    await page.locator("#close-valley-hub").click();
}

async function winMossCourt(page: Page) {
    const court = districtArena(Zone.Mistwood)!;
    await followLead(page, "Walk to Moss Court", tile(court.zone, court.tile));
    await button(page, "Open Companions").click();
    await expect(rosterTags(page)).toContainText(["Lv. 3", "30 XP"]);
    const enter = button(page, "Enter Moss Court");
    const notice = trainingNotice(page);
    await enter.click();
    for (const move of ["Strike", "Brace", "Strike", "Brace", "Brace"]) await button(page, move).click();
    await expect(notice).toContainText("Turn 5");
    await expect(notice).toContainText("Bramblefox is about to lunge");
    await button(page, "Strike").press("Enter");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("insight XP");
    await expect(notice).toContainText("Turn 6: Bramblefox’s lunge dealt 10 damage.");
    await expect(button(page, "Continue")).toBeFocused();
    await page.keyboard.press("Enter");
    await enter.click();
    await button(page, "Moss Hop").click();
    for (let turn = 0; turn < 3; turn++) await button(page, "Strike").click();
    await expect(companions(page)).toContainText("won and earned");
    await expect(notice).not.toContainText("Turn 6:");
    await open(quest(page));
    await expect(guidance(page)).toContainText("You won at Moss Court");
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

test("Rainmantle leads through the shared market, the Ferry Light, and Moss Court", async ({ page, browser }, info) => {
    test.setTimeout(180_000);
    const farm = await startFarmServer();
    const guestContext = await browser.newContext({ reducedMotion: "reduce" });
    try {
        await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
            value: { writeText: async (value: string) => sessionStorage.setItem("test:invite", value) },
        }));
        await startChapter(page, farm.url);
        await finishChapter(page, false);
        await open(page.locator("#game-menu"));
        await button(page, "Copy invite").click();
        const invite = await (await page.waitForFunction(() => sessionStorage.getItem("test:invite"))).jsonValue();
        if (!invite) throw new Error("Copy invite did not supply a URL.");
        const guest = await guestContext.newPage();
        await throttlePage(guest);
        await guest.goto(invite);
        await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await chooseCharacter(guest, "Jun");
        await button(guest, "Join farm").click();
        await open(quest(guest));
        await expect(objective(guest)).toHaveText("Chapter complete");
        await expect(guidance(guest)).toContainText("Follow the south farm path to Willowbank");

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

        await reachDistrict(guest, Zone.Willowbank, 20_000);
        await meetMosskip(guest);
        await expect(companions(guest).getByRole("button", { name: "Practice match" })).toHaveCount(0);
        await open(quest(guest));
        await page.bringToFront();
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
        for (const seat of [page, guest]) {
            await expect(guidance(seat)).toBeVisible();
            await expect(step(seat, "Win a Willowbank practice match")).toHaveAttribute("data-done", "true");
            await expect(step(seat, "Donate two crops at the market court")).toHaveAttribute("data-done", "false");
            await expect(step(seat, "Inspect the River-dye terraces")).toHaveAttribute("data-done", "false");
        }
        await page.screenshot({ path: info.outputPath("market-after-practice.png") });

        const court = tile(Zone.Willowbank, courtApproach);
        await walk(page, court);
        await page.keyboard.press("e");
        await expect(board(page).locator("li")).toHaveText([
            "Crops donated: 0/2", "Inspect the River-dye terraces", "Done: Win a Willowbank practice match",
        ]);
        await button(page, "Volunteer").click();
        await expect(board(page)).toContainText(delivery);
        await expect(quest(guest).getByText(delivery)).toBeVisible();
        await reachDistrict(page, Zone.Farm, 20_000);
        await expect(board(page)).toBeHidden();
        await open(quest(page));
        await expect(quest(page).getByText(delivery)).toBeVisible();
        await walk(guest, court);
        await open(board(guest));
        await expect(board(guest).getByText(delivery)).toBeVisible();
        await expect(button(guest, "Take over delivery")).toBeEnabled();
        await expect(button(guest, "Donate 2 crops")).toBeDisabled();
        await button(guest, "Take over delivery").click();
        await expect(quest(page)).toContainText("Jun is bringing the crops.");
        await button(guest, "Withdraw").click();
        await expect(quest(page)).not.toContainText("is bringing the crops.");
        await walk(page, farmTile(3, 5));
        await open(page.locator("#tools-panel"));
        const inventory = page.locator("#inventory");
        await expect(inventory).toHaveText("0");
        for (let i = 1; i <= 2; i++) {
            for (const action of ["Plant plot", "Water plot", "Harvest plot"]) await button(page, action).click();
            await expect(inventory).toHaveText(String(i));
        }
        await reachDistrict(page, Zone.Willowbank, 20_000);
        await walk(page, court);
        await open(board(page));
        await button(page, "Volunteer").click();
        await expect(board(guest).getByText(delivery)).toBeVisible();
        await open(quest(page));
        await expect(quest(page).getByText(delivery)).toBeVisible();
        await button(page, "Donate 2 crops").click();
        await expect(inventory).toHaveText("0");
        for (const seat of [page, guest]) {
            await open(board(seat));
            await expect(board(seat).locator("li").first()).toHaveText("Done: Crops donated: 2/2");
            await expect(board(seat)).not.toContainText(delivery);
            await expect(board(seat).getByRole("button")).toHaveCount(0);
            await open(quest(seat));
            await expect(quest(seat)).not.toContainText(delivery);
            await expect(step(seat, "Donate two crops at the market court")).toHaveAttribute("data-done", "true");
            await expect(guidance(seat).locator('.quest-steps li[data-done="false"]'))
                .toHaveText(["Inspect the River-dye terraces in southern Lantern Reach"]);
        }

        await reachDistrict(page, Zone.LanternReach, 20_000);
        await walk(page, terraces);
        await open(quest(page));
        await expect(objective(page)).toHaveText("The Ferry Light — Meet Nessa beside the southern landing.");
        await button(page, `Inspect ${RIVER_DYE_TERRACES.name}`).click();
        await open(quest(page));
        const restored = /Willowbank (market restored|night market is open)/;
        for (const seat of [page, guest]) {
            await expect(guidance(seat)).toBeVisible();
            await expect(guidance(seat)).toHaveText(restored);
        }
        await page.screenshot({ path: info.outputPath("market-and-ferry.png") });

        await guestContext.close();
        await farm.restart();
        await page.reload();
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, terraces, 8000);
        await open(quest(page));
        await expect(guidance(page)).toHaveText(restored);
        await open(companions(page));
        await expect(rosterTags(page)).toContainText(["Lv. 2", "10 XP"]);

        await open(quest(page));
        await restoreFerry(page);
        await prepareMossCourt(page);
        await winMossCourt(page);
        await page.screenshot({ path: info.outputPath("moss-court-handoff.png") });
    } finally {
        await guestContext.close();
        await farm.close();
    }
});
