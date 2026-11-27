/**
 * Screenshot the game in headless Chromium against a disposable room server.
 *
 *   bun scripts/scene-shot.ts [options] [district names...]
 *
 * Options:
 *   --out <prefix>    File prefix (default: test-results/shot). Writes <prefix>-farm.png and one PNG per district.
 *   --keys <steps>    Key presses after each arrival, such as "ArrowUp*9,ArrowRight*2".
 *   --zoom <n>        Mouse-wheel notches to zoom out (default 0).
 *   --settle <ms>     Wait before each screenshot (default 2500).
 *   --map             Also capture the valley map dialog.
 *   --perf            Print terrain and frame timings from the ?perf=1 marks.
 *
 * Districts are reached on foot, or by fast travel once discovered, in the order given.
 */
import { chromium, type Page } from "@playwright/test";
import { startFarmServer } from "../e2e/farm-server";

const args = process.argv.slice(2);
const option = (name: string) => {
    const index = args.indexOf(`--${name}`);
    return index < 0 ? undefined : args.splice(index, 2)[1];
};
const flag = (name: string) => {
    const index = args.indexOf(`--${name}`);
    if (index >= 0) args.splice(index, 1);
    return index >= 0;
};
const out = option("out") ?? "test-results/shot";
const keys = (option("keys") ?? "").split(",").filter(Boolean);
const zoom = Number(option("zoom") ?? 0);
const settle = Number(option("settle") ?? 2500);
const captureMap = flag("map");
const perf = flag("perf");
const districts = args;

const file = (name: string) => `${out}-${name.replace(/\W+/g, "_")}.png`;

async function walkTo(page: Page, name: string) {
    await page.getByRole("button", { name: "Valley map", exact: true }).click();
    const map = page.getByRole("dialog", { name: "Valley map" });
    await map.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await map.getByRole("button", { name: /^(Walk there|Fast travel)$/ }).click();
    await page.locator("#place-name").filter({ hasText: name }).waitFor({ timeout: 120_000 });
}

async function capture(page: Page, name: string) {
    for (const step of keys) {
        const [key, count = "1"] = step.split("*");
        for (let i = 0; i < Number(count); i++) {
            await page.keyboard.press(key!);
            await page.waitForTimeout(260);
        }
    }
    if (zoom) {
        await page.mouse.move(640, 420);
        for (let i = 0; i < zoom; i++) {
            await page.mouse.wheel(0, 120);
            await page.waitForTimeout(60);
        }
    }
    await page.waitForTimeout(settle);
    await page.screenshot({ path: file(name) });
    console.log(file(name));
}

const farm = await startFarmServer();
const browser = await chromium.launch();
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on("pageerror", (error) => console.error("page error:", error.message));
    await page.goto(farm.url + (perf ? "?perf=1" : ""));
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await page.locator("#place-name").filter({ hasText: "Home Farm" }).waitFor();
    await capture(page, "farm");
    for (const name of districts) {
        await walkTo(page, name);
        await capture(page, name);
    }
    if (captureMap) {
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        await page.waitForTimeout(600);
        await page.getByRole("dialog", { name: "Valley map" }).screenshot({ path: file("map") });
        console.log(file("map"));
    }
    if (perf) {
        const marks = await page.evaluate(() => performance.getEntriesByType("measure")
            .filter(({ name }) => /terrain|frame/.test(name))
            .map((mark) => ({ name: mark.name, ms: mark.duration, detail: JSON.stringify((mark as PerformanceMeasure).detail ?? "") })));
        const groups = new Map<string, number[]>();
        for (const { name, ms, detail } of marks) groups.set(`${name} ${detail}`, [...groups.get(`${name} ${detail}`) ?? [], ms]);
        for (const [key, values] of [...groups].sort()) {
            console.log(`${key}  n=${values.length}  max=${Math.max(...values).toFixed(0)}ms  sum=${values.reduce((a, b) => a + b, 0).toFixed(0)}ms`);
        }
    }
} finally {
    await browser.close();
    await farm.close();
}
