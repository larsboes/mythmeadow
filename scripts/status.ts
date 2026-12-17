/** Read the checkout, game registries and open GitHub issues. No asset generation or saved reports. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { cast, offeredCast, castStudy } from "../src/client/render/avatar/avatar-cast";
import { changedLooks } from "./avatar-inputs";
import { gitIn } from "./changes";
import { backgroundSlots, repositorySlots, slotReport } from "./test-job";
import { signatureFor, signatures } from "../src/client/render/avatar/avatar-signatures";
import { cardLook, outfits, outfitsFor } from "../src/client/views/lookbook";
import { characters, collectionWardrobe, styleCollections, type Wardrobe } from "../src/domain/characters";
import { FORAGE_SPOTS, SEEDS, VALLEY_NPCS } from "../src/domain/map";
import { regions } from "../src/domain/regions";
import { species } from "../src/domain/species";

const root = join(import.meta.dirname, "..");

const git = (...args: string[]) => gitIn(root, args);

/** Every checkout of this repository with its branch and number of local changes. */
export function worktrees(porcelain = git("worktree", "list", "--porcelain")) {
    return porcelain.split("\n\n").filter(Boolean).map(block => {
        const field = (name: string) => block.match(new RegExp(`^${name} (.*)$`, "m"))?.[1];
        const path = field("worktree")!;
        const status = Bun.spawnSync(["git", "--no-optional-locks", "-C", path, "status", "--porcelain"]);
        return { path, branch: field("branch")?.replace("refs/heads/", "") ?? "detached",
            changes: status.success ? status.stdout.toString().split("\n").filter(Boolean).length : null };
    });
}

// Long checks that write into a checkout. Another session may own them.
const checkCommands = /^\d+ (\S*\/)?(bun|node) .*(scripts\/(build-avatar|optimize-avatar|cast-review|avatar-review|checks|doctor|bake-portraits|bundle-game|e2e|benchmark-first-play|scene-shot(-soak)?|site)\.ts|playwright test)/;

/** Running checks on this machine, from `ps`. The command line shows which checkout runs it only when the path is absolute. */
export function runningChecks(ps = Bun.spawnSync(["ps", "-Ao", "pid=,command="]).stdout.toString()) {
    return ps.split("\n").map(line => line.trim()).filter(line => checkCommands.test(line))
        .map(line => line.slice(0, 140));
}

type Issue = { number: number; title: string; labels: readonly { name: string }[] };

/** Order open issues: the `now` label first, then by number. Reads `gh issue list --json` output. */
export function currentWork(json: string) {
    const issues = JSON.parse(json) as Issue[];
    const now = (issue: Issue) => issue.labels.some(label => label.name === "now");
    return issues.toSorted((a, b) => Number(now(b)) - Number(now(a)) || a.number - b.number)
        .map(issue => `#${issue.number} ${issue.title}${now(issue) ? " (now)" : ""}`);
}

/** Open issues through the GitHub CLI. Offline or signed out, report that instead of failing. */
function openIssues() {
    const gh = Bun.spawnSync(["gh", "issue", "list", "--state", "open", "--limit", "50", "--json", "number,title,labels"],
        { cwd: root, stderr: "pipe" });
    return gh.success ? currentWork(gh.stdout.toString()) : undefined;
}

/** Resolve fresh drafts through the same selectors as the editor, including build overrides. */
export function wardrobeStatus() {
    return characters.map(({ name }, index) => {
        function resolve(style: Wardrobe) {
            const mesh = signatureFor(index, style);
            if (!mesh || !signatures[mesh]) throw new Error(`Missing mesh registration for ${name}: ${mesh}`);
            return { mesh, fitted: Boolean(castStudy(mesh)) };
        }
        const cards = outfitsFor(name).map(card => ({ name: card.name, ...resolve(cardLook(index, card)) }));
        const collections = styleCollections.map(set => ({ id: set.id, ...resolve(collectionWardrobe(set, index)) }));
        const studio = offeredCast.filter(row => row.character === name && row.key in signatures).map(row => row.key);
        return { name, cards, collections, studio };
    });
}

