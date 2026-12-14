/** Zero keeps the authored fit, including for profiles saved before the studio. */
export const steps: readonly number[] = [0, 1, 2, 3, 4, -1, -2, -3, -4];
export const limit = Math.max(...steps);

export const dyes = [
    { name: "Original", color: "" }, { name: "Forest", color: "#4a654d" },
    { name: "River blue", color: "#477695" }, { name: "Mulberry", color: "#793f58" },
    { name: "Ochre", color: "#b38948" }, { name: "Cream", color: "#ddd0ac" },
    { name: "Charcoal", color: "#35323b" },
] as const;
const finishes = ["Original", "Washed linen", "Satin"] as const;

/** Append slots and options only. These are fittings, not items in the boutique. */
export const tailoring = {
    stature: steps, build: steps, shoulders: steps, waist: steps, hips: steps, legs: steps,
    hairLength: steps, volume: steps, highlights: steps,
    ornament: ["None", "Butterfly", "Wildflower", "Ribbon bow", "Jeweled pin"],
    ornamentSide: ["Left", "Right"], ornamentDye: dyes,
    ease: steps, sleeve: steps, blouseDye: dyes, topFinish: finishes,
    hem: steps, flare: steps, pleats: steps, skirtFinish: finishes,
    bootHeight: steps, bootFinish: ["Original", "Suede", "Polished leather"],
    trim: dyes, buttons: ["Original", "Brass", "Pearl", "Onyx"],
} as const;

export type FitField = keyof typeof tailoring;
export const fitFields = Object.keys(tailoring) as FitField[];

/** Convert a saved slider position to a fraction of its safe displacement. */
export function adjustment(index: number) {
    return steps[index]! / limit;
}
