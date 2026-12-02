import { mkdir } from "node:fs/promises";
import { creatures } from "../src/client/render/creature-models";
import { makeGlb } from "./glb";

const requested = process.argv.slice(2);
const models = requested.length ? requested.map((name) => {
    if (!Object.hasOwn(creatures, name)) throw new Error(`Unknown creature: ${name}`);
    return [name, creatures[name]!] as const;
}) : Object.entries(creatures);

const out = new URL("../art/creatures/", import.meta.url);
await mkdir(out, { recursive: true });

for (const [name, model] of models) {
    await Bun.write(new URL(`${name}.glb`, out), makeGlb(name, model, "Fablefurrow creature models"));
}
