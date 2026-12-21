import { SHINY_BOOSTS } from "../src/domain/breeding";
import { GardenStage, gardenValue } from "../src/domain/garden";
import { SEEDS, STARBLOOM_SEED, Zone } from "../src/domain/map";
import { addPacked, seedBagSlot } from "../src/domain/valley-items";
import { personalFixture } from "../src/tests/fixtures/personal";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { waitForTile } from "./map-route";

const { path } = SHINY_BOOSTS;
const starbloom = SEEDS[STARBLOOM_SEED]!.name;
const farmTile = (x: number, z: number) => ({ zone: Zone.Farm, x, z });
const explorerOnly = "Catch 1 in 43 · Hatch 1 in 32";
const explorerAndPlant = "Catch 1 in 32 · Hatch 1 in 26";
const stock = 2;
const { field, slot } = seedBagSlot(STARBLOOM_SEED);

// The room test in src/tests/game/shiny-boosts.test.ts forages the seed, then carries the ripe plant through Continue.
test("the garden plants a quickly chosen Starbloom and the Shiny odds panel shows its boost", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        await page.addInitScript((personal) => {
            const key = "mythmeadow:profile";
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ personal }));
        }, personalFixture({ [path.key]: path.points, [field]: addPacked(0, slot, stock) }));
        await page.goto(farm.url);
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await waitForTile(page, farmTile(3, 4), 8_000);

        const tools = page.locator("#tools-panel > summary");
        const companions = page.locator("#companion-panel > summary");
        const odds = page.getByRole("region", { name: "Shiny odds" });
        const expectOdds = (probabilities: string, ripe: number) => expect(odds.locator("p")).toHaveText([
            probabilities,
            `Garden: ${ripe} ripe ${starbloom}`,
            `Explorer bonus: unlocked at ${path.points} points`,
            "Boosts are capped",
        ]);
        const gardenAction = page.locator("#garden-action");
        const seeds = page.getByLabel("Seed type");
        const starbloomOption = seeds.locator(`option[value="${STARBLOOM_SEED}"]`);

        await page.keyboard.press("ArrowDown");
        await waitForTile(page, farmTile(3, 5), 2_500);
        await tools.click();
        await expect(starbloomOption).toHaveText(`${starbloom} (${stock})`);
        await expect(gardenAction).toHaveText("Plant plot");
        // A fast selection and click must not use the seed from the previous room snapshot.
        await seeds.evaluate((select: HTMLSelectElement, seed) => {
            select.value = String(seed);
            select.dispatchEvent(new Event("change", { bubbles: true }));
            document.querySelector<HTMLButtonElement>("#garden-action")!.click();
        }, STARBLOOM_SEED);
        await expect(gardenAction).toHaveText("Water plot");
        await expect.poll(() => page.evaluate(() =>
            JSON.parse(localStorage.getItem("mythmeadow:profile") ?? "{}").homestead?.garden[0],
        )).toBe(gardenValue(STARBLOOM_SEED, GardenStage.Planted));
        await expect(starbloomOption).toHaveText(`${starbloom} (${stock - 1})`);
        await companions.click();
        await expectOdds(explorerOnly, 0);

        await tools.click();
        await gardenAction.click();
        await expect(gardenAction).toHaveText("Harvest plot");
        await tools.click();
        await page.screenshot({ path: info.outputPath("ripe-starbloom.png") });

        await companions.click();
        await expectOdds(explorerAndPlant, 1);
        await page.screenshot({ path: info.outputPath("shiny-odds.png") });

    } finally {
        await farm.close();
    }
});
