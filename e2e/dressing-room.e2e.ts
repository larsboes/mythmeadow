import type { Page } from "@playwright/test";
import { boutiquePrices, wardrobe } from "../src/domain/characters";
import { Zone } from "../src/domain/map";
import { expect, test as browserTest } from "./browser-test";
import { castEnabled, chooseCharacter } from "./cast";
import { startFarmServer } from "./farm-server";
import { holdUntil, reachDistrict, waitForTile } from "./map-route";

const test = browserTest.extend<{ dressing: Page }>({
    dressing: async ({ page }, use) => {
        const farm = await startFarmServer();
        try {
            await page.goto(`${farm.url}?character=mira&solo=1`);
            await page.locator("#enter-valley").click();
            await use(page);
        } finally {
            await farm.close();
        }
    },
});

async function enter(page: Page) {
    await page.locator("#create").click();
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 4 });
}

async function visit(page: Page, tabs: string[], id = "visit-style-shop") {
    const menu = page.locator("#game-menu");
    if (!await menu.evaluate((node: HTMLDetailsElement) => node.open)) await menu.locator("summary").first().click();
    const opener = page.locator(`#${id}`);
    await opener.click();
    const modal = page.locator("#style-shop");
    await expect(modal).toBeVisible();
    await expect(modal.locator("#outfit-rack")).toBeVisible({ visible: tabs.includes("Looks") });
    await expect(modal.locator("#wardrobe-tabs button:visible")).toHaveText(tabs);
    return async (apply = false) => {
        await modal.locator(apply ? "#apply-style" : "#close-style-shop").click();
        await expect(modal).toBeHidden();
        await expect(opener).toBeFocused();
        if (await menu.evaluate((node: HTMLDetailsElement) => node.open)) await menu.locator("summary").first().click();
    };
}

test("portraits follow selection and three views show the draft without changing the mirror", async ({ dressing: page }, info) => {
    const mira = page.locator(".look").filter({ hasText: "Mira" });
    const face = () => mira.locator("canvas").evaluate((image: HTMLCanvasElement) =>
        image.getContext("2d")!.getImageData(0, 0, image.width, image.height).data.some(value => value > 0) ? image.toDataURL() : "");
    await expect.poll(face).not.toBe("");
    const selected = await face();
    await page.locator(".look").filter({ hasText: "Kit" }).click();
    if (castEnabled("Mira")) await expect.poll(face).not.toBe(selected);
    await mira.click();
    await expect.poll(face).toBe(selected);

    const open = page.getByRole("button", { name: "Three views" });
    const dialog = page.getByRole("dialog", { name: "Outfit views" });
    const images = dialog.getByRole("img");
    const snaps = () => images.evaluateAll(nodes => nodes.map(node => (node as HTMLCanvasElement).toDataURL()));
    await page.locator("#face-zoom").click();
    await open.click();
    await expect(images).toHaveCount(3);
    const original = await snaps();
    expect(new Set(original).size).toBe(3);
    await dialog.screenshot({ path: info.outputPath("three-views.png") });
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await expect(page.locator("#face-zoom")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Try next outfit" }).click();
    await page.setViewportSize({ width: 320, height: 680 });
    await open.click();
    await expect(images).toHaveCount(3);
    expect(await snaps()).not.toEqual(original);
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("outfit-phone.png") });
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(open).toBeFocused();
});

