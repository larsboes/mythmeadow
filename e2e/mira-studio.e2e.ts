import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { castEnabled, chooseCharacter } from "./cast";

const study = castEnabled("Mira");

test("Mira's fitted studio shares cuts and restores a custom look", async ({ page }, info) => {
    const farm = await startFarmServer();
    const faults: string[] = [];
    page.on("pageerror", error => faults.push(error.message));
    try {
        await page.goto(`${farm.url}?character=mira&solo=1`);
        await page.locator("#enter-valley").click();
        const studio = page.locator("#wardrobe-tabs").getByRole("button", { name: "Studio" });
        const panel = page.locator(".fit-studio");
        const summer = panel.getByRole("button", { name: "Summer Promenade" });
        await studio.click();
        if (!study) {
            await expect(page.locator("#picker")).toBeVisible();
            await expect(summer).toBeHidden();
            await expect(page.locator("#style-stature")).toBeVisible();
            return;
        }
        const wayfarer = panel.getByRole("button", { name: "Wayfarer", exact: true });
        await expect(wayfarer).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#style-top")).toHaveValue("22");
        await panel.getByRole("button", { name: "Creek Guide" }).click();
        await expect(page.locator("#style-top")).toHaveValue("0");
        await page.locator("#wardrobe-tabs").getByRole("button", { name: "Looks", exact: true }).click();
        await page.getByRole("button", { name: "Signature Wayfarer", exact: true }).click();
        await expect(page.locator("#style-top")).toHaveValue("22");
        await studio.click();
        for (const label of ["Creekside", "Ferry Day", "Wayfarer"]) {
            const cut = panel.getByRole("button", { name: label, exact: true });
            await cut.click();
            await expect(cut).toHaveAttribute("aria-pressed", "true");
        }
        await page.locator("#undo-style").click();
        await expect(panel.getByRole("button", { name: "Ferry Day" })).toHaveAttribute("aria-pressed", "true");
        await summer.click();
        await page.locator("#style-stature").fill("3");
        await page.locator("#style-waist").fill("-2");
        await panel.getByRole("button", { name: "Hair & clips" }).click();
        await page.locator("#style-hairLength").fill("2");
        await page.locator("#style-ornament").selectOption({ label: "Butterfly" });
        await page.locator("#style-ornamentSide").selectOption({ label: "Right" });
        await page.locator("#style-ornamentDye").selectOption({ label: "River blue" });
        await panel.getByRole("button", { name: "Outfit" }).click();
        const shoes = panel.getByRole("combobox", { name: "Shoes", exact: true });
        await shoes.selectOption({ label: "White sneakers" });
        await expect(page.locator("#style-bootHeight")).toBeHidden();
        await shoes.selectOption({ label: "Lace-up boots" });
        await expect(page.locator("#style-bootHeight")).toBeVisible();
        await shoes.selectOption({ label: "Pumps" });
        await page.locator("#wardrobe-tabs").getByRole("button", { name: "Looks", exact: true }).click();
        await page.getByRole("button", { name: "Signature Wayfarer", exact: true }).click();
        await expect(page.locator("#style-footwear")).toHaveValue("8");
        await expect(page.locator(".look-rail strong")).toHaveText("Wayfarer");
        await page.locator("#outfit-rack").getByRole("button", { name: "Try on River Festival" }).click();
        await expect(page.locator("#style-footwear")).toHaveValue("8");
        await expect(page.locator("#style-top")).toHaveValue("4");
        await studio.click();
        await wayfarer.click();
        await expect(shoes).toHaveValue("8");
        await expect(wayfarer).toHaveAttribute("aria-pressed", "true");
        await summer.click();
        await expect(shoes).toHaveValue("8");
        await page.locator("#style-hem").fill("2");
        await page.locator("#style-blouseDye").selectOption({ label: "Forest" });
        await page.locator("#style-skirtFinish").selectOption({ label: "Satin" });
        await expect(page.locator("#turntable")).not.toHaveAttribute("aria-busy", "true");
        const camera = page.getByRole("button", { name: "Camera", exact: true });
        await expect(page.locator("#show-front")).toBeHidden();
        await camera.click();
        await expect(camera).toHaveAttribute("aria-expanded", "true");
        await page.locator("#show-front").click();
        await camera.click();
        await expect(page.locator("#show-front")).toBeHidden();
        await page.locator(".dressing-room").screenshot({ path: info.outputPath("studio.png") });
        await page.locator(".saved-picker summary").click();
        await page.locator("#look-name").fill("Creek festival");
        await page.locator("#save-look").click();
        await panel.getByRole("button", { name: "Reset fit" }).click();
        await expect(page.locator("#style-hem")).toHaveValue("0");
        await chooseCharacter(page, "Rowan");
        if (castEnabled("Rowan")) {
            await summer.click();
            await expect(summer).toHaveAttribute("aria-pressed", "true");
            await expect(shoes).toHaveValue("0");
        } else {
            await expect(summer).toBeHidden();
            await expect(shoes).toBeHidden();
        }
        await expect(studio).toBeVisible();
        await page.reload();
        await page.locator("#enter-valley").click();
        await page.locator(".saved-picker summary").click();
        await page.locator("#named-looks").selectOption({ label: "Creek festival" });
        await studio.click();
        await expect(page.locator("#style-stature")).toHaveValue("3");
        await expect(page.locator("#style-waist")).toHaveValue("-2");
        await expect(page.locator("#style-ornament")).toHaveValue("1");
        await expect(page.locator("#style-footwear")).toHaveValue("8");
        await expect(page.locator("#style-hem")).toHaveValue("2");
        await page.setViewportSize({ width: 390, height: 844 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        await page.locator("#style-legs").scrollIntoViewIfNeeded();
        await expect(page.locator("#turntable")).toBeInViewport();
        await page.screenshot({ path: info.outputPath("mobile.png") });
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.locator("#create").click();
        await page.locator("#game-menu > summary").click();
        await page.locator("#visit-style-shop").click();
        await studio.click();
        await expect(page.locator("#style-waist")).toHaveValue("-2");
        await panel.getByRole("button", { name: "Outfit" }).click();
        await expect(shoes).toHaveValue("8");
        await shoes.selectOption({ label: "Outfit shoes" });
        await expect(page.locator("#style-footwear")).toHaveValue("0");
        await panel.getByRole("button", { name: "Body", exact: true }).click();
        await page.locator("#style-waist").fill("1");
        await page.locator("#apply-style").click();
        await expect.poll(() => page.evaluate(() =>
            JSON.parse(localStorage.getItem("mythmeadow:wardrobe") ?? "null")?.style.slots.waist,
        )).toBe(1);
        expect(faults).toEqual([]);
    } finally {
        await farm.close();
    }
});
