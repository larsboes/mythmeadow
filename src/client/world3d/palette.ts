import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { groundPalette } from "../render/ground-palette";
import { linearColor, type Rgba } from "./color";
import { Surface } from "./terrain-mesh";

/** A material's base color and roughness. `flows` draws it with `FlowMaterial`, whose pale bands run downward. */
export type Look = { readonly color: Rgba; readonly roughness: number; readonly flows?: boolean };

/** The ground kind whose palette tone a surface uses, or its own color where no kind matches. */
const surfaceSource: Readonly<Record<Surface, { readonly kind?: GroundKind; readonly hex?: string; readonly roughness: number }>> = {
    [Surface.Grass]: { kind: Ground.Grass, roughness: 0.95 },
    [Surface.Path]: { kind: Ground.Path, roughness: 0.95 },
    // The water plane carries its depth color per vertex.
    [Surface.Water]: { hex: "#ffffff", roughness: 0.12 },
    [Surface.Sand]: { kind: Ground.Sand, roughness: 0.95 },
    [Surface.Rock]: { kind: Ground.Rock, roughness: 0.85 },
    // Cliffs and steps carry their strata and stone colors per vertex (`wall-mesh.ts`).
    [Surface.Cliff]: { hex: "#ffffff", roughness: 0.95 },
    [Surface.Deck]: { kind: Ground.Deck, roughness: 0.8 },
    [Surface.Thicket]: { kind: Ground.Thicket, roughness: 0.95 },
    [Surface.Frost]: { kind: Ground.Frost, roughness: 0.5 },
    [Surface.Mist]: { kind: Ground.Mist, roughness: 0.9 },
    [Surface.Ground]: { hex: "#ffffff", roughness: 0.95 },
};

/**
 * Linear base color and roughness per terrain surface. Colors come from the Storybook ground palette,
 * so the 3D view and the valley map agree. A new surface is one row in `surfaceSource`.
 */
export const surfaceLook = Object.fromEntries(Object.entries(surfaceSource).map(([surface, { kind, hex, roughness }]) =>
    [surface, { color: linearColor(kind === undefined ? hex! : groundPalette[kind][0]), roughness }],
)) as unknown as Readonly<Record<Surface, Look>>;

/** Shared prop colors. */
export const propLook = {
    trunk: { color: linearColor("#6b4a32"), roughness: 0.9 },
    crown: { color: linearColor("#4f7f3c"), roughness: 0.9 },
} as const satisfies Record<string, Look>;

/** Seat colors for stand-in avatars until the fitted meshes move into the scene (plan phase 3). */
