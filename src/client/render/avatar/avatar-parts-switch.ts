/**
 * Dev-only switch for the modular character prototype (#32): `?parts=1` on `bun run dev` assembles a
 * look from its skinned part files in `avatar-review/parts/<look>/`, which scripts/export-avatar-parts.ts
 * writes, and poses it by skinning. A production build folds this to false and drops the loader.
 */
export const partsSwitch = !!import.meta.env.DEV &&
    new URLSearchParams(globalThis.location?.search).get("parts") === "1";
