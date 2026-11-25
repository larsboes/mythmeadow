import { mkdir } from "node:fs/promises";
import { creatures } from "../creature-models";
import { makeGlb } from "./glb";

const out = new URL("../art/creatures/", import.meta.url);
await mkdir(out, { recursive: true });

for (const [name, model] of Object.entries(creatures)) {
    await Bun.write(new URL(`${name}.glb`, out), makeGlb(name, model, "Fablefurrow creature models"));
}
