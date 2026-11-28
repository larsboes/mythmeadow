import type { Page } from "@playwright/test";
import { BREEDING_LEVEL } from "../src/domain/breeding";
import { levelFor, TRAINING_XP_CAP } from "../src/domain/creature-roster";
import { species } from "../src/domain/species";
import { hybridCases, speciesId } from "../src/tests/fixtures/breeding";

const parents = ["mosskip", "dewfin"].map(speciesId);
const hybrids = hybridCases.map(([, , child]) => speciesId(child));
const lineup = [...hybrids.map((species) => ({ species, shiny: false })), { species: hybrids[0]!, shiny: true }];

/** Two eligible parents followed by the four hybrids and a palette comparison. */
export function breedingShotEntries() {
    const xp = Array.from({ length: TRAINING_XP_CAP + 1 }, (_, i) => i).find((xp) => levelFor(xp) === BREEDING_LEVEL)!;
    return [...parents.map((species) => ({ species, shiny: false, xp })),
        ...lineup.map((creature) => ({ ...creature, xp: 0 }))];
}

/** Lay the real egg and capture the live portraits of each hybrid and a shiny variant. */
export async function captureBreeding(page: Page, file: (name: string) => string) {
    const panel = page.locator("#companion-panel");
    await panel.locator("summary").click();
    const breeding = panel.getByRole("region", { name: "Breeding" });
    await breeding.getByRole("button", { name: "Breed", exact: true }).click();
    const egg = breeding.locator(".breeding-egg");
    await egg.waitFor();
    const timer = breeding.getByText(/^Hatches in \d+s$/);
    await timer.waitFor();
    console.log(`Confirmed incubating eggs: ${await egg.count()} (${await egg.textContent()}; ${await timer.textContent()})`);
    await page.screenshot({ path: file("egg") });
    console.log(file("egg"));

    const portraits = [];
    for (const [index, creature] of lineup.entries()) {
        const slot = index + parents.length + 1;
        const entry = species[creature.species]!;
        const label = `${entry.name} · Active${creature.shiny ? " · Shiny" : ""}`;
        await panel.getByRole("button", { name: `Switch to #${slot}`, exact: true }).click();
        const title = panel.getByText(label, { exact: true });
        await title.waitFor();
        const src = await title.locator("..").locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
        portraits.push({ src, name: `${entry.name}${creature.shiny ? " · Shiny" : ""}`, affinity: entry.affinity });
    }
    if (new Set(portraits.map(({ src }) => src)).size !== lineup.length) throw new Error("Expected distinct hybrid and shiny portrait rasters");
    const gallery = await page.context().newPage();
    try {
        await gallery.setContent(`<!doctype html><title>Farm hybrids</title>
            <style>
                body { background: #23382f; color: #f4ead1; font: 18px system-ui; padding: 30px; margin: 0; }
                h1 { font: bold 36px Georgia, serif; margin: 0 0 22px; }
                main { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
                figure { text-align: center; margin: 0; padding: 14px 0 18px; border-radius: 15px; background: #ece7cc; color: #25352d; }
                img { max-width: 100%; display: block; margin: 0 auto; }
                small { display: block; margin-top: 5px; }
            </style><h1>Farm hybrids</h1><main></main>`);
        await gallery.locator("main").evaluate(async (main, portraits) => {
            for (const { src, name, affinity } of portraits) {
                const image = new Image();
                image.src = src;
                await image.decode();
                const figure = document.createElement("figure");
                const caption = document.createElement("figcaption");
                const note = document.createElement("small");
                caption.textContent = name;
                note.textContent = affinity;
                caption.append(note);
                figure.append(image, caption);
                main.append(figure);
            }
        }, portraits);
        console.log(`Confirmed distinct portraits: ${await gallery.locator("figure").count()}`);
        await gallery.locator("body").screenshot({ path: file("hybrids") });
        console.log(file("hybrids"));
    } finally {
        await gallery.close();
    }
}
