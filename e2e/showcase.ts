import type { Page } from "@playwright/test";
import { SPAWN_TILES, Zone } from "../src/domain/map";
import { waitForTile } from "./map-route";

/** The name badge comes from the live marker entity, not the HUD or the room snapshot. */
export const lanternMarker = (page: Page) => page.locator(".world-labels").getByText("Warm Lantern", { exact: true });

/** Place a lantern at the owner's spawn and step aside so the camera sees the whole piece. */
export async function showLantern(page: Page) {
    await page.locator('.farm-render[data-world="3d"] #farm-world').waitFor();
    const tools = page.locator("#tools-panel > summary");
    await tools.click();
    await page.getByRole("button", { name: "Place decor" }).click();
    await page.getByRole("button", { name: /^Show off Warm Lantern/ }).click();
    await tools.click();
    const [x, z] = SPAWN_TILES[0];
    await page.keyboard.press("ArrowLeft");
    await waitForTile(page, { zone: Zone.Farm, x: x - 1, z }, 8000);
    await lanternMarker(page).waitFor();
}
