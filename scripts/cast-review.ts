/** Build a local review book from the same fresh drafts, mesh selectors and draw probe as the game. */
import { copyFile, mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { defaultWardrobe } from "../src/domain/characters";
import { castStudy } from "../src/client/render/avatar/avatar-cast";
import type { SignatureName } from "../src/client/render/avatar/avatar-signatures";
import { cardLook, outfitsFor } from "../src/client/views/lookbook";
import { lookCopy } from "../src/client/views/studio";
import { withReview, type ReviewLook } from "./avatar-capture";
import { wardrobeStatus } from "./status";
import { gallery } from "./cast-gallery";
import { lookOutputs } from "./avatar-inputs";
import { buildBatch } from "./build-avatar";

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
export type Result = Omit<Entry, "choice"> & { source: "card" | "studio"; error?: string; stills?: boolean };

// A change here can alter every capture, so a changed-only review covers the whole cast.
const sharedPaths = [/^src\/client\/(render|views|styles)\//, /^scripts\/avatar-(capture|trace)\.ts$/,
    /^art\/characters\/meshes\/mira-shoes\.(ts|mesh)$/];

/** Plan entries whose runtime mesh changed against `ref`, including uncommitted edits. */
export function changedPlan(plan: Entry[], changed: readonly string[]) {
    if (changed.some(path => sharedPaths.some(shared => shared.test(path)))) {
        console.info("Shared renderer or capture code changed. Reviewing every selected look.");
        return plan;
    }
    const files = new Set(changed);
    return plan.filter(entry => lookOutputs(entry.mesh).some(file => files.has(file)));
}

function changedFiles(ref: string) {
    const run = Bun.spawnSync(["git", "diff", "--name-only", ref, "--"]);
    if (!run.success) throw new Error(`git diff ${ref} failed: ${run.stderr}`);
    const untracked = Bun.spawnSync(["git", "ls-files", "--others", "--exclude-standard"]).stdout.toString();
    return [...run.stdout.toString().split("\n"), ...untracked.split("\n")].filter(Boolean);
}

async function review(plan: Entry[], jobs: number, stills: boolean) {
    await mkdir("avatar-review", { recursive: true });
    const root = await mkdtemp("avatar-review/cast-");
    const results: Result[] = [];
    console.info(`Reviewing ${plan.length} looks in ${root} with up to ${jobs} pages.`);
    await withReview(async capture => {
        // Each look has its own context and folder. A failed look stays in the gallery without links.
        await buildBatch(plan.map((entry, index) => ({ key: entry.id, entry, index })), jobs, async ({ entry: { choice, ...entry }, index }) => {
            const dir = join(root, entry.id);
            const result: Result = { ...entry, source: choice.select.source, ...(stills && { stills }) };
            await mkdir(dir);
            try {
                await copyFile(join("art/characters/archive/illustrated", entry.sheet), join(dir, "reference.png"));
                await capture(dir, choice, !stills);
            } catch (error) {
                result.error = String(error);
                console.error(entry.id, result.error);
                process.exitCode = 1;
            }
            results[index] = result;
            const done = results.filter(Boolean);
            // Keep a partial gallery useful during a long review, but never label it complete.
            await Bun.write(join(root, "summary.json"), JSON.stringify({ planned: plan.length, results: done }, null, 2));
            await Bun.write(join(root, "index.html"), gallery(done, plan.length));
        });
    });
    console.info(`${results.filter(row => row && !row.error).length}/${plan.length} captured. Open ${resolve(root, "index.html")}`);
}

const usage = `Usage: bun run review:cast [character ...] [--changed [--since ref]] [--jobs N] [--stills]
  character    Review only these characters (default: entire cast).
  --changed    Review only looks whose runtime mesh differs from --since (default main), plus
               uncommitted edits. Shared renderer changes select every look.
  --jobs N     Capture up to N looks at once (default 1). Each look still gets a fresh page.
  --stills     Skip portraits, video and the walk passes (about 3x faster). Not a final review.`;

if (import.meta.main) {
    const { values, positionals } = parseArgs({ args: process.argv.slice(2), allowPositionals: true, options: {
        changed: { type: "boolean" }, stills: { type: "boolean" }, since: { type: "string", default: "main" }, jobs: { type: "string", default: "1" }, help: { type: "boolean" },
    } });
    if (values.help) console.info(usage);
    else {
        let plan = castPlan(positionals);
        if (values.changed) plan = changedPlan(plan, changedFiles(values.since));
        if (!plan.length) console.info("No selected look changed. Nothing to review.");
        else await review(plan, Number(values.jobs), Boolean(values.stills));
    }
}
