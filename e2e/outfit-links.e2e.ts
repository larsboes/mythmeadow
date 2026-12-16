import { characters, collectionName, styleCollections, wardrobe } from "../src/domain/characters";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { castEnabled, chooseCharacter } from "./cast";

test("More outfits shows the selected character’s cuts without scrolling the preview away", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.goto(`${farm.url}?character=mira&solo=1`);
        await page.locator("#enter-valley").click();
        const summary = page.locator(".preset-picker summary");
        const gallery = page.locator("#style-collections");
        const pictures = gallery.locator(".cut-art");
        const personal = styleCollections[3];
        await summary.click();
        await expect(pictures).toHaveCount(styleCollections.length);
        await expect(gallery.getByRole("button", { name: "River Festival" }).locator(".cut-art"))
            .toHaveCSS("background-image", castEnabled("Mira") ? /studio-cards/ : /collection-cards/);
        await expect(gallery.getByRole("button", { name: "Estate tailoring" }).locator(".cut-art"))
            .toHaveCSS("background-image", /collection-cards/);
        const cells = await pictures.evaluateAll(async nodes => {
            const urls = nodes.map(node => getComputedStyle(node).backgroundImage);
            await Promise.all([...new Set(urls)].map(async url => {
                const image = new Image();
                image.src = url.slice(5, -2);
                await image.decode();
            }));
            return nodes.map((node, i) => urls[i] + getComputedStyle(node).backgroundPosition);
        });
        expect(new Set(cells).size).toBe(styleCollections.length);
        await gallery.getByRole("button", { name: "Estate tailoring" }).click();
        await expect(page.locator("#style-top")).toHaveValue(String(styleCollections[1].clothes.top));
        await expect(page.locator("#wardrobe-tabs")).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#undo-style")).toBeInViewport({ ratio: 1 });
        await page.locator("#undo-style").click();
        await expect(gallery.getByRole("button", { name: "Estate tailoring" })).toHaveAttribute("aria-pressed", "false");
        for (const [id, character] of characters.entries()) {
            await chooseCharacter(page, character.name);
            await expect(gallery.getByRole("button", { name: collectionName(personal, id) }))
                .toBeVisible({ visible: character.name !== "Kit" || !castEnabled("Kit") });
        }
        await summary.click();
        await page.setViewportSize({ width: 390, height: 844 });
        await summary.click();
        await expect(pictures.first()).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#turntable")).toBeInViewport();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    } finally {
        await farm.close();
    }
});

test("accessory and Boutique cards follow the wearer without fetching the other sheets", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const requested = new Set<string>();
        page.on("request", request => {
            const file = new URL(request.url()).pathname.split("/").pop()!;
            if (file.startsWith("item-cards-")) requested.add(file);
        });
        await page.goto(`${farm.url}?character=mira&solo=1`);
        await page.locator("#enter-valley").click();
        const tabs = page.locator("#wardrobe-tabs");
        const catalog = page.locator("#boutique-catalog");
        await expect(tabs).toBeVisible();
        expect(requested.size).toBe(0);
        for (const [name, width, height] of [["Mira", 1280, 800], ["Rowan", 375, 812], ["Mira", 375, 812]] as const) {
            await page.setViewportSize({ width, height });
            await chooseCharacter(page, name);
            const sheet = new RegExp("item-cards-" + name.toLowerCase());
            await tabs.getByText("Accessories").click();
            const hat = page.locator("#style-headwear-cards .item-card").first();
            await expect(hat).toBeVisible();
            await expect(hat).toHaveCSS("background-image", sheet);
            await hat.evaluate(async node => {
                const image = new Image();
                image.src = getComputedStyle(node).backgroundImage.slice(5, -2);
                await image.decode();
            });
            for (const field of ["eyewear", "earrings", "neckwear", "bag", "accessory"]) {
                await expect(page.locator(`#style-${field}-cards .item-card`).first()).toHaveCSS("background-image", sheet);
            }
            await tabs.getByText("Boutique").click();
            for (const label of [wardrobe.top[2], wardrobe.trousers[4]]) {
                const card = catalog.getByRole("button").filter({ hasText: label }).locator(".item-card");
                await expect(card).toHaveCSS("background-image", sheet);
            }
            expect([...requested].some(url => sheet.test(url))).toBe(true);
        }
        expect(requested.size).toBe(2);
    } finally {
        await farm.close();
    }
});

test("each look link selects its wardrobe preset", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        // The personal preset is labelled with each character's own look name, so match the fixed names only.
        for (const preset of styleCollections.filter(({ id }) => id !== "personal")) {
            await test.step(`Select ${preset.name}`, async () => {
                const url = new URL(farm.url);
                url.searchParams.set("look", preset.id);
                await page.goto(url.href, { waitUntil: "domcontentloaded" });
                await expect(page.locator("#style-collections button[aria-pressed='true']")).toHaveText(preset.name);
            });
        }
    } finally {
        await farm.close();
    }
});
