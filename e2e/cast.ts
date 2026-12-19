import type { Page } from "@playwright/test";
import { characters } from "../src/domain/characters";

/** Use the same group switch players use before choosing a portrait. */
export async function chooseCharacter(page: Page, name: string) {
    const group = characters.find(row => row.name === name)!.group;
    const button = page.getByRole("button", { name: group, exact: true });
    if (await button.getAttribute("aria-pressed") !== "true") await button.click();
    await page.locator(".look").filter({ hasText: name }).click();
}
