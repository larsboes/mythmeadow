/** Linear RGBA, as Shallot materials and vertex colors take it. */
export type Rgba = readonly [number, number, number, number];

/** Convert one sRGB channel in 0–1 to linear light. */
export function srgbToLinear(value: number) {
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** Convert an sRGB hex color to linear RGBA. */
export function linearColor(hex: string): Rgba {
    const channel = (offset: number) => srgbToLinear(Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
    return [channel(1), channel(3), channel(5), 1];
}
