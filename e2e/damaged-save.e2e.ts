import { Database } from "bun:sqlite";
import { accountKeyStorage } from "../src/domain/cloud-save";
import { hashAccountKey } from "../src/server/cloud-api";
import { expect, test, throttlePage } from "./browser-test";
import { startFarmServer } from "./farm-server";

const damagedSaveNote = "Your farm save can’t be opened. Ask the host to restore it.";

test("a damaged server save shows a restore note instead of Continue", async ({ page, context }, info) => {
    const farm = await startFarmServer();
    const key = `home:${crypto.randomUUID()}`;
    const owner = hashAccountKey(key);
    const damage = '{"version":2';
    const seed = () => {
        using db = new Database(farm.databasePath);
        db.run("INSERT INTO homesteads (owner, data, revision) VALUES (?, ?, 1)", [owner, damage]);
    };
    try {
        seed();
        await page.addInitScript(({ storage, key }) => {
            localStorage.setItem(storage, key);
            localStorage.setItem("fablefurrow:profile", JSON.stringify({ hasHomestead: true }));
        }, { storage: accountKeyStorage, key });
        const checks: number[] = [];
        page.on("response", (response) => {
            if (new URL(response.url()).pathname === "/api/cloud-save" && response.request().method() === "GET") {
                checks.push(response.status());
            }
        });
        await page.goto(farm.url);
        await expect(page.locator("#status")).toHaveText(damagedSaveNote);
        await expect(page.getByRole("button", { name: /^Continue/ })).toHaveCount(0);
        expect(checks).toEqual([200]);
        await page.screenshot({ path: info.outputPath("damaged-save-start.png") });

        await page.getByRole("button", { name: "Cloud save" }).click();
        await page.getByRole("button", { name: "Restore save" }).click();
        await expect(page.locator("#cloud-status")).toContainText("save is damaged");
        await page.locator("#cloud-close").click();
        await expect(page.locator("#status")).toHaveText(damagedSaveNote);
        await expect(page.getByRole("button", { name: /^Continue/ })).toHaveCount(0);
        expect(checks).toEqual([200, 200]);

        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await expect(page.getByRole("button", { name: /^Continue/ })).toHaveCount(0);
        await page.getByRole("button", { name: "Fresh chapter (temporary)", exact: true }).click();
        await expect(page.locator("#place-name")).toHaveAttribute("data-tile", "0:3:4");

        await page.locator("#game-menu > summary").click();
        const code = (await page.locator("#room-code").innerText()).split(": ")[1];
        expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/u);
        // A second tab shares the damaged owner's key but the invite must not use it to claim a save.
        const friend = await context.newPage();
        await throttlePage(friend);
        await friend.goto(`${farm.url}?room=${code}`);
        await friend.getByRole("button", { name: /^Choose your character to join/ }).click();
        await friend.getByRole("button", { name: "Join farm", exact: true }).click();
        await expect(friend.locator("#place-name")).toHaveAttribute("data-tile", /^0:/);

        using db = new Database(farm.databasePath);
        expect(db.query("SELECT data, revision FROM homesteads WHERE owner = ?").get(owner)).toEqual({ data: damage, revision: 1 });
        console.info("Damaged save: 1 start lookup, 1 manual restore; fresh chapter and invite opened without claiming the damaged checkpoint.");
    } finally {
        await farm.close();
    }
});
