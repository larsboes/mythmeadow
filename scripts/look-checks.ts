/**
 * Receipts for single looks of `build:avatar --check`. A look that passed on the same recorded inputs, runtime files
 * and check tools would rebuild to the same bytes, so the check skips it. `--fresh` checks it again.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import type { Study } from "../src/client/render/avatar/avatar-cast";
import { digestFiles, lookRequest, outputDigest, readInputs, savedControls, type InputRecord } from "./avatar-inputs";
import { readReceipts, receiptFile, saveReceipt } from "./receipts";

const root = resolve(import.meta.dirname, "..");
/** Enough for every look of several branches. */
const kept = 3000;
/** Generated meshes are per-look outputs. Each look's record covers its own. */
const outputs = /^art\/characters\/meshes\//;
/** What a check runs besides its TypeScript and the traced Blender inputs: the clearance script, its self-test and the packages. */
export const checkTools = ["scripts/character/check_fit.py", "scripts/character/test_fit.py", "bun.lock"] as const;

/** Repository files that `entry` imports, transitively, as sorted repository paths. Packages are covered by `bun.lock`. */
export function moduleClosure(entry: string, base = root) {
    const transpiler = new Bun.Transpiler({ loader: "ts" });
    const seen = new Set<string>();
    const stack = [resolve(base, entry)];
    while (stack.length) {
        const file = stack.pop()!;
        if (seen.has(file)) continue;
        seen.add(file);
        if (!/\.[cm]?tsx?$/.test(file)) continue;
        for (const { path } of transpiler.scanImports(readFileSync(file, "utf8"))) {
            if (path.startsWith(".")) stack.push(Bun.resolveSync(path, dirname(file)));
        }
    }
    return [...seen].map(file => relative(base, file)).filter(path => !outputs.test(path)).sort();
}

/** First line of `blender --version`, or a marker when Blender is missing. */
export function blenderVersion() {
    const blender = Bun.spawnSync(["blender", "--version"]);
    return blender.success ? blender.stdout.toString().split("\n", 1)[0]! : "no blender";
}

/** Digest of the check's own code and tools. Any change re-checks every look. */
export function toolDigest(blender = blenderVersion()) {
    return digestFiles([...moduleClosure("scripts/build-avatar.ts"), ...checkTools], JSON.stringify([Bun.version, process.platform, process.arch, blender]));
}

/** Key of one look's current state, or undefined when its sources or runtime files no longer match its record. */
export async function lookKey(study: Study, record: InputRecord, tools: string) {
    const entry = record[study.key];
    if (!entry) return undefined;
    if (await digestFiles(entry.files, JSON.stringify(lookRequest(study, await savedControls(study.key)))) !== entry.inputs) return undefined;
    if (await outputDigest(study.key) !== entry.outputs) return undefined;
    return createHash("sha256").update(JSON.stringify([study.key, entry.inputs, entry.outputs, tools])).digest("hex");
}

/** Receipts of the repository's looks. Worktrees share them in the Git common directory. */
export async function lookChecks({ fresh = false, file = receiptFile(root, "mythmeadow-look-checks-v1.json"), blender = blenderVersion() } = {}) {
    const tools = await toolDigest(blender);
    const store = fresh ? {} : readReceipts(file);
    return {
        /** Looks among `studies` that passed on their current inputs. */
        async passed<T extends Study>(studies: readonly T[]) {
            const record = await readInputs();
            const reused = new Set<string>();
            for (const study of studies) {
                const key = await lookKey(study, record, tools);
                if (key && store[key]) reused.add(study.key);
            }
            return reused;
        },
        /**
         * Save receipts after the input record is written. A look whose files changed during the run, or a run whose
         * check code changed, saves nothing.
         */
        async save(passed: readonly { study: Study; ms: number }[]) {
            if (!passed.length || await toolDigest(blender) !== tools) return 0;
            const record = await readInputs();
            let saved = 0;
            for (const { study, ms } of passed) {
                const key = await lookKey(study, record, tools);
                if (!key) continue;
                saveReceipt(key, { gate: `build:avatar --check ${study.key}`, passedAt: new Date().toISOString(), ms }, file, kept);
                saved++;
            }
            return saved;
        },
    };
}
