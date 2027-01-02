import { boutiquePrices, characters, defaultWardrobe, encodeWardrobe, wardrobe } from "../src/domain/characters";
import { chooseCharacter } from "./cast";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

test.describe("phone wardrobe", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });

    test("shoes are one tap from the first Clothing screen and no dye palette pushes them away", async ({ page }) => {
        const farm = await startFarmServer();
        try {
            await page.goto(farm.url + "?solo=1");
            await page.getByRole("button", { name: /open wardrobe/i }).tap();
            await page.locator("#wardrobe-tabs").getByText("Clothing", { exact: true }).tap();
            const find = page.getByRole("button", { name: "Find shoes", exact: true });
            await expect(find).toBeInViewport();
            // Every dye stays one sideways row, however long its palette is.
            const palettes = page.locator(".clothing-panel .swatches");
            await expect(palettes).toHaveCount(3);
            for (const palette of await palettes.all()) {
                const rows = await palette.evaluate(node => new Set(Array.from(node.children, swatch => (swatch as HTMLElement).offsetTop)).size);
                expect(rows).toBe(1);
            }
            await find.tap();
            const shoes = page.getByRole("group", { name: "Shoes", exact: true });
            await expect(shoes).toBeInViewport();
            // The shoe cards land below the pinned mirror and the shortcut bar, not under them.
            const jumps = page.getByRole("group", { name: "Find clothing" });
            await expect.poll(async () => {
                const bar = (await jumps.boundingBox())!;
                return (await shoes.boundingBox())!.y - (bar.y + bar.height);
            }).toBeGreaterThanOrEqual(0);
        } finally {
            await farm.close();
        }
    });

    test("a new player mixes pieces and enters with the draft shown in the mirror", async ({ page }, info) => {
        const farm = await startFarmServer();
        try {
            await page.goto(farm.url + "?solo=1");
            await page.getByRole("button", { name: /open wardrobe/i }).tap();
            await page.locator(".look").filter({ hasText: "Kit" }).tap();
            const tab = (name: string) => page.locator("#wardrobe-tabs").getByText(name, { exact: true }).tap();
            await page.getByRole("group", { name: "Outfits", exact: true }).getByRole("button", { name: "Harbour Walk" }).tap();
            await tab("Clothing");
            const find = (name: string) => page.getByRole("button", { name: "Find " + name, exact: true }).tap();
            await find("shoes");
            // The shortcut lands on the chosen shoe card, the one tab stop of its picture group.
            const shoes = page.getByRole("group", { name: "Shoes", exact: true });
            await expect(shoes.locator('button[aria-pressed="true"]')).toBeFocused();
            await expect(shoes.locator('button[tabindex="0"]')).toHaveCount(1);
            await expect(page.getByRole("button", { name: "Pumps", exact: true })).toBeInViewport();
            // Deep in the list the pinned mirror shortens, keeps the figure in view and holds still.
            const room = page.locator(".dressing-room");
            await expect(room).toHaveAttribute("data-compact", "");
            await expect(page.locator("#turntable")).toBeInViewport();
            const flips = await room.evaluate(node => new Promise<number>(done => {
                let count = 0;
                const watch = new MutationObserver(records => { count += records.length; });
                watch.observe(node, { attributeFilter: ["data-compact"] });
                setTimeout(() => { watch.disconnect(); done(count); }, 800);
            }));
            expect(flips).toBe(0);
            await find("top");
            // The dye palette sits in the top's card as one sideways row with a single tab stop.
            const colors = page.getByRole("group", { name: "Top dye", exact: true });
            await expect(colors).toBeInViewport();
            await expect.poll(async () => (await colors.boundingBox())!.height).toBeLessThan(80);
            await expect(colors.locator('button[tabindex="0"]')).toHaveCount(1);
            await find("one-piece");
            await page.getByRole("button", { name: "Trousers", exact: true }).tap();
            await expect(page.locator("#style-onePiece")).toHaveValue("0");
            await expect(page.locator("#style-bottom")).toHaveValue(String(wardrobe.bottom.indexOf("Trousers")));
            await page.locator("#style-top").selectOption({ label: "Harbour Walk" });
            await page.getByRole("button", { name: "Pleated skirt", exact: true }).tap();
            await page.getByRole("button", { name: "Pumps", exact: true }).tap();
            await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
            await page.screenshot({ path: info.outputPath("kit-separates.png") });
            await page.getByRole("button", { name: "Turn right" }).tap();
            await expect(page.locator(".try-label")).toBeHidden();
            await tab("Hair");
            await page.getByRole("button", { name: "Twin braids", exact: true }).tap();
            await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
            await expect(page.locator("#turntable")).toBeInViewport();
            await page.locator("#create").tap();
            await expect(page.locator("#place-name")).toHaveAttribute("data-tile", "0:3:4");
            await page.locator("#game-menu > summary").tap();
            await page.locator("#visit-style-shop").tap();
            await expect(page.locator("#model-name")).toHaveText("Kit");
            for (const [field, index] of Object.entries({
                top: wardrobe.top.indexOf("Harbour Walk"), bottom: 1, hairStyle: 12, footwear: 8,
            })) await expect(page.locator("#style-" + field)).toHaveValue(String(index));
        } finally {
            await farm.close();
        }
    });
});

