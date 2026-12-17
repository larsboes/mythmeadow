import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { prose } from "./changes";

/** Bun's --changed takes a Git ref, not the set of edits since a local pass. Follow imports without executing any modules. */
function affectedTests(paths: readonly string[]) {
    const scan = new Bun.Transpiler({ loader: "ts" });
    const tests = [...new Bun.Glob("src/tests/**/*.test.ts").scanSync({ onlyFiles: true })];
    const consumers = new Map<string, Set<string>>();
    const modules = new Set(tests);
    for (const file of modules) {
        for (const entry of scan.scanImports(readFileSync(file, "utf8"))) {
            if (!entry.path.startsWith(".")) continue;
            const dependency = relative(process.cwd(), Bun.resolveSync(entry.path, resolve(dirname(file))));
            if (!dependency.endsWith(".ts") || dependency.startsWith("../")) continue;
            modules.add(dependency);
            const parents = consumers.get(dependency) ?? new Set<string>();
            parents.add(file);
            consumers.set(dependency, parents);
        }
    }
    const affected = new Set(paths);
    for (const file of affected) for (const parent of consumers.get(file) ?? []) affected.add(parent);
    return { selected: tests.filter(test => affected.has(test)), modules, total: tests.length };
}

/** Files read from disk do not appear in the import graph. Keep integration work visible, never use an empty Bun filter. */
export function quickPlan(paths: readonly string[]) {
    const tests = new Set<string>();
    const deferred: string[] = [];
    const code: string[] = [];
    for (const path of paths) {
        if (prose.test(path) || path === "package.json" || path.startsWith("src/")) tests.add("src/tests/repo-rules.test.ts");
        if (path.startsWith("docs/checks/")) tests.add("src/tests/incremental-tools.test.ts");
        if (prose.test(path)) continue;
        if (/^src\/(client|domain|game)\/.*\.ts$/.test(path)) tests.add("src/tests/layers.test.ts");
        if (!existsSync(path)) deferred.push(`${path} (removed)`);
        else if (/^(src|scripts|e2e)\/.*\.ts$/.test(path)) code.push(path);
        else deferred.push(`${path} (outside TypeScript imports)`);
    }
    if (code.length) {
        const { selected, modules, total } = affectedTests(code);
        for (const file of selected) tests.add(file);
        for (const file of code) if (!modules.has(file)) deferred.push(`${file} (no importing unit test)`);
        if (tests.size >= total) throw new Error("These edits affect the entire unit suite. Review bun run doctor --plan before integration.");
    }
    return { tests: [...tests].sort(), deferred };
}
