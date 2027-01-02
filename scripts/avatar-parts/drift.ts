/**
 * Tell a changed part from paint drift. Blender on Linux paints a few vertices of many looks 1/255 apart from macOS, with
 * everything else equal. A rebuild keeps the checked-in file of a part that only drifts.
 */
import { readGlb, type PackedPart } from "../../src/client/render/avatar/avatar-glb";

/** The largest paint difference, out of 255, that counts as drift. */
export const driftLimit = 1;

/** Whether two paint streams differ by drift at most. */
export const samePaint = (a: Uint8Array, b: Uint8Array) =>
    a.length === b.length && a.every((value, i) => Math.abs(value - b[i]!) <= driftLimit);

/** Whether two part glbs are the same part, apart from paint drift. */
export function onlyDrifts(fresh: Uint8Array, kept: Uint8Array) {
    const a = readGlb(fresh), b = readGlb(kept);
    return a.name === b.name && JSON.stringify(a.extras) === JSON.stringify(b.extras) && a.names.join() === b.names.join()
        && Bun.deepEquals(a.indices, b.indices)
        && a.names.every(name => /(?:^|_)COLOR(?:_0)?$/.test(name) ? samePaint(a.stream(name), b.stream(name)) : Bun.deepEquals(a.stream(name), b.stream(name)));
}

/** Whether two packed meshes are the same, apart from paint drift. */
export const samePacked = ({ colors, ...a }: PackedPart, { colors: kept, ...b }: PackedPart) =>
    Bun.deepEquals(a, b) && samePaint(colors, kept);
