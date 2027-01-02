/** Write the shoes that every outfit can change into, `mira-shoes`. They come from Mira's Wayfarer export. */
import { join } from "node:path";
import { readPacked } from "../../src/client/render/avatar/avatar-glb";
import { decodeMeshFile } from "../../src/client/render/avatar/avatar-mesh-file";
import { encodeMeshFile, readPackedPieces } from "../avatar-mesh-encoder";
import { blender } from "../blender";
import { samePacked } from "./drift";

/** The look whose Blender source also holds the shoe kit. */
export const shoeLook = "mira-wayfarer";
const kit = "mira-shoes", meshes = "art/characters/meshes";

/** Build the kit from the `mira-wayfarer` export in `root`. A kit that only drifts in paint stays. */
export async function buildShoes(root: string) {
    const source = join(root, shoeLook, shoeLook), dir = join(root, kit);
    await blender("export-avatar-mesh.py", join(source, "look.blend"), join(source, "shoes.json"), dir);
    const pieces = readPackedPieces(await Bun.file(join(dir, `${kit}.packed`)).bytes());
    const target = Bun.file(join(meshes, `${kit}.mesh`));
    const kept = await decodeMeshFile(await target.bytes());
    await Bun.write(join(meshes, `${kit}.ts`), Bun.file(join(dir, `${kit}.ts`)));
    if (pieces.length === kept.length && pieces.every((piece, i) => samePacked(readPacked(piece), readPacked(kept[i]!)))) return;
    await Bun.write(target, await encodeMeshFile(pieces));
}