test("a player wears the bottom of another outfit into the valley", async ({ page }, info) => {
    const problems: string[] = [];
    page.on("console", message => { if (/avatar|look unavailable/i.test(message.text())) problems.push(message.text()); });
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url + "?solo=1");
        await page.getByRole("button", { name: /open wardrobe/i }).click();
        await page.locator("#wardrobe-tabs").getByText("Clothing", { exact: true }).click();
        const stage = page.locator("#turntable"), dye = page.locator("#style-trousers");
        const ready = () => expect(stage).not.toHaveAttribute("aria-busy", "true");
        const dyes = () => dye.locator("option:not([disabled])").count();
        await ready();
        const outfit = await stage.screenshot();
        await page.getByRole("button", { name: "Tweed skirt", exact: true }).click();
        await ready();
        await expect.poll(async () => (await stage.screenshot()).equals(outfit)).toBe(false);
        expect(await dyes()).toBe(wardrobe.trousers.length);
        await dye.selectOption({ label: "Forest" });
        // Trousers of an outfit keep their own color, so the dye goes.
        await page.getByRole("button", { name: "Cargo trousers", exact: true }).click();
        await expect(dye).toHaveValue("0");
        expect(await dyes()).toBe(1);
        await ready();
        await page.screenshot({ path: info.outputPath("wayfarer-in-cargo-trousers.png") });
        await page.locator("#create").click();
        await expect(page.locator("#place-name")).toHaveAttribute("data-tile", "0:3:4");
        await page.locator("#game-menu > summary").click();
        await page.locator("#visit-style-shop").click();
        await expect(page.locator("#style-bottom")).toHaveValue(String(wardrobe.bottom.indexOf("Cargo trousers")));
        await expect(page.locator("#style-top")).toHaveValue(String(wardrobe.top.indexOf("Wayfarer")));
        expect(problems).toEqual([]);
    } finally {
        await farm.close();
    }
});

