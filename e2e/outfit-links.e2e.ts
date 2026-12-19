import { characters, collectionName, styleCollections, wardrobe } from "../src/domain/characters";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { chooseCharacter } from "./cast";

test("More outfits shows the selected character’s cuts without scrolling the preview away", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.goto(`${farm.url}?character=mira&solo=1`);
        await page.locator("#enter-valley").click();
        const summary = page.locator(".preset-picker summary");
        const gallery = page.locator("#style-collections");
        const pictures = gallery.locator("button:visible .cut-art");
        const personal = styleCollections[3];
        await summary.click();
        await expect(pictures).not.toHaveCount(0);
        await expect(gallery.getByRole("button", { name: "River Festival" }).locator(".cut-art"))
            .toHaveCSS("background-image", /studio-cards/);
        // Estate tailoring has no fitted look for Mira yet, so the gallery does not offer it.
        await expect(gallery.getByRole("button", { name: "Estate tailoring" })).toBeHidden();
        const cells = await pictures.evaluateAll(async nodes => {
            const urls = nodes.map(node => getComputedStyle(node).backgroundImage);
            await Promise.all([...new Set(urls)].map(async url => {
                const image = new Image();
                image.src = url.slice(5, -2);
                await image.decode();
            }));
            return nodes.map((node, i) => urls[i] + getComputedStyle(node).backgroundPosition);
        });
        expect(new Set(cells).size).toBe(cells.length);
        const autumn = gallery.getByRole("button", { name: collectionName(styleCollections[0], 2) });
        await autumn.click();
        await expect(page.locator("#style-top")).toHaveValue(String(styleCollections[0].clothes.top));
        await expect(page.locator("#wardrobe-tabs")).toBeInViewport({ ratio: 1 });
        await expect(page.locator("#undo-style")).toBeInViewport({ ratio: 1 });
        await page.locator("#undo-style").click();
        await expect(autumn).toHaveAttribute("aria-pressed", "false");
        for (const [id, character] of characters.entries()) {
            await chooseCharacter(page, character.name);
            await expect(gallery.getByRole("button", { name: collectionName(personal, id) }))
                .toBeVisible({ visible: character.name !== "Kit" });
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
            // The Boutique lists only items with a fitted look, so check every item picture it shows.
            const cards = catalog.locator(".item-card").filter({ visible: true });
            await expect(cards.first()).toBeVisible();
            const sheets = await cards.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundImage)
                .filter(url => url.includes("item-cards-")));
            expect(sheets.every(url => sheet.test(url)), sheets.join()).toBe(true);
            expect([...requested].some(url => sheet.test(url))).toBe(true);
        }
        expect(requested.size).toBe(2);
    } finally {
        await farm.close();
    }
});

test("each look link selects its offered preset and opens the signature look for the rest", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const outcomes = { selected: 0, migrated: 0 };
        // The personal preset is labelled with each character's own look name, so match the fixed names only.
        for (const preset of styleCollections.filter(({ id }) => id !== "personal")) {
            await test.step(`Open ${preset.name}`, async () => {
                const url = new URL(farm.url);
                url.searchParams.set("look", preset.id);
                await page.goto(url.href, { waitUntil: "domcontentloaded" });
                const button = page.locator("#style-collections button").filter({ hasText: preset.name });
                // An offered preset is pressed. A preset without a fitted look opens Mira's signature Wayfarer.
                const state = async () => {
                    const pressed = await page.locator("#style-collections button[aria-pressed='true']").allTextContents();
                    const unfitted = await button.evaluateAll(nodes => nodes.some(node => node.hasAttribute("data-unfitted")));
                    return unfitted ? `migrated:${pressed.length}:${await page.locator("#style-top").inputValue()}`
                        : `selected:${pressed.join()}`;
                };
                await expect.poll(state).toMatch(new RegExp(`^(selected:${preset.name}|migrated:0:${wardrobe.top.indexOf("Wayfarer")})$`));
                outcomes[(await state()).startsWith("selected") ? "selected" : "migrated"]++;
            });
        }
        expect(outcomes.selected).toBeGreaterThan(0);
        expect(outcomes.migrated).toBeGreaterThan(0);
    } finally {
        await farm.close();
    }
});
