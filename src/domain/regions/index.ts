import type { Region } from "../terrain/region";
import { Zone } from "../zone";
import { briarwoodVale } from "./briarwood-vale";
import { cloverHollow } from "./clover-hollow";
import { coast } from "./coast";
import { frostpeakPass } from "./frostpeak-pass";
import { highlandPines } from "./highland-pines";
import { homeFarm } from "./home-farm";
import { lanternReach } from "./lantern-reach";
import { mistwood } from "./mistwood";
import { orchardUplands } from "./orchard-uplands";
import { shellbank } from "./shellbank";
import { suncrestRidge } from "./suncrest-ridge";
import { whisperingFen } from "./whispering-fen";
import { willowbank } from "./willowbank";

const byZone: Record<(typeof Zone)[keyof typeof Zone], Region> = {
    [Zone.Farm]: homeFarm,
    [Zone.Willowbank]: willowbank,
    [Zone.LanternReach]: lanternReach,
    [Zone.Mistwood]: mistwood,
    [Zone.OrchardUplands]: orchardUplands,
    [Zone.CloverHollow]: cloverHollow,
    [Zone.HighlandPines]: highlandPines,
    [Zone.SuncrestRidge]: suncrestRidge,
    [Zone.WhisperingFen]: whisperingFen,
    [Zone.BriarwoodVale]: briarwoodVale,
    [Zone.FrostpeakPass]: frostpeakPass,
    [Zone.Coast]: coast,
    [Zone.Shellbank]: shellbank,
};

/** Every district, indexed by its zone id. The single source for terrain, origin, and scenery. */
export const regions: readonly Region[] = Object.values(Zone).map((zone) => byZone[zone]);

// Grow scenery now that every district is defined, so border gaps see both sides and no import
// order can change where a tree stands.
// oxlint-disable-next-line typescript/no-meaningless-void-operator -- reading the lazy getter grows the scenery
for (const region of regions) void region.trees;

export {
    briarwoodVale, cloverHollow, coast, frostpeakPass, highlandPines, homeFarm, lanternReach, mistwood,
    orchardUplands, suncrestRidge, whisperingFen, willowbank,
};