test("personal cards switch with the character and saved previews restore the actual cut", async ({ dressing: page }) => {
    const stage = page.locator(".mirror-stage");
    // A built SVG served as JavaScript leaves a blank wall even though the CSS URL resolves.
    await stage.evaluate(async element => {
        const urls = [...getComputedStyle(element).backgroundImage.matchAll(/url\("([^"]+)"\)/g)];
        if (urls.length !== 2) throw new Error("Missing furniture or mirror");
        for (const match of urls) {
            const image = new Image();
            image.src = match[1]!;
            await image.decode();
        }
    });
    const outfits = page.getByRole("group", { name: "Outfits", exact: true });
    for (const [name, label] of [["Kit", "Harbour Walk"], ["Jun", "Coastal Express"], ["Rowan", "Cider Terrace"],
        ["Ren", "Sunday Social"], ["Mei", "Gallery Day"]] as const) {
        await chooseCharacter(page, name);
        const card = outfits.getByRole("button", { name: label });
        if (!castEnabled(name)) {
            await expect(card).toHaveCount(0);
            continue;
        }
        await card.click();
        await expect(card).toBeFocused();
        await expect(card).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#style-top")).toHaveValue(String(wardrobe.top.indexOf(label)));
    }
    await page.locator(".saved-picker summary").click();
    await page.locator("#look-name").fill("Weekend");
    const top = await page.locator("#style-top").inputValue();
    await page.locator("#save-look").click();
    const saved = page.locator(".saved-cards").getByRole("button", { name: "Weekend" });
    await expect.poll(() => saved.locator("canvas").evaluate((node: HTMLCanvasElement) =>
        node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data.some(value => value > 0))).toBe(true);
    await outfits.getByRole("button", { name: /Légère/ }).click();
    await expect(saved).toHaveAttribute("aria-pressed", "false");
    await saved.click();
    await expect(page.locator("#style-top")).toHaveValue(top);
    await expect(saved).toHaveAttribute("aria-pressed", "true");
    await page.locator("#undo-style").click();
    await expect(saved).toHaveAttribute("aria-pressed", "false");
});

test("a borrowed jacket keeps the salon cut and shoes across outfits and reload", async ({ dressing: page }, info) => {
    test.skip(!castEnabled("Ren"), "Requires fitted outfits");
    await chooseCharacter(page, "Ren");
    const tab = (name: string) => page.locator("#wardrobe-tabs").getByRole("button", { name, exact: true });
    const outfits = page.getByRole("group", { name: "Outfits", exact: true });
    await tab("Hair").click();
    await page.getByRole("button", { name: "Brushed quiff", exact: true }).click();
    await tab("Studio").click();
    const panel = page.locator(".fit-studio");
    await panel.getByRole("button", { name: "Outfit", exact: true }).click();
    const shoes = panel.getByRole("combobox", { name: "Shoes", exact: true });
    await shoes.selectOption({ label: "White sneakers" });
    await tab("Looks").click();
    for (const label of ["Wayfarer", "North Ridge"] as const) {
        const card = outfits.getByRole("button", { name: label, exact: true });
        await card.click();
        await expect(card).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#style-top")).toHaveValue(String(wardrobe.top.indexOf(label)));
        await expect(page.locator("#style-hairStyle")).toHaveValue(String(wardrobe.hairStyle.indexOf("Brushed quiff")));
        await expect(page.locator("#style-footwear")).toHaveValue(String(wardrobe.footwear.indexOf("White sneakers")));
    }
    await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
    await page.screenshot({ path: info.outputPath("ridge-wide.png") });
    await enter(page);
    // Drop the fixture’s explicit Mira link. A character link takes precedence over a saved draft.
    await page.goto(new URL("?solo=1", page.url()).href);
    await page.locator("#enter-valley").click();
    await expect(page.locator("#model-name")).toHaveText("Ren");
    await expect(outfits.getByRole("button", { name: "North Ridge" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#style-hairStyle")).toHaveValue(String(wardrobe.hairStyle.indexOf("Brushed quiff")));
    await expect(page.locator("#style-footwear")).toHaveValue(String(wardrobe.footwear.indexOf("White sneakers")));
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
    await page.screenshot({ path: info.outputPath("ridge-phone.png") });
    await tab("Studio").click();
    await panel.getByRole("button", { name: "Outfit", exact: true }).click();
    await expect(shoes).toHaveValue(String(wardrobe.footwear.indexOf("White sneakers")));
    await shoes.selectOption({ label: "Outfit shoes" });
    await expect(page.locator("#style-footwear")).toHaveValue("0");
    await expect(panel.getByRole("button", { name: "North Ridge" })).toHaveAttribute("aria-pressed", "true");
});

test("Kit’s cap is an undoable option, not another outfit", async ({ dressing: page }) => {
    test.skip(!castEnabled("Kit"), "Requires Kit’s fitted waistcoat");
    await page.locator(".look").filter({ hasText: "Kit" }).click();
    const cap = page.getByRole("button", { name: /^(Take off|Put on) cap$/ });
    await expect(page.locator(".lookbook .edits button")).toHaveCount(38);
    await expect(page.locator(".studio-cuts")).not.toContainText("Archive Evening");
    await expect(page.locator("#style-top option").filter({ hasText: "Archive Evening" })).toHaveJSProperty("hidden", true);
    await expect(cap).toHaveText("Take off cap");
    await cap.click();
    await expect(cap).toBeFocused();
    await expect(cap).toHaveText("Put on cap");
    await expect(page.locator("#style-headwear")).toHaveValue("1");
    await expect(page.locator(".look-rail strong")).toHaveText("Field Survey");
    await page.locator("#undo-style").click();
    await expect(page.locator("#style-headwear")).toHaveValue("0");
    await page.getByRole("button", { name: "Try next outfit" }).click();
    await expect(cap).toBeHidden();
    await page.locator("#wardrobe-tabs").getByText("Accessories").click();
    await page.getByRole("group", { name: "Earrings", exact: true }).getByRole("button", { name: "Pearl studs" }).click();
    await expect(page.locator("#style-earrings")).toHaveValue("2");
    await expect(page.locator("#style-accessory option").nth(8)).toHaveJSProperty("hidden", false);
    await page.locator("#wardrobe-tabs").getByText("Boutique").click();
    for (const label of ["Gold drop earrings", "Pearl & gold choker", "Gold chain & rings"]) {
        await expect(page.locator("#boutique-catalog")).toContainText(label);
    }
});

test("the full gallery and pinned photo swap the whole draft for this character only", async ({ dressing: page }) => {
    test.skip(!castEnabled("Linnea"), "Requires the fitted Nordic collection");
    await page.locator(".look").filter({ hasText: "Linnea" }).click();
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const top = page.locator("#style-top");
    const pin = page.locator(".pinned-look");
    await button("Copper · Fair").click();
    await button("Pin look").click();
    await expect.poll(() => pin.locator("canvas").evaluate((node: HTMLCanvasElement) =>
        node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data.some(value => value > 0))).toBe(true);
    const gallery = page.getByRole("group", { name: "Outfits", exact: true });
    await expect(gallery.locator("button:visible")).toHaveCount(38);
    await expect(top).toHaveValue("0");
    await button("Try previous outfit").click();
    await expect(top).toHaveValue(String(wardrobe.top.indexOf("Orchid Tweed")));
    await button("Try next outfit").click();
    await expect(top).toHaveValue("0");
    await gallery.getByRole("button", { name: "Fjord Cashmere" }).click();
    await expect(top).toHaveValue("17");
    await button("Natural").click();
    await button("Swap with pinned look: Coastal Morning").click();
    await expect(top).toHaveValue("0");
    await expect(page.locator("#style-hair")).toHaveValue("6");
    await expect(pin).toHaveAccessibleName("Swap with pinned look: Fjord Cashmere");
    await page.locator("#undo-style").click();
    await expect(top).toHaveValue("17");
    await page.locator("#redo-style").click();
    await expect(top).toHaveValue("0");
    await page.locator(".look").filter({ hasText: "Kit" }).click();
    await expect(pin).toBeHidden();
    await page.locator(".look").filter({ hasText: "Linnea" }).click();
    await pin.click();
    await expect(top).toHaveValue("17");
    await expect(page.locator("#style-hair")).toHaveValue("0");
    await button("Unpin").click();
    await expect(pin).toBeHidden();
});

test("Linnea’s rack and gallery share a draft without resetting the camera", async ({ dressing: page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".look").filter({ hasText: "Linnea" }).click();
    const rack = page.locator("#outfit-rack");
    const top = page.locator("#style-top");
    const hooks = rack.locator(".hanger");
    const fitted = castEnabled("Linnea");
    await expect(hooks).toHaveCount(3);
    await expect(hooks.first()).toHaveAttribute("aria-pressed", "true");
    const focus = async (id: string) => {
        await page.locator("#" + id).click();
        await expect(page.locator(".view-actions [aria-pressed=true]")).toHaveId(id);
    };
    await focus("face-zoom");
    await hooks.nth(1).click();
    await expect(hooks.nth(1)).toBeFocused();
    await expect(top).toHaveValue("1");
    await expect(page.locator("#face-zoom")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#equip-price")).toBeVisible();
    await page.locator("#undo-style").click();
    await expect(top).toHaveValue("0");
    await focus("detail-zoom");
    await hooks.last().click();
    await expect(top).toHaveValue("4");
    await expect(page.locator("#detail-zoom")).toHaveAttribute("aria-pressed", "true");
    await focus("shoe-zoom");
    if (fitted) {
        const next = rack.getByRole("button", { name: "Next hanger" });
        await next.click();
        await expect(top).toHaveValue("4");
        await rack.getByRole("button", { name: "Try on Nordic Breeze" }).click();
        await expect(page.locator(".lookbook .edits button[aria-pressed=true]")).toHaveText("Nordic Breeze");
        await expect(top).toHaveValue("28");
    }
    await expect(page.locator("#shoe-zoom")).toHaveAttribute("aria-pressed", "true");
    await focus("full-length");
    await page.locator("#turntable").press("+");
    await expect(page.locator(".view-actions [aria-pressed=true]")).toHaveCount(0);
    await hooks.last().click();
    await expect(page.locator(".view-actions [aria-pressed=true]")).toHaveCount(0);
    await page.locator("#turntable").press("Home");
    await expect(page.locator("#full-length")).toHaveAttribute("aria-pressed", "true");
    if (!fitted) await hooks.first().click();
    await enter(page);
    const close = await visit(page, ["Looks", "Clothing", "Hair", "Face", "Accessories", "Studio", "Boutique"]);
    await expect(page.locator("#model-name")).toHaveText("Linnea");
    await expect(top).toHaveValue(fitted ? "28" : "0");
    await close();
});

test("bedroom mirror edits only face and hair, with cancel, apply and paid previews", async ({ dressing: page }) => {
    const top = page.locator("#style-top");
    const first = await top.inputValue();
    await enter(page);
    const mirror = () => visit(page, ["Hair", "Face"], "open-mirror");
    const cancel = await mirror();
    await expect(page.locator(".saved-picker")).toBeHidden();
    await expect(page.locator(".preset-picker")).toBeHidden();
    const choices = page.getByRole("group", { name: "Hairstyle", exact: true }).getByRole("button");
    const price = boutiquePrices.hairStyle![1]!.price;
    await choices.nth(1).click();
    await expect(page.locator("#apply-style")).toContainText(`${price}c`);
    const balance = await page.locator("#crowns-balance").textContent();
    const views = page.getByRole("button", { name: "Three views" });
    await views.click();
    await expect(page.getByRole("dialog", { name: "Outfit views" }).getByRole("img")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(views).toBeFocused();
    await expect(page.locator("#apply-style")).toContainText(`${price}c`);
    await cancel();
    const apply = await mirror();
    await expect(page.locator("#style-hairStyle")).toHaveValue("0");
    await expect(page.locator("#crowns-balance")).toHaveText(balance!);
    await page.locator("#style-hair").selectOption("6");
    await expect(top).toHaveValue(first);
    await apply(true);
    const close = await visit(page, ["Looks", "Clothing", "Hair", "Face", "Accessories", "Studio", "Boutique"]);
    await expect(page.locator("#style-hair")).toHaveValue("6");
    await expect(top).toHaveValue(first);
    await close();
});

test("Willowbank shops share the mirror but not the catalog or editable fields", async ({ dressing: page }) => {
    await enter(page);
    const zone = Zone.Willowbank;
    await reachDistrict(page, zone, 20_000);
    await holdUntil(page, "ArrowDown", { zone, x: 6, z: 4 });
    await page.keyboard.press("ArrowLeft");
    await waitForTile(page, { zone, x: 5, z: 4 });
    const close = await visit(page, ["Clothing", "Accessories", "Boutique"]);
    await expect(page.locator("#open-mirror")).toBeHidden();
    await page.locator(".preset-picker summary").click();
    await page.locator("#style-collections").getByRole("button", { name: "Estate tailoring" }).click();
    await expect(page.locator("#style-hairStyle")).toHaveValue("0");
    const boutique = page.locator("#wardrobe-tabs").getByText("Boutique");
    await boutique.click();
    const catalog = page.locator("#boutique-catalog");
    await expect(catalog.locator(".hair-card")).toHaveCount(0);
    await expect(catalog.locator(".item-card").first()).toBeVisible();
    await close();
    await holdUntil(page, "ArrowLeft", { zone, x: 3, z: 4 });
    await holdUntil(page, "ArrowDown", { zone, x: 3, z: 6 });
    const leave = await visit(page, ["Hair", "Boutique"]);
    await expect(page.locator(".preset-picker")).toBeHidden();
    await expect(page.locator(".saved-picker")).toBeHidden();
    await boutique.click();
    await expect(catalog.locator(".hair-card")).toHaveCount(Object.keys(boutiquePrices.hairStyle!).length);
    await expect(catalog.locator(".item-card")).toHaveCount(0);
    await expect(page.locator("#face-zoom")).toHaveAttribute("aria-pressed", "true");
    await catalog.getByRole("button").first().click();
    await page.locator("#buy-selected").click();
    await page.locator("#wardrobe-tabs").getByText("Hair").click();
    await expect(page.getByRole("group", { name: "Hairstyle", exact: true }).getByRole("button").nth(1))
        .toHaveText(wardrobe.hairStyle[1]);
    await leave();
});