/** Each checklist owns its path hints and the gates that `doctor` runs. Report every match without executing Markdown. */
export function matchingChecks(paths: string[]) {
    const dir = "docs/checks";
    return readdirSync(join(root, dir)).filter(entry => entry.endsWith(".md")).sort()
        .flatMap(entry => {
            const file = `${dir}/${entry}`;
            const name = entry.slice(0, -3);
            const header = readFileSync(join(root, file), "utf8").split(/^---\r?$/m)[1];
            const meta = Bun.YAML.parse(header ?? "") as { paths?: unknown; gates?: unknown } | null;
            const patterns = meta?.paths;
            if (typeof patterns !== "string" || !patterns.trim()) {
                throw new Error(`${file}: expected path patterns in the paths header`);
            }
            const gates = meta?.gates ?? [];
            if (!Array.isArray(gates) || gates.some(gate => typeof gate !== "string")) {
                throw new Error(`${file}: expected a list of bun run commands in the gates header`);
            }
            const globs = patterns.trim().split(/\s+/).map(pattern => new Bun.Glob(pattern));
            const matches = paths.filter(path => globs.some(glob => glob.match(path.replace(/^\.\//, ""))));
            return matches.length ? [{ name, file, matches, gates: gates as string[] }] : [];
        });
}

async function snapshot(paths: string[]) {
    // Report both paths of a rename so a move across layers matches both owners.
    const [branch, ...changes] = git("status", "--porcelain=v1", "-z", "--no-renames", "--branch",
        "--ahead-behind", "--untracked-files=all").split("\0").filter(Boolean);
    const scope = paths.length ? paths : changes.map(line => line.slice(3));
    return {
        git: { branch: branch!.slice(3), changes, recent: git("log", "-3", "--oneline").trimEnd().split("\n") },
        worktrees: worktrees(), running: runningChecks(),
        slots: process.platform === "darwin" ? slotReport(repositorySlots(), backgroundSlots()) : [],
        staleMeshes: (await changedLooks(cast, { quiet: true })).map(study => study.key),
        checks: matchingChecks(scope),
        world: { districts: regions.length, species: species.length, npcs: VALLEY_NPCS.length,
            seeds: SEEDS.length, forageSpots: FORAGE_SPOTS.length },
        mode: import.meta.env.VITE_AVATAR_STUDY || "default",
        wardrobe: wardrobeStatus(),
        issues: openIssues(),
    };
}

function report({ git, worktrees, running, slots, staleMeshes, checks, world, mode, wardrobe, issues }: Awaited<ReturnType<typeof snapshot>>) {
    const cards = wardrobe.flatMap(row => row.cards);
    const fitted = cards.filter(card => card.fitted).length;
    const table = [["Character", ...outfits.map(card => card.name), "Other Studio looks"],
        ...wardrobe.map(({ name, cards, studio }) => [
            name, ...outfits.map(outfit => {
                const card = cards.find(row => row.name === outfit.name);
                return card ? card.fitted ? card.mesh : "illustrated" : "—";
            }),
            studio.filter(mesh => !cards.some(card => card.mesh === mesh)).join(", ") || "—",
        ])];
    const widths = table[0]!.map((_, i) => Math.max(...table.map(row => row[i]!.length)));
    return [
        `${git.branch} · ${git.changes.length ? "local changes" : "clean"} (local refs)`,
        ...git.changes, ...git.recent, "",
        "Worktrees · one session each; do not edit another session's checkout",
        ...worktrees.map(({ path, branch, changes }) => `- ${branch} · ${changes ?? "?"} local changes · ${path}`),
        ...(running.length ? ["Running checks (may belong to another session):", ...running.map(line => `  ${line}`)] : []),
        ...slots,
        staleMeshes.length ? `Stale meshes: ${staleMeshes.length} (${staleMeshes.slice(0, 4).join(", ")}${staleMeshes.length > 4 ? ", …" : ""}). Run bun run build:avatar --changed.`
            : "Meshes match their recorded inputs.", "",
        "Verification guides · read before editing",
        ...(checks.length ? checks.flatMap(({ file, matches, gates }) => [`- ${file} (${matches.length} matched)`,
            ...gates.map(gate => `    bun run ${gate}`)]) : ["No path matches. Check AGENTS.md."]),
        ...(checks.length ? ["  Preview checks for the checkout: bun run doctor --plan"] : []), "",
        Object.entries(world).map(([label, count]) => `${label}: ${count}`).join(" · "),
        `Wardrobe (${mode}): ${fitted}/${cards.length} fresh cards use Blender`,
        ...table.map(row => row.map((cell, i) => cell.padEnd(widths[i]!)).join("  ").trimEnd()),
        "", "Open issues · gh issue list", ...(issues ? issues.map(item => `- ${item}`) : ["gh is unavailable or signed out."]),
        "", "Inventory only. Verify with bun run check or bun run doctor. Use bun run status --help for options.",
    ].join("\n");
}

if (import.meta.main) {
    const { values, positionals } = parseArgs({ args: process.argv.slice(2), allowPositionals: true, options: {
        json: { type: "boolean" }, help: { type: "boolean" }, for: { type: "boolean" },
    } });
    const usage = "Usage: bun run status [--json] [--for repo/path ...]";
    if (values.help) console.info(usage + "\nList verification guides for the worktree or the specified paths. No tests run.");
    else {
        if (Boolean(values.for) !== Boolean(positionals.length)) throw new Error(usage);
        const state = await snapshot(positionals);
        console.info(values.json ? JSON.stringify(state, null, 2) : report(state));
    }
}
