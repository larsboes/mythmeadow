import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import guide from "./src/lib/generated/guide.json";

// Test the production artifact under its Pages prefix, without a running game or client JS.
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
try {
    const base = new URL(server.resolvedUrls!.local[0]!);
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    expect(base.pathname).toBe("/mythmeadow/");
    const browser = await chromium.launch();
    try {
        for (const width of [1440, 900, 390, 320]) {
            const page = await browser.newPage({ viewport: { width, height: 900 }, javaScriptEnabled: false, reducedMotion: "reduce" });
            const failures: string[] = [];
            const requests = new Set<string>();
            await page.route("**/*", route => {
                const url = new URL(route.request().url());
                if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || route.request().resourceType() === "script") {
                    failures.push(url.href);
                    return route.abort();
                }
                requests.add(url.pathname);
                return route.continue();
            });
            page.on("response", response => { if (!response.ok()) failures.push(response.url()); });
            await page.goto(base.href + "#valley");
            const pins = page.getByRole("radio");
            await expect(pins).toHaveCount(guide.places.length);
            await pins.first().focus();
            await page.keyboard.press("ArrowRight");
            await expect(pins.nth(1)).toBeChecked();
            for (const name of guide.places) {
                await page.getByRole("radio", { name, exact: true }).check({ timeout: 3000 });
                await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
            }
            await pins.first().check();
            await expect(page.locator(".bestiary li")).toHaveCount(guide.creatures.length);
            await expect(page.locator(".cast li")).toHaveCount(guide.people.length);
            await expect(page.locator(".cast p:empty")).toHaveCount(0);
            await expect(page.locator("article")).toHaveCount(guide.releases.length);
            await expect(page.locator("body")).not.toContainText("Unreleased");
            const links = await page.locator("a[href^='#']").evaluateAll(nodes => nodes.map(node => node.getAttribute("href")!));
            for (const id of links) await expect(page.locator(id)).toHaveCount(1);
            await page.getByRole("link", { name: "How to play" }).click();
            await expect(page.locator("#play")).toBeInViewport();
            await page.evaluate(async () => {
                const pictures = Array.from(document.images);
                for (const image of pictures) image.loading = "eager";
                await Promise.all(pictures.map(image => image.decode()));
                window.scrollTo(0, 0);
            });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
            expect(failures).toEqual([]);
            await page.screenshot({ fullPage: true, path: `../test-results/valley-guide/${width}.png` });
            console.log(`${width}px: ${requests.size} local paths, atlas, images, anchors and play instructions passed.`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
} finally {
    await server.close();
}
