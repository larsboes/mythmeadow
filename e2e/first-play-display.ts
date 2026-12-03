/**
 * The display that first-play timing runs on, in the benchmark and in CI. Device pixel ratio 2 matches
 * Retina Macs, and phones above 2 hit the same cap in `createFrameResolution`.
 */
export const firstPlayDisplay = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } as const;