test("hover and keyboard previews affect only the mirror until activation", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url + "?solo=1");
        await page.keyboard.down("Enter");
        await page.keyboard.down("Enter");
        await page.keyboard.up("Enter");
        const stage = page.locator("#turntable");
        const ready = () => expect(stage).not.toHaveAttribute("aria-busy", "true");
        const preview = page.locator(".try-label");
        const top = page.locator("#style-top");
        const undo = page.locator("#undo-style");
        const outfits = page.locator(".edits");
        const festival = outfits.getByRole("button", { name: /River Festival/ });
        await expect(page.locator("#picker-title")).toBeFocused();
        await ready();
        const original = await stage.screenshot();
        await festival.hover();
        await expect(preview).toBeVisible();
        await ready();
        await expect.poll(async () => (await stage.screenshot()).equals(original)).toBe(false);
        await expect(top).toHaveValue("22");
        await expect(undo).toBeDisabled();
        await expect(festival).toHaveAttribute("aria-pressed", "false");
        await expect(page.locator("#equip-price")).toBeHidden();
        await page.mouse.move(0, 0);
        await expect(preview).toBeHidden();
        await festival.focus();
        await expect(preview).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(preview).toBeHidden();
        await expect(festival).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(festival).toHaveAttribute("aria-pressed", "true");
        await page.keyboard.press("Control+z");
        await expect(top).toHaveValue("22");
        await page.keyboard.press("Control+Shift+z");
        await expect(top).toHaveValue("4");
        await page.locator("#wardrobe-tabs").getByText("Hair").click();
        const cut = page.getByRole("button", { name: "Twin braids", exact: true });
        await cut.focus();
        await expect(preview).toBeVisible();
        await expect(page.locator("#style-hairStyle")).toHaveValue("5");
        await cut.press("Space");
        await expect(preview).toBeHidden();
        await expect(page.locator("#style-hairStyle")).toHaveValue("12");
        // The cards are the control: one tab stop, arrows move focus, and no select repeats them.
        const cuts = page.getByRole("group", { name: "Hairstyle", exact: true });
        await expect(cuts.locator('button[tabindex="0"]')).toHaveCount(1);
        await expect(page.getByRole("combobox", { name: "Hairstyle" })).toHaveCount(0);
        await cut.press("ArrowRight");
        await expect(cut).not.toBeFocused();
        await expect(cuts.locator("button:focus")).toHaveCount(1);
        await page.keyboard.press("ArrowLeft");
        await expect(cut).toBeFocused();
        await expect(page.locator("#style-hairStyle")).toHaveValue("12");
        await stage.press("Enter");
        await expect(page.locator("#picker")).toBeVisible();
    } finally {
        await farm.close();
    }
});

test("groups remember drafts and the guide returns to the same person", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url);
        await page.locator("#enter-valley").click();
        const group = (name: string) => page.getByRole("button", { name, exact: true });
        await expect(group("Female")).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator(".look:visible")).toHaveCount(4);
        await chooseCharacter(page, "Linnea");
        const variants = page.getByRole("group", { name: "Fabric variants" });
        await variants.getByText("Afternoon Tea").click();
        await expect(variants.getByText("Afternoon Tea")).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#style-top")).toHaveValue("0");
        await group("Hair").click();
        await page.locator("#style-hair").selectOption("6");
        await page.locator("#previous-style").click();
        await expect(group("Clothing")).toBeFocused();
        await chooseCharacter(page, "Jun");
        await expect(page.locator(".look:visible")).toHaveCount(3);
        await group("Female").click();
        await expect(page.locator("#model-name")).toHaveText("Linnea");
        await expect(page.locator("#style-hair")).toHaveValue("6");
        await group("Looks").click();
        await expect(page.getByRole("group", { name: "Fabric variants" })
            .getByText("Afternoon Tea")).toHaveAttribute("aria-pressed", "true");
        await page.locator("#previous-style").click();
        await expect(group("Female")).toBeFocused();
        await group("Male").click();
        await group("Valley guide").click();
        await expect(page.locator("#picker")).toBeHidden();
        await page.locator("#enter-valley").click();
        await expect(page.locator("#model-name")).toHaveText("Jun");
    } finally {
        await farm.close();
    }
});

test("a salon cut stays on the outfit through changes, undo, creation and reload", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url + "?solo=1");
        await page.locator("#enter-valley").click();
        const tab = (name: string) => page.locator("#wardrobe-tabs").getByRole("button", { name, exact: true });
        const hair = page.locator("#style-hairStyle");
        const gallery = page.getByRole("group", { name: "Outfits", exact: true });
        await tab("Hair").click();
        await page.getByRole("button", { name: "Twin braids", exact: true }).click();
        await tab("Looks").click();
        await expect(gallery.getByRole("button", { name: /Wayfarer/ })).toHaveAttribute("aria-pressed", "true");
        await gallery.getByRole("button", { name: /River Festival/ }).click();
        await expect(hair).toHaveValue("12");
        await tab("Hair").click();
        await page.getByRole("button", { name: "Outfit hair" }).click();
        await expect(hair).toHaveValue("5");
        await page.locator("#undo-style").click();
        await expect(hair).toHaveValue("12");
        await tab("Looks").click();
        await expect(gallery.getByRole("button", { name: /River Festival/ })).toHaveAttribute("aria-pressed", "true");
        await page.locator("#create").click();
        await expect(page.locator("#place-name")).toHaveAttribute("data-tile", "0:3:4");
        await page.reload();
        await page.locator("#enter-valley").click();
        await expect(hair).toHaveValue("12");
        await expect(gallery.getByRole("button", { name: /River Festival/ })).toHaveAttribute("aria-pressed", "true");
    } finally {
        await farm.close();
    }
});

