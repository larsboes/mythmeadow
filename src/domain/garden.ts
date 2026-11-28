/** The persisted plot word is zero for empty, or (seed + 1) * 10 + growth. */
export const gardenValue = (seed: number, growth: number) => (seed + 1) * 10 + growth;

/** Watering takes a planted seed to its ripe stage. */
export const GardenStage = { Planted: 1, Ripe: 3 } as const;

/** Read the growth stage of a persisted plot. */
export const gardenGrowth = (plot: number) => plot % 10;

/** Decode the stored seed index; an empty plot has no seed (-1). */
export const gardenSeed = (plot: number) => Math.floor(plot / 10) - 1;
