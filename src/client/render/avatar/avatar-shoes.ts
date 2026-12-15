import type { StudyName } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";
import { decodeMesh } from "./avatar-mesh-codec";
import type { shoeChoices } from "../../../domain/characters";

type Library = typeof import("../../../../art/characters/meshes/mira-shoes").default;
type Piece = keyof Library;
type Pair = typeof shoeChoices[number]["key"];
const decoded = new Map<Piece, FittedMesh>();
let library: Library | undefined;

/** Load once with fitted Mira. Decode only the pieces the player actually selects. */
export async function loadMiraShoes() {
    library ??= (await import("../../../../art/characters/meshes/mira-shoes")).default;
}

function piece(name: Piece, binding: "boot" | "leg"): FittedMesh {
    const cached = decoded.get(name);
    if (cached) return cached;
    if (!library) throw new Error("Load Mira’s shoe kit before selecting a pair.");
    const mesh = { ...decodeMesh(library[name]), binding };
    decoded.set(name, mesh);
    return mesh;
}

// Taller presets end inside the original shaft. Bridge missing cuffs or replace a shadowed calf.
const cuffs: Partial<Record<StudyName, readonly Piece[]>> = {
    "mira-study": ["twill", "ankle"],
    "mira-festival": ["calves"],
    "mira-promenade": ["ribbing"],
};
const insteps: Partial<Record<StudyName, Piece>> = { "mira-promenade": "sock", "mira-chic": "hose" };

/** Exposed skin and hosiery keep their own dye masks and follow the leg joint. */
export function fitMiraShoes(key: StudyName, kit: FittedMesh[], pair: Pair): FittedMesh[] {
    const extras = cuffs[key] ?? [];
    const parts = kit.filter(part => part.binding !== "boot" && !(part.binding === "leg" && extras.includes("calves")));
    parts.push(piece(pair, "boot"));
    for (const cuff of extras) parts.push(piece(cuff, "leg"));
    if (pair === "pumps") parts.push(piece(insteps[key] ?? "foot", "leg"));
    return parts;
}
