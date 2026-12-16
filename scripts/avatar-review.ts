import { mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { characters, styleCollections } from "../src/domain/characters";
import { startJob } from "./test-job";
import { characterName, wardrobeEdit, withReview, type ReviewLook } from "./avatar-capture";

const output = "avatar-review";
const label = ({ appearance, preset, edits }: ReviewLook) =>
    `${characterName(appearance)}-${preset?.id ?? "default"}${edits?.length ? "-mixed" : ""}`;

const args = process.argv.slice(2);
const motion = args[0] === "--motion";
if (motion) args.shift();
const set = args.indexOf("--set");
const [first, second, ...extra] = set < 0 ? args : args.slice(0, set);
const edits = set < 0 ? [] : args.slice(set + 1).map(wardrobeEdit);
const catalogue = first === "--catalog";
const character = (catalogue ? second : first)?.toLowerCase();
const appearance = characters.findIndex((_, index) => characterName(index) === character);
const preset = catalogue ? undefined : styleCollections.find(({ id }) => id === second);
if (extra.length || (motion && catalogue) || (set >= 0 && (catalogue || !edits.length)) ||
    (character !== undefined && appearance < 0) || (!catalogue && (!character || (second && !preset)))) {
    console.error(`Usage: bun run review:avatar [--motion] <character> [preset-id] [--set field=index ...]\n` +
        `       bun run review:avatar --catalog [character]\n` +
        `Characters: ${characters.map((_, index) => characterName(index)).join(", ")}\n` +
        `Presets (omit for default): ${styleCollections.map(({ id }) => id).join(", ")}`);
    process.exit(1);
}
const selected = appearance >= 0 ? [appearance] : characters.map((_, index) => index);
const choices: ReviewLook[] = catalogue
    ? selected.flatMap(appearance => [undefined, ...styleCollections].map(preset => ({ appearance, preset })))
    : [{ appearance, preset, edits }];
startJob("background");
await withReview(async capture => {
    await mkdir(output, { recursive: true });
    const root = await mkdtemp(join(output, `${catalogue ? `catalog${character ? `-${character}` : ""}` : label(choices[0]!)}-`));
    const failures: string[] = [];
    for (const choice of choices) {
        const dir = catalogue ? join(root, label(choice)) : root;
        if (catalogue) await mkdir(dir);
        try {
            await capture(dir, choice, motion);
        } catch (error) {
            if (!catalogue) throw error;
            const failure = `${label(choice)}: ${String(error)}`;
            failures.push(failure);
            console.error(failure);
        }
    }
    if (catalogue) {
        console.log(`${choices.length - failures.length}/${choices.length} looks captured at ${root}/`);
        await Bun.write(join(root, "summary.json"), JSON.stringify({ looks: choices.length, failures }, null, 2));
        if (failures.length) process.exitCode = 1;
    }
});