test("a fresh wardrobe starts with Mira but keeps saved Rowan and Creek Guide outfits", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const open = async (name: string, top: number, query = "") => {
            await page.goto(farm.url + "?solo=1" + query);
            await page.locator("#enter-valley").click();
            await expect(page.locator("#model-name")).toHaveText(name);
            await expect(page.locator("#style-top")).toHaveValue(String(top));
        };
        await open("Mira", 22);
        for (const appearance of [0, 2]) {
            await page.evaluate(saved => localStorage.setItem("mythmeadow:wardrobe", JSON.stringify(saved)),
                { appearance, style: encodeWardrobe(defaultWardrobe) });
            await open(characters[appearance]!.name, 0);
        }
        await open("Mira", 22, "&character=mira");
        await open("Kit", 0, "&character=kit");
    } finally {
        await farm.close();
    }
});

test("Kit and Linnea share the Nordic wardrobe and can swap hair textures without losing dye", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(`${farm.url}?character=kit&solo=1`);
        await page.locator("#enter-valley").click();
        const nordic = page.getByRole("group", { name: "Nordic hairstyle" });
        await expect(nordic).toBeHidden();
        await page.locator(".lookbook .edits").getByRole("button", { name: "Fjord Cashmere" }).click();
        await expect(page.locator("#style-top option").nth(17)).toHaveJSProperty("hidden", false);
        await expect(nordic).toBeVisible();
        await page.locator(".look").filter({ hasText: "Linnea" }).click();
        const choose = (name: RegExp) => page.locator(".lookbook").getByRole("button", { name }).click();
        const natural = page.getByRole("button", { name: "Natural", exact: true }).locator("span").first();
        const swatch = () => natural.evaluate(node => getComputedStyle(node).backgroundImage);
        const blonde = await swatch();
        await choose(/Boulevard/);
        expect(await swatch()).toBe(blonde);
        await expect(nordic.getByRole("button", { name: "Straight" })).toHaveAttribute("aria-pressed", "true");
        await page.getByRole("button", { name: /Copper · Fair/ }).click();
        await choose(/Curly/);
        await choose(/Rose Tweed/);
        await expect(page.locator("#style-hairStyle")).toHaveValue("0");
        await expect(page.locator("#style-hair")).toHaveValue("6");
        await choose(/Straight/);
        await expect(page.locator("#style-hairStyle")).toHaveValue("7");
        await expect(page.locator("#style-hair")).toHaveValue("6");
        await page.locator("#undo-style").click();
        await expect(nordic.getByRole("button", { name: "Curly" })).toHaveAttribute("aria-pressed", "true");
        await page.locator(".look").filter({ hasText: "Kit" }).click();
        await expect(nordic.getByRole("button", { name: "Straight" })).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#style-top")).toHaveValue("17");
        await page.locator(".look").filter({ hasText: "Linnea" }).click();
        const gallery = page.getByRole("group", { name: "Outfits", exact: true });
        await expect(gallery.getByRole("button", { name: "Rose Tweed" })).toHaveAttribute("aria-pressed", "true");
        await expect(nordic.getByRole("button", { name: "Curly" })).toHaveAttribute("aria-pressed", "true");
    } finally {
        await farm.close();
    }
});

