/**
 * Quality tiers for the 3D view. A tier is data: each pass reads its own flag, so a device never
 * pays for a pass it cannot afford. Measure a tier on its own device before you change a value.
 */
type QualityTier = {
    readonly name: "phone" | "desktop";
    /** Fixed render pixel ratio; Shallot keeps it for the life of the app. */
    readonly pixelRatio: number;
    readonly shadows: boolean;
    readonly ambientOcclusion: boolean;
    /** Vertical field of view in degrees. A narrow lens flattens depth toward the diorama look. */
    readonly fov: number;
    /** Districts within this many tiles of the active one stay in the scene. */
    readonly districtReach: number;
    /** Initial scenery radius before zoom, high ground or a wide viewport exposes more of the valley. */
    readonly walkingReach: number;
    /** The miniature-lens blur and the soft glow, each a full-screen pass. */
    readonly lens: boolean;
    /** Shade fitted characters by their detail image, which draws faces. The rest mesh bakes the image into its vertex colors. */
    readonly avatarDetail: boolean;
    /** Load every villager's look ahead of need, so a district crossing never loads one. Each look stays in memory. */
    readonly warmVillagers: boolean;
    /** Darken the ground's vertex colors around houses and trunks when a district is meshed: a stand-in for ambient occlusion. */
    readonly groundShade: boolean;
    /** Draw a single canopy mesh in place of each district outside the scenery radius. */
    readonly farCanopy: boolean;
};

export const qualityTiers: Readonly<Record<QualityTier["name"], QualityTier>> = {
    phone: { name: "phone", pixelRatio: 1, shadows: true, ambientOcclusion: false, fov: 30, districtReach: 2, walkingReach: 2, lens: false, avatarDetail: false, warmVillagers: false, groundShade: true, farCanopy: true },
    desktop: { name: "desktop", pixelRatio: 1.5, shadows: true, ambientOcclusion: true, fov: 30, districtReach: 26, walkingReach: 18, lens: true, avatarDetail: true, warmVillagers: true, groundShade: false, farCanopy: false },
};

/**
 * Both tiers frame the player at the same fraction of the canvas height. The camera starts at `yaw`
 * around the player, southeast of it. `clear-view.ts` keeps that foreground open.
 */
export const playerOrbit = {
    yaw: Math.PI / 4, distance: 9, minDistance: 4, maxDistance: 60,
    pitch: 0.63, minPitch: 0.35, maxPitch: 1.35,
} as const;

/** `?quality=phone|desktop` overrides the guess; a coarse pointer guesses phone. */
export function qualityTier(search = globalThis.location?.search ?? "", coarse = globalThis.matchMedia?.("(pointer: coarse)").matches ?? false) {
    const requested = new URLSearchParams(search).get("quality");
    if (requested === "phone" || requested === "desktop") return qualityTiers[requested];
    return qualityTiers[coarse ? "phone" : "desktop"];
}
