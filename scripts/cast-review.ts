/** Build a local review book from the same fresh drafts, mesh selectors and draw probe as the game. */
import { copyFile, mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { defaultWardrobe } from "../src/domain/characters";
import { castStudy } from "../src/client/render/avatar/avatar-cast";
import type { SignatureName } from "../src/client/render/avatar/avatar-signatures";
import { cardLook, outfitsFor } from "../src/client/views/lookbook";
import { lookCopy } from "../src/client/views/studio";
import { withReview, type ReviewLook } from "./avatar-capture";
import { wardrobeStatus } from "./status";
import { gallery } from "./cast-gallery";

type Entry = {
    id: string; character: string; title: string; mesh: SignatureName; fitted: boolean; sheet: string; sameOutfit: boolean;
    choice: ReviewLook & { select: NonNullable<ReviewLook["select"]> };
};

/** All fresh cards, then Studio looks not already shown by a card. Never pass off a signature sheet as another outfit. */
export function castPlan(names: string[]): Entry[] {
    const rows = wardrobeStatus();
    const requested = new Set(names.map(name => name.toLowerCase()));
    const missing = [...requested].filter(name => !rows.some(row => row.name.toLowerCase() === name));
    if (missing.length) throw new Error(`Unknown character: ${missing.join(", ")}. Choose from ${rows.map(row => row.name).join(", ")}.`);
    const plan: Entry[] = [];
    for (const [appearance, row] of rows.entries()) {
        const character = row.name, base = character.toLowerCase();
        if (requested.size && !requested.has(base)) continue;
        for (const [i, card] of outfitsFor(character).entries()) {
            const { mesh, fitted } = row.cards[i]!;
            const id = card.collection ? `${base}-${card.collection.id}` : base;
            plan.push({ id, character, title: card.name, mesh, fitted, sheet: `${id}-turnaround.png`,
                // Linnea’s sheets are projections. Kit’s original trousers no longer match.
                sameOutfit: base !== "linnea" && mesh !== "kit-survey" && mesh !== "mira-wayfarer" && mesh !== "mira-chic",
                choice: { appearance, select: { source: "card", label: card.name, style: cardLook(appearance, card) } } });
        }
        for (const mesh of row.studio) {
            if (row.cards.some(card => card.mesh === mesh)) continue;
            const style = { ...defaultWardrobe };
            castStudy(mesh)!.dress(style);
            const title = lookCopy[mesh].label;
            plan.push({ id: `studio-${mesh}`, character, title, mesh, fitted: true, sheet: `${base}-turnaround.png`,
                sameOutfit: mesh === "mira-study",
                choice: { appearance, select: { source: "studio", label: title, style } } });
        }
    }
    return plan;
}

/** One attempted capture. Failed rows remain visible but have no links to incomplete evidence. */
export type Result = Omit<Entry, "choice"> & { source: "card" | "studio"; error?: string };

async function review(plan: Entry[]) {
    await mkdir("avatar-review", { recursive: true });
    const root = await mkdtemp("avatar-review/cast-");
    const results: Result[] = [];
    console.info(`Reviewing ${plan.length} looks in ${root}`);
    await withReview(async capture => {
        for (const { choice, ...entry } of plan) {
            const dir = join(root, entry.id);
            const result: Result = { ...entry, source: choice.select.source };
            await mkdir(dir);
            try {
                await copyFile(join("art/characters/archive/illustrated", entry.sheet), join(dir, "reference.png"));
                await capture(dir, choice, true);
            } catch (error) {
                result.error = String(error);
                console.error(entry.id, result.error);
                process.exitCode = 1;
            }
            results.push(result);
            // Keep a partial gallery useful during a long review, but never label it complete.
            await Bun.write(join(root, "summary.json"), JSON.stringify({ planned: plan.length, results }, null, 2));
            await Bun.write(join(root, "index.html"), gallery(results, plan.length));
        }
    });
    console.info(`${results.filter(row => !row.error).length}/${plan.length} captured. Open ${resolve(root, "index.html")}`);
}

if (import.meta.main) {
    const args = process.argv.slice(2);
    if (args[0] === "--help") console.info("Usage: bun run review:cast [character ...]   (default: entire cast)");
    else await review(castPlan(args));
}
