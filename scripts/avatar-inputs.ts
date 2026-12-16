/** What each fitted look is built from: fit controls, the Blender request and the recorded source files. A stale export shows without Blender. */
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { Study } from "../src/client/render/avatar/avatar-cast";
import { pythonUnits } from "./python-units";

const root = resolve(import.meta.dirname, "..");
/** Committed beside the meshes. One entry per look, written by `bun run build:avatar` and its `--check`. */
export const inputsPath = resolve(root, "art/characters/meshes/inputs.json");
/** Source files, the request sent to Blender, and digests of both inputs and outputs. */
export type LookInputs = { files: string[]; inputs: string; outputs: string };
export type InputRecord = Record<string, LookInputs>;

/** Runtime files a look writes. Mira’s wayfarer also writes the shared shoe bundle. */
export function lookOutputs(key: string) {
    const files = [`${key}.ts`, `${key}.mesh`, `${key}-detail.webp`];
    if (key === "mira-wayfarer") files.push("mira-shoes.ts", "mira-shoes.mesh");
    return files.map(file => `art/characters/meshes/${file}`);
}

type PythonSources = Map<string, { bytes: Uint8Array; units: Map<string, string> }>;

async function readEntry(entry: string, sources: PythonSources) {
    const [file, unit] = entry.split("#") as [string, string?];
    const cached = sources.get(file);
    if (unit && cached) return cached.units.get(unit) ?? cached.bytes;

    const input = Bun.file(resolve(root, file));
    if (!await input.exists()) return "missing";
    const bytes = await input.bytes();
    if (!unit) return bytes;
    const units = pythonUnits(new TextDecoder().decode(bytes));
    sources.set(file, { bytes, units });
    return units.get(unit) ?? bytes;
}

/** Reuse parsed Python files within one scan only. Missing units still hash the whole file. */
export async function digestFiles(entries: readonly string[], extra = "", sources: PythonSources = new Map()) {
    const hash = createHash("sha256").update(extra);
    for (const entry of entries) hash.update(`\0${entry}\0`).update(await readEntry(entry, sources));
    return hash.digest("hex").slice(0, 16);
}

const tracer = "scripts/character/trace_inputs.py";

/** Merge the traces of one look into its record entry. */
export async function recordLook(key: string, traces: readonly string[], request: object): Promise<LookInputs> {
    // A tracer change can change what a record means, so it makes every record stale.
    const files = new Set<string>([tracer]);
    for (const trace of traces) for (const file of (await Bun.file(trace).json() as { files: string[] }).files) files.add(file);
    const sorted = [...files].sort();
    return { files: sorted, inputs: await digestFiles(sorted, JSON.stringify(request)), outputs: await outputDigest(key) };
}

/** Digest of the runtime files a look writes. */
export const outputDigest = (key: string) => digestFiles(lookOutputs(key));

export async function readInputs(): Promise<InputRecord> {
    const file = Bun.file(inputsPath);
    return await file.exists() ? await file.json() : {};
}

/** Keep keys sorted so parallel builds and partial runs produce a stable diff. */
export async function writeInputs(update: InputRecord) {
    const merged = { ...await readInputs(), ...update };
    const sorted = Object.fromEntries(Object.keys(merged).sort().map(key => [key, merged[key]!]));
    await Bun.write(inputsPath, JSON.stringify(sorted, null, 1) + "\n");
}

/** Why a look needs a rebuild, or null when its sources and runtime files match the record. */
async function staleReason(study: Study, record: InputRecord, request: object, sources: PythonSources) {
    const entry = record[study.key];
    if (!entry) return "no recorded inputs";
    if (await digestFiles(entry.files, JSON.stringify(request), sources) !== entry.inputs) return "sources changed";
    if (await outputDigest(study.key) !== entry.outputs) return "runtime files changed without a build";
    return null;
}

/** Maximum change from the original recipe. Sweep is in model units; other controls are fractions. */
export const controlLimits = { jaw: .03, width: .06, depth: .08, sweep: .06 } as const;
export type Controls = Partial<Record<keyof typeof controlLimits, number>>;

/** Reject typos and absolute overrides outside the authoring range. */
export function readControls(raw: unknown): Controls {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Expected an object of fit controls");
    for (const [field, value] of Object.entries(raw)) {
        if (!Object.hasOwn(controlLimits, field) || typeof value !== "number" || !Number.isFinite(value) ||
            Math.abs(value) > controlLimits[field as keyof Controls]) throw new Error(`Invalid fit control: ${field}`);
    }
    return raw as Controls;
}

/** Only a reviewed per-look file affects normal exports. Trial overrides stay in a private build directory. */
export async function savedControls(name: string) {
    const file = Bun.file(`art/characters/${name}.fit.json`);
    return await file.exists() ? readControls(await file.json()) : {};
}

/** The JSON files written beside a look before Blender runs. The input record hashes the same object. */
export function lookRequest(study: Study, values: Controls) {
    const request: { controls?: object; pattern?: object } = {};
    if (Object.keys(values).length) {
        const bindings = Object.fromEntries(Object.entries(study.pieces).map(([panel, spec]) => [panel, spec.binding]));
        request.controls = { name: study.key, bindings, limits: controlLimits, values };
    }
    if ("pattern" in study) {
        request.pattern = { pattern: study.pattern, character: study.character.toLowerCase(), recipe: study.recipe };
    }
    return request;
}

/** Looks whose sources or runtime files no longer match the input record, with the reason for each. */
export async function changedLooks(studies: readonly Study[], { quiet = false } = {}) {
    const record = await readInputs();
    const sources: PythonSources = new Map();
    const stale: Study[] = [];
    for (const study of studies) {
        const reason = await staleReason(study, record, lookRequest(study, await savedControls(study.key)), sources);
        if (!reason) continue;
        if (!quiet) console.info(`${study.key}: ${reason}`);
        stale.push(study);
    }
    return stale;
}

/** Looks rebuilt since a Git ref: their input record entry differs from the one committed there. */
export async function rebuiltSince(studies: readonly Study[], ref: string) {
    const show = Bun.spawnSync(["git", "show", `${ref}:art/characters/meshes/inputs.json`]);
    const before: InputRecord = show.success ? JSON.parse(show.stdout.toString()) : {};
    const now = await readInputs();
    const rebuilt = studies.filter(({ key }) => JSON.stringify(before[key]) !== JSON.stringify(now[key]));
    if (!rebuilt.length) console.info(`No look was rebuilt since ${ref}.`);
    return rebuilt;
}
