/** A non-base64 prefix distinguishes bundled meshes from the original Blender and illustrated exports. */
export const deltaPrefix = "!";

// Two XYZ positions or triangles, three UV pairs, or four RGB triples. The same
// byte lanes line up across each stream, so repeated steps compress together.
const stride = 12;

/** Replace bytes in place, backwards so every subtraction reads the original byte. */
export function differenceMesh(bytes: Uint8Array) {
    for (let i = bytes.length - 1; i >= stride; i--) bytes[i] = bytes[i]! - bytes[i - stride]!;
}

/** Undo the differences before reading even the first mesh header. Uint8Array wraps modulo 256. */
export function restoreMesh(bytes: Uint8Array) {
    for (let i = stride; i < bytes.length; i++) bytes[i] = bytes[i]! + bytes[i - stride]!;
}
