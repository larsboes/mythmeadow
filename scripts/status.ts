/** Read the checkout and game registries. No network, asset generation or saved reports. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cast, castStudy } from "../src/client/render/avatar/avatar-cast";
import { signatureFor, signatures } from "../src/client/render/avatar/avatar-signatures";
import { cardLook, outfits } from "../src/client/views/lookbook";
import { characters, collectionWardrobe, styleCollections, type Wardrobe } from "../src/domain/characters";
import { FORAGE_SPOTS, SEEDS, VALLEY_NPCS } from "../src/domain/map";
import { regions } from "../src/domain/regions";
import { species } from "../src/domain/species";

const root = join(import.meta.dirname, "..");

function git(...args: string[]) {
    const result = Bun.spawnSync(["git", "--no-optional-locks", ...args], { cwd: root });
    if (!result.success) throw new Error(result.stderr.toString().trim());
    return result.stdout.toString().trimEnd().split("\n");
}

/** Keep roadmap order. Read only the open items in the current section. */
export function currentWork(markdown: string) {
    const now = markdown.split(/^## Now[ \t]*\r?$/m)[1]?.split(/^## /m)[0];
    if (now === undefined) throw new Error("TODO.md needs a ## Now section");
    return [...now.matchAll(/^- \[ \] (.+)$/gm)].map(([, item]) => item!.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"));
}

/** Resolve fresh drafts through the same selectors as the editor, including build overrides. */
export function wardrobeStatus() {
    return characters.map(({ name }, index) => {
        function resolve(style: Wardrobe) {
            const mesh = signatureFor(index, style);
            if (!mesh || !signatures[mesh]) throw new Error(`Missing mesh registration for ${name}: ${mesh}`);
            return { mesh, fitted: Boolean(castStudy(mesh)) };
        }
        const cards = outfits.map(card => ({ name: card.name, ...resolve(cardLook(index, card)) }));
        const collections = styleCollections.map(set => ({ id: set.id, ...resolve(collectionWardrobe(set, index)) }));
        const studio = cast.filter(row => row.character === name && row.key in signatures).map(row => row.key);
        return { name, cards, collections, studio };
    });
}

function snapshot() {
    const [branch, ...changes] = git("status", "--porcelain=v1", "--branch", "--ahead-behind", "--untracked-files=normal");
    return {
        git: { branch: branch!.slice(3), changes, recent: git("log", "-3", "--oneline") },
        world: { districts: regions.length, species: species.length, npcs: VALLEY_NPCS.length,
            seeds: SEEDS.length, forageSpots: FORAGE_SPOTS.length },
        mode: import.meta.env.VITE_AVATAR_STUDY || "default",
        wardrobe: wardrobeStatus(),
        now: currentWork(readFileSync(join(root, "TODO.md"), "utf8")),
    };
}

function report({ git, world, mode, wardrobe, now }: ReturnType<typeof snapshot>) {
    const cards = wardrobe.flatMap(row => row.cards);
    const fitted = cards.filter(card => card.fitted).length;
    const table = [["Character", ...outfits.map(card => card.name), "Other Studio looks"],
        ...wardrobe.map(({ name, cards, studio }) => [
            name, ...cards.map(card => card.fitted ? card.mesh : "illustrated"),
            studio.filter(mesh => !cards.some(card => card.mesh === mesh)).join(", ") || "—",
        ])];
    const widths = table[0]!.map((_, i) => Math.max(...table.map(row => row[i]!.length)));
    return [
        `${git.branch} · ${git.changes.length ? "local changes" : "clean"} (local refs)`,
        ...git.changes, ...git.recent, "",
        Object.entries(world).map(([label, count]) => `${label}: ${count}`).join(" · "),
        `Wardrobe (${mode}): ${fitted}/${cards.length} fresh cards use Blender`,
        ...table.map(row => row.map((cell, i) => cell.padEnd(widths[i]!)).join("  ").trimEnd()),
        "", "Now · TODO.md", ...now.map(item => `- ${item.split(": ")[0]}`),
        "", "Inventory only. Verify with bun run check. Use bun run status --json for all collection routes.",
    ].join("\n");
}

if (import.meta.main) {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length && args[0] !== "--json")) throw new Error("Usage: bun run status [--json]");
    const state = snapshot();
    console.info(args.length ? JSON.stringify(state, null, 2) : report(state));
}
