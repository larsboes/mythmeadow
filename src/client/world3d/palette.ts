import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { groundPalette } from "../render/ground-palette";
import { Surface } from "./terrain-mesh";

type Rgba = readonly [number, number, number, number];
export type Look = { readonly color: Rgba; readonly roughness: number };

/** Convert an sRGB hex color to the linear RGBA that Shallot materials take. */
export function linearColor(hex: string): Rgba {
    const channel = (offset: number) => {
        const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return [channel(1), channel(3), channel(5), 1];
}

/** The ground kind whose palette tone a surface uses, or its own color where no kind matches. */
const surfaceSource: Readonly<Record<Surface, { readonly kind?: GroundKind; readonly hex?: string; readonly roughness: number }>> = {
    [Surface.Grass]: { kind: Ground.Grass, roughness: 0.95 },
    [Surface.Path]: { kind: Ground.Path, roughness: 0.95 },
    [Surface.Water]: { kind: Ground.Water, roughness: 0.15 },
    [Surface.Sand]: { kind: Ground.Sand, roughness: 0.95 },
    [Surface.Rock]: { kind: Ground.Rock, roughness: 0.85 },
    [Surface.Cliff]: { hex: "#8a7358", roughness: 0.9 },
    [Surface.Deck]: { kind: Ground.Deck, roughness: 0.8 },
    [Surface.Thicket]: { kind: Ground.Thicket, roughness: 0.95 },
    [Surface.Frost]: { kind: Ground.Frost, roughness: 0.5 },
    [Surface.Mist]: { kind: Ground.Mist, roughness: 0.9 },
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
export const seatColors: readonly Rgba[] = ["#d9574a", "#4a7fd9", "#e6bf4a", "#8d5ac0"].map(linearColor);
