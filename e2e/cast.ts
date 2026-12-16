import type { Page } from "@playwright/test";
import { characters } from "../src/domain/characters";

/** Use the same group switch players use before choosing a portrait. */
export async function chooseCharacter(page: Page, name: string) {
    const group = characters.find(row => row.name === name)!.group;
    const button = page.getByRole("button", { name: group, exact: true });
    if (await button.getAttribute("aria-pressed") !== "true") await button.click();
    await page.locator(".look").filter({ hasText: name }).click();
}

/** Mirror of `castEnabled` in `src/client/render/avatar/avatar-cast.ts` for the Node test runner, which has no `import.meta.env`. */
export function castEnabled(character: string) {
    const flag = process.env.VITE_AVATAR_STUDY;
    return !flag || flag === "cast" || flag === character.toLowerCase();
}
