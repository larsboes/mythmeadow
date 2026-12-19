import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

/**
 * Every export from `src/` must be imported by another module. Follows the import graph, not names,
 * so a word that happens to match elsewhere does not hide an unused export. A namespace import,
 * `typeof import()` or a dynamic import counts every exported name that appears in the importer.
 * The project emits no declaration files, so a type that only an exported signature names may stay local.
 */
const root = join(import.meta.dirname, "../..");

const sources = (() => {
    const git = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard", "*.ts", "*.svelte"], { cwd: root });
    if (!git.success) throw new Error(git.stderr.toString());
    return git.stdout.toString().split("\n").filter(Boolean);
})();

const declared = /^export\s+(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([\w$]+)/gm;
const localList = /^export\s+(?:type\s+)?\{([^}]*)\}\s*(?!\s*from)(?=;|$)/gm;
// `import x, { a, b as c } from "spec"`, `import * as ns from`, `export { a } from`, `export * from`.
const fromClause = /\b(import|export)\s+(?:type\s+)?([^;"'`]*?)\s*from\s*["']([^"']+)["']/g;
// `import("spec")`, also inside `typeof import("spec")`.
const dynamic = /\bimport\(\s*["']([^"']+)["']\s*\)/g;

const names = (list: string, side: "local" | "exported") => list.split(",").map(part => {
    const [local, exported = local] = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/);
    return (side === "local" ? local : exported)?.trim() ?? "";
}).filter(Boolean);

/** The tracked file a relative specifier names, or undefined for a package or a missing file. */
function resolve(from: string, spec: string) {
    if (!spec.startsWith(".")) return undefined;
    const base = normalize(join(dirname(from), spec)).replace(/\.js$/, "");
    return [base, `${base}.ts`, join(base, "index.ts")].find(path => path.endsWith(".ts") && existsSync(join(root, path)));
}

function scan() {
    const text = new Map(sources.map(file => [file, readFileSync(join(root, file), "utf8")]));
    const exports = new Map<string, Set<string>>();
    for (const [file, body] of text) {
        if (!file.startsWith("src/")) continue;
        const own = new Set([...body.matchAll(declared)].map(([, name]) => name!));
        for (const [, list] of body.matchAll(localList)) for (const name of names(list!, "exported")) own.add(name);
        exports.set(file, own);
    }
    const used = new Map<string, Set<string>>();
    const stars = new Map<string, string[]>();
    const mark = (file: string, name: string, seen = new Set<string>()) => {
        if (seen.has(file)) return;
        seen.add(file);
        if (exports.get(file)?.has(name)) used.set(file, (used.get(file) ?? new Set()).add(name));
        // A barrel passes the name on to each module it re-exports with `export *`.
        for (const target of stars.get(file) ?? []) mark(target, name, seen);
    };
    const imports: { importer: string; target: string; clause: string; kind: string }[] = [];
    for (const [importer, body] of text) {
        for (const [, kind, clause, spec] of body.matchAll(fromClause)) {
            const target = resolve(importer, spec!);
            if (!target) continue;
            if (kind === "export" && clause!.trim() === "*") stars.set(importer, [...stars.get(importer) ?? [], target]);
            else imports.push({ importer, target, clause: clause!, kind: kind! });
        }
        for (const [, spec] of body.matchAll(dynamic)) {
            const target = resolve(importer, spec!);
            if (target) imports.push({ importer, target, clause: "*", kind: "import" });
        }
    }
    for (const { importer, target, clause } of imports) {
        const list = /\{([^}]*)\}/.exec(clause)?.[1];
        if (list !== undefined) for (const name of names(list, "local")) mark(target, name);
        if (!/\*/.test(clause)) continue;
        // Count the exports that the importer names anywhere, such as `ns.name` or `({ name }) =>`.
        const body = text.get(importer)!;
        for (const name of exports.get(target) ?? []) {
            if (new RegExp(`(?<![\\w$])${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(body)) mark(target, name);
        }
    }
    return [...exports].flatMap(([file, own]) => [...own].filter(name => !used.get(file)?.has(name)).map(name => `${file}: ${name}`));
}

test("every export from src is imported by another module", () => {
    expect(scan()).toEqual([]);
});
