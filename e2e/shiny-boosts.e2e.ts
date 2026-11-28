import { SHINY_BOOSTS, SHINY_ODDS } from "../src/domain/breeding";
import { GardenStage, gardenValue } from "../src/domain/garden";
import { SEEDS, STARBLOOM_SEED, Zone } from "../src/domain/map";
import { VALLEY_WORLD_EVENTS } from "../src/domain/valley-events";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { holdUntil, waitForTile } from "./map-route";

const { path, garden } = SHINY_BOOSTS;
const starbloom = SEEDS[STARBLOOM_SEED]!.name;
const farmTile = (x: number, z: number) => ({ zone: Zone.Farm, x, z });
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 3 });
const oddsLine = (bonus: number) => `Catch ${percent.format(SHINY_ODDS.catch + bonus)} · Hatch ${percent.format(SHINY_ODDS.hatch + bonus)}`;

test("forage and grow Starbloom, then Continue and harvest the shiny boost", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript((personal) => {
            const key = "fablefurrow:profile";
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ personal }));
        }, personalFixture({ [path.key]: path.points }));
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await waitForTile(page, farmTile(3, 4), 8_000);

        const tools = page.locator("#tools-panel > summary");
        const companions = page.locator("#companion-panel > summary");
        const odds = page.getByRole("region", { name: "Shiny odds" });
        const gardenAction = page.locator("#garden-action");
        const seeds = page.getByLabel("Seed type");
        const starbloomOption = seeds.locator(`option[value="${STARBLOOM_SEED}"]`);
        const stock = 1 + VALLEY_WORLD_EVENTS[path.key].bonus;

        await holdUntil(page, "ArrowDown", farmTile(3, 6));
        await holdUntil(page, "ArrowLeft", farmTile(0, 6));
        await tools.click();
        await page.getByRole("button", { name: `Gather Tea Leaf & ${starbloom} seeds` }).click();
        await expect(starbloomOption).toHaveText(`${starbloom} (${stock})`);
        await tools.click();

        await holdUntil(page, "ArrowRight", farmTile(3, 6));
        await page.keyboard.press("ArrowUp");
        await waitForTile(page, farmTile(3, 5), 2_500);
        await tools.click();
        await expect(gardenAction).toHaveText("Plant plot");
        // A fast selection and click must not use the seed from the previous room snapshot.
        await seeds.evaluate((select: HTMLSelectElement, seed) => {
            select.value = String(seed);
            select.dispatchEvent(new Event("change", { bubbles: true }));
            document.querySelector<HTMLButtonElement>("#garden-action")!.click();
        }, STARBLOOM_SEED);
        await expect(gardenAction).toHaveText("Water plot");
        await expect.poll(() => page.evaluate(() =>
            JSON.parse(localStorage.getItem("fablefurrow:profile") ?? "{}").homestead?.garden[0],
        )).toBe(gardenValue(STARBLOOM_SEED, GardenStage.Planted));
        await expect(starbloomOption).toHaveText(`${starbloom} (${stock - 1})`);
        await companions.click();
        await expect(odds).toContainText(`Garden: 0 ripe ${starbloom}`);
        await expect(odds).toContainText(oddsLine(path.bonus));

        await tools.click();
        await gardenAction.click();
        await expect(gardenAction).toHaveText("Harvest plot");
        await tools.click();
        await page.screenshot({ path: info.outputPath("ripe-starbloom.png") });

        await companions.click();
        const boosted = oddsLine(path.bonus + garden.perPlant);
        await expect(odds).toContainText(`Garden: 1 ripe ${starbloom}`);
        await expect(odds).toContainText("Explorer:");
        await expect(odds).toContainText(boosted);
        await page.screenshot({ path: info.outputPath("shiny-odds.png") });

        await farm.restart();
        await page.reload();
        await page.getByRole("button", { name: /^Continue/ }).click();
        await waitForTile(page, farmTile(3, 5), 8_000);
        await companions.click();
        await expect(odds).toContainText(boosted);
        await tools.click();
        await expect(starbloomOption).toHaveText(`${starbloom} (${stock - 1})`);
        await expect(gardenAction).toHaveText("Harvest plot");
        await gardenAction.click();
        await expect(gardenAction).toHaveText("Plant plot");
        await companions.click();
        await expect(odds).toContainText(`Garden: 0 ripe ${starbloom}`);
        await expect(odds).toContainText(oddsLine(path.bonus));
    } finally {
        await farm.close();
    }
});