test("the lookbook keeps each character's draft and undoes fit and palette changes", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        await page.goto(`${farm.url}?character=mei&solo=1`);
        await page.locator("#enter-valley").click();
        const tab = (name: string) => page.locator("#wardrobe-tabs").getByRole("button", { name, exact: true });
        const choose = (name: string) => chooseCharacter(page, name);
        const stage = page.locator("#turntable");
        const ready = () => expect(stage).not.toHaveAttribute("aria-busy", "true");
        const picker = page.locator("#picker");
        await ready();
        await picker.screenshot({ path: info.outputPath("creator.png") });
        for (const { name } of characters) {
            await choose(name);
            await expect(page.locator("#model-name")).toHaveText(name);
            await expect(page.locator("#undo-style")).toBeDisabled();
            await tab("Studio").click();
            await page.locator("#style-build").fill("2");
            await tab("Looks").click();
        }
        await choose("Mei");
        await page.getByRole("group", { name: "Outfits", exact: true })
            .getByRole("button", { name: "Légère Seed Faire", exact: true }).click();
        await page.getByRole("button", { name: /Blonde/ }).click();
        await ready();
        await picker.screenshot({ path: info.outputPath("legere.png") });
        await page.locator("#undo-style").click();
        await expect(page.locator("#style-hair")).toHaveValue("0");
        await page.locator("#redo-style").click();
        await expect(page.locator("#style-hair")).toHaveValue("5");
        await expect(page.locator("#style-skin")).toHaveValue("2");
        await tab("Studio").click();
        await expect(page.locator("#style-ease")).toHaveValue("2");
        await expect(page.locator("#style-sleeve")).toHaveValue("-2");
        const faire = page.locator(".fit-studio").getByRole("button", { name: "Seed Faire" });
        await expect(faire).toHaveAttribute("aria-pressed", "true");
        await page.locator(".fit-studio").getByRole("button", { name: "Outfit" }).click();
        await expect(page.locator(".fit-studio small")).toContainText("Seed Faire");
        await page.locator("#style-blouseDye").selectOption("3");
        await expect(page.locator("#style-trim")).toBeVisible();
        await expect(page.locator("#style-buttons")).toBeVisible();
        await page.locator("#style-hem").fill("3");
        await page.locator("#style-sleeve").fill("1");
        await ready();
        await picker.screenshot({ path: info.outputPath("seed-faire.png") });
        const creek = page.locator(".fit-studio").getByRole("button", { name: "Creek Guide" });
        await choose("Mira");
        await tab("Studio").click();
        await expect(page.locator(".fit-studio").getByRole("button", { name: "Wayfarer" })).toHaveAttribute("aria-pressed", "true");
        await creek.click();
        await expect(creek).toHaveAttribute("aria-pressed", "true");
        await expect(faire).toHaveAttribute("aria-pressed", "false");
        await faire.click();
        await expect(page.locator("#style-top")).toHaveValue(String(wardrobe.top.indexOf("Seed Faire")));
        await expect(page.locator("#style-hem")).toHaveValue("0");
        await ready();
        await choose("Mei");
        await tab("Studio").click();
        await expect(faire).toHaveAttribute("aria-pressed", "true");
        await expect(creek).toHaveAttribute("aria-pressed", "false");
        await expect(page.locator("#style-top")).toHaveValue("4");
        await expect(page.locator("#style-hem")).toHaveValue("3");
        await ready();
        await page.locator(".fit-studio").getByRole("button", { name: "Body" }).click();
        await page.locator("#style-waist").fill("-3");
        await page.locator("#undo-style").click();
        await expect(page.locator("#style-waist")).toHaveValue("0");
        await page.locator("#redo-style").click();
        await choose("Kit");
        await expect(page.locator("#style-hair")).toHaveValue("0");
        await expect(page.locator("#style-build")).toHaveValue("2");
        await tab("Studio").click();
        await page.locator(".fit-studio").getByRole("button", { name: "Outfit" }).click();
        await expect(page.locator(".fit-studio small")).toContainText("waistcoat");
        await expect(page.locator("#style-trim")).toBeVisible();
        await expect(page.locator("#style-buttons")).toBeVisible();
        await expect(page.locator("#style-hem")).toBeHidden();
        await page.locator(".fit-studio").getByRole("button", { name: "Body" }).click();
        await tab("Looks").click();
        await page.getByRole("group", { name: "Outfits", exact: true })
            .getByRole("button", { name: /^Chic Autumn edit$/i }).click();
        await page.getByRole("button", { name: /Copper/ }).click();
        await ready();
        await expect(page.locator("#style-ease")).toHaveValue("-2");
        await expect(page.locator("#equip-price")).toContainText("Crowns");
        await picker.screenshot({ path: info.outputPath("chic.png") });
        await page.setViewportSize({ width: 390, height: 844 });
        await picker.scrollIntoViewIfNeeded();
        await page.screenshot({ path: info.outputPath("mobile.png") });
        await choose("Mei");
        await expect(page.locator("#style-waist")).toHaveValue("-3");
        await expect(page.locator("#style-hair")).toHaveValue("5");
        await expect(page.locator("#style-top")).toHaveValue("4");
        await tab("Studio").click();
        await page.locator("#style-legs").scrollIntoViewIfNeeded();
        await expect(stage).toBeInViewport();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        await page.screenshot({ path: info.outputPath("fit.png") });
        // Studio is the last step; Next returns to Looks and walks the pieces in order.
        const next = page.locator("#next-style");
        await next.click();
        await expect(tab("Looks")).toBeFocused();
        await next.click();
        await expect(tab("Clothing")).toBeFocused();
        await next.click();
        await expect(tab("Hair")).toBeFocused();
        await expect(page.locator("#face-zoom")).toHaveAttribute("aria-pressed", "true");
        await page.locator("#style-hair").selectOption("6");
        await expect(page.locator("#style-skin")).toHaveValue("2");
        await next.click();
        await expect(tab("Face")).toBeFocused();
        await next.click();
        await expect(page.locator("#face-zoom")).toHaveAttribute("aria-pressed", "false");
        await next.click();
        await expect(tab("Studio")).toBeFocused();
        await next.click();
        await expect(tab("Looks")).toBeFocused();
        await page.locator(".saved-picker summary").click();
        await page.locator("#look-name").fill("Seed market");
        await page.locator("#save-look").click();
        await expect(page.locator("#save-look")).toHaveText("Update look");
        await choose("Kit");
        await expect(page.locator("#look-name")).toHaveValue("");
        await expect(page.locator("#remove-look")).toBeDisabled();
        await page.locator("#named-looks").selectOption({ label: "Seed market" });
        await expect(page.locator("#style-waist")).toHaveValue("-3");
        await expect(page.locator("#style-hair")).toHaveValue("6");
        await expect(page.locator("#model-name")).toHaveText("Kit");
    } finally {
        await farm.close();
    }
});

