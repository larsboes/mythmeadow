/** Mirror of `castEnabled` in `src/client/render/avatar/avatar-cast.ts` for the Node test runner, which has no `import.meta.env`. */
export function castEnabled(character: string) {
    const flag = process.env.VITE_AVATAR_STUDY;
    return !flag || flag === "cast" || flag === character.toLowerCase();
}
