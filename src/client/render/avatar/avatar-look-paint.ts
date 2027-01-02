/**
 * The paint of a look's own parts, `art/characters/parts/looks/<look>.paint` (#1).
 *
 * The shape of a head or a hairstyle is one file for every outfit, but the outfit casts its own shadows on it. So a look
 * stores the difference between its paint and the paint in the shape file, one byte per channel, modulo 256. The parts
 * follow each other in the order of the look's module. Most differences are zero, and gzip packs the file.
 */
type Painted = { base: Uint8Array; colors: Uint8Array };

/** The file's bytes before gzip. Used by scripts/avatar-parts/build-looks.ts. */
export function paintBytes(parts: readonly Painted[]): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(parts.reduce((sum, { base }) => sum + base.length, 0));
    let at = 0;
    for (const { base, colors } of parts) for (let i = 0; i < base.length; i++) out[at++] = colors[i]! - base[i]!;
    return out;
}

/** Undo {@link paintBytes}: the look's paint of each part, from the shape files' paint in the same order. */
export function readPaint(bytes: Uint8Array, bases: readonly Uint8Array[]): Uint8Array[] {
    let at = 0;
    const painted = bases.map(base => {
        const colors = new Uint8Array(base.length);
        for (let i = 0; i < base.length; i++) colors[i] = base[i]! + bytes[at++]!;
        return colors;
    });
    if (at !== bytes.length) throw new Error("The look's paint does not match its parts");
    return painted;
}