test("a face, salon cut, paid boots and earrings survive creation and reload", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        await page.goto(farm.url + "?solo=1");
        await page.locator("#enter-valley").click();
        const tab = (name: string) => page.locator("#wardrobe-tabs").getByRole("button", { name, exact: true }).click();
        const face = page.getByRole("group", { name: "Face preset" });
        const mei = face.getByRole("button", { name: "Mei", exact: true });
        await tab("Hair");
        await page.getByRole("button", { name: "Braided bun", exact: true }).click();
        await tab("Face");
        await expect(face.getByRole("button")).toHaveCount(characters.length + 1);
        await mei.click();
        await expect(mei).toHaveAttribute("aria-pressed", "true");
        await page.locator("#undo-style").click();
        await expect(mei).toHaveAttribute("aria-pressed", "false");
        await mei.click();
        await page.locator("#style-face").selectOption("1");
        await page.locator("#style-brows").selectOption("1");
        await page.locator("#style-eyes").selectOption("2");
        await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
        await page.screenshot({ path: info.outputPath("face-picker.png") });
        await tab("Accessories");
        await page.getByRole("group", { name: "Earrings", exact: true }).getByRole("button", { name: /Gold drops/ }).click();
        await tab("Clothing");
        await page.getByRole("button", { name: /Thigh-high boots/ }).click();
        const price = boutiquePrices.footwear![3]!.price + boutiquePrices.accessory![8]!.price;
        await expect(page.locator("#buy-selected")).toContainText(String(price));
        await tab("Looks");
        const more = page.locator(".preset-picker summary");
        await more.click();
        const autumn = page.locator("#style-collections").getByRole("button", { name: "Autumn edit" });
        await autumn.click();
        await expect(autumn).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#style-footwear")).toHaveValue("3");
        await page.locator("#undo-style").click();
        await more.click();
        await page.locator(".lookbook .edits").getByRole("button", { name: /Fjord/i }).click();
        await expect(page.locator("#style-footwear")).toHaveValue("3");
        await page.locator("#create").click();
        await expect(page.locator("#place-name")).toHaveAttribute("data-tile", "0:3:4");
        await page.reload();
        await page.locator("#enter-valley").click();
        await tab("Face");
        await expect(mei).toHaveAttribute("aria-pressed", "true");
        for (const [field, index] of Object.entries({ hairStyle: 10, earrings: 1, top: 17, footwear: 3, eyes: 2, face: 1, brows: 1 })) {
            await expect(page.locator("#style-" + field)).toHaveValue(String(index));
        }
    } finally {
        await farm.close();
    }
});

