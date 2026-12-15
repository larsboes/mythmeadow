import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { scripts, version } from "../../package.json";

// Enforces AGENTS.md rules that a reviewer would otherwise check by hand.
const root = join(import.meta.dirname, "../..");
const markdown = ["README.md", "AGENTS.md", "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md", "CODE_OF_CONDUCT.md", "LICENSE-ART.md", "NOTICE.md", "TRADEMARKS.md", ".github/pull_request_template.md",
    "art/characters/archive/illustrated/README.md",
    ...["docs", ".claude/skills"].flatMap(dir => readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
        .filter(file => file.endsWith(".md")).map(file => `${dir}/${file}`))];

/** Tracked files and their folders. A gitignored local file exists here but not in a checkout. */
const tracked = (() => {
    const git = Bun.spawnSync(["git", "ls-files"], { cwd: root });
    if (git.exitCode !== 0) return undefined;
    const paths = new Set<string>();
    for (const file of git.stdout.toString().split("\n").filter(Boolean)) {
        for (let path = file; path !== "."; path = dirname(path)) paths.add(path);
    }
    return paths;
})();
const isTracked = (target: string) => !tracked || tracked.has(relative(root, target).replace(/\/$/, "")) || relative(root, target) === "";

/** GitHub's heading anchor: lowercase, punctuation removed, spaces as hyphens. */
const anchor = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");

function headings(file: string) {
    return new Set([...readFileSync(file, "utf8").matchAll(/^#+ (.+)$/gm)].map((match) => anchor(match[1]!)));
}

test("repo links in the docs point at files and headings that exist", () => {
    const broken = markdown.flatMap((doc) => {
        const text = readFileSync(join(root, doc), "utf8");
        return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]!)
            .filter((link) => !/^[a-z]+:/.test(link))
            .filter((link) => {
                const [path, hash] = link.split("#");
                const target = path ? join(root, dirname(doc), path) : join(root, doc);
                if (!existsSync(target) || !isTracked(target)) return true;
                return Boolean(hash) && target.endsWith(".md") && !headings(target).has(hash!);
            })
            .map((link) => `${doc} → ${link}`);
    });
    expect(broken).toEqual([]);
});

test("documented Bun commands exist in package.json", () => {
    const unknown = markdown.flatMap(doc => {
        const text = readFileSync(join(root, doc), "utf8");
        // Prototype records, the dated log and the archive preserve historical commands and pins.
        if (text.includes("> [!NOTE] Prototype record") || doc === "docs/project/log.md" || doc.startsWith("docs/project/archive/")) return [];
        return [...text.matchAll(/\bbun run ([\w:-]+)/g)]
            .filter(([, name]) => !Object.hasOwn(scripts, name!))
            .map(([, name]) => `${doc} → bun run ${name}`);
    });
    expect(unknown).toEqual([]);
});

test("the newest changelog release matches the package version", () => {
    const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
    const releases = [...changelog.matchAll(/^## \[([^\]]+)\]/gm)].map(([, name]) => name!);
    expect(releases.slice(0, 2)).toEqual(["Unreleased", version]);
});

test("source modules stay under 350 lines", () => {
    const src = join(root, "src");
    const long = readdirSync(src, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".ts"))
        .map((file) => [relative(root, join(src, file)), readFileSync(join(src, file), "utf8").split("\n").length] as const)
        .filter(([, lines]) => lines > 350)
        .map(([file, lines]) => `${file}: ${lines}`);
    expect(long).toEqual([]);
});