test("the shoulder-length bob keeps its price, both sliders and the fitted outfit", async ({ page }, info) => {
    const farm = await startFarmServer();
    try {
        await page.goto(`${farm.url}?character=mira&solo=1`);
        await page.locator("#enter-valley").click();
        const tab = (name: string) => page.locator("#wardrobe-tabs").getByRole("button", { name, exact: true }).click();
        await tab("Hair");
        const cut = "Shoulder-length bob";
        const price = boutiquePrices.hairStyle![wardrobe.hairStyle.indexOf("Chic French bob")]!.price;
        const shelf = page.getByRole("group", { name: "Hairstyle", exact: true });
        await expect(shelf.getByRole("button")).toHaveCount(wardrobe.hairStyle.length);
        await expect(shelf.getByRole("button", { name: /crop|short curls|quiff|French bob/i })).toHaveCount(0);
        await tab("Boutique");
        await expect(page.locator("#boutique-catalog")).toContainText(cut);
        await tab("Hair");
        await page.getByRole("button", { name: `${cut} (${price}c)`, exact: true }).click();
        await tab("Studio");
        await page.locator(".fit-studio").getByRole("button", { name: "Hair & clips" }).click();
        await page.locator("#style-hairLength").fill("3");
        await page.locator("#style-volume").fill("-2");
        await tab("Clothing");
        await page.getByRole("button", { name: "Trousers", exact: true }).click();
        await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
        await page.screenshot({ path: info.outputPath("mira-separates.png") });
        await tab("Studio");
        await expect(page.locator("#style-hairLength")).toHaveValue("3");
        await expect(page.locator("#style-volume")).toHaveValue("-2");
    } finally {
        await farm.close();
    }
});

test("the dressing room offers only choices with a fitted look and widens the offer with the outfit", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        await page.goto(`${farm.url}?character=mira&solo=1`);
        await page.locator("#enter-valley").click();
        const tab = (name: string) => page.locator("#wardrobe-tabs").getByRole("button", { name, exact: true }).click();
        const dress = page.getByRole("button", { name: "Floral dress", exact: true });
        const onePiece = page.locator("#style-onePiece option", { hasText: "Floral dress" });
        await tab("Clothing");
        await expect(page.getByRole("button", { name: "Trousers", exact: true })).toBeVisible();
        await expect(dress).toBeHidden();
        await expect(onePiece).toBeDisabled();
        await tab("Accessories");
        await expect(page.getByRole("group", { name: "Eyewear", exact: true }).getByRole("button", { name: "Round glasses" })).toBeHidden();
        await tab("Looks");
        const collections = page.locator("#style-collections button");
        await page.locator(".preset-picker summary").click();
        await expect(collections.filter({ visible: true })).not.toHaveCount(0);
        expect(await collections.count()).toBeGreaterThan(await collections.filter({ visible: true }).count());
    } finally {
        await farm.close();
    }
});
