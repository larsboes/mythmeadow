import { shoeChoice, wardrobe, type Wardrobe } from "../../../domain/characters";

import { adjustment } from "../../../domain/tailoring";

/** The saved top owns each travel cut. */
export const travelLooks = [
    { key: "mira-creekside", label: "Creekside" },
    { key: "mira-ferry", label: "Ferry Day" },
    { key: "mira-wayfarer", label: "Wayfarer" },
] as const;

export const travelLook = (style: Wardrobe) => travelLooks.find(row => wardrobe.top[style.top] === row.label);

/** Personal fitted tops: their labels and whether the outfit wears sneakers. */
export const excursions = {
    "mei-gallery": { label: "Gallery Day", sneakers: false },
    "kit-harbour": { label: "Harbour Walk", sneakers: true },
    "rowan-ridge": { label: "North Ridge", sneakers: false },
    "jun-coast": { label: "Coastal Express", sneakers: true },
    "ren-sunday": { label: "Sunday Social", sneakers: true },
    "rowan-linen": { label: "Cider Terrace", sneakers: true },
    "linnea-breeze": { label: "Nordic Breeze", sneakers: true },
    "linnea-riviera": { label: "Riviera", sneakers: true },
    "linnea-rose": { label: "Rose Garden", sneakers: true },
    "linnea-islands": { label: "Archipelago", sneakers: true },
    "mei-tea": { label: "Afternoon Tea", sneakers: true },
    "mei-pearl": { label: "Pearl Cashmere", sneakers: false },
    "mei-camellia": { label: "Camellia Tweed", sneakers: false },
    "mei-terrace": { label: "Reading Terrace", sneakers: true },
    "kit-sound": { label: "Sound Crossing", sneakers: true },
    "kit-poppy": { label: "Poppy Picnic", sneakers: true },
    "mira-inlet": { label: "Inlet Morning", sneakers: true },
    "mira-cloud": { label: "Cloud Cashmere", sneakers: true },
    "mira-orchid": { label: "Orchid Tweed", sneakers: true },
} as const;

/** Signature and collection slots mean different things on different wearers.
 * Give their shared versions unambiguous tops without changing the original presets. */
export const borrowed = {
    "mira-study": { label: "Creek Guide", sneakers: false },
    "mira-promenade": { label: "Summer Promenade", sneakers: false },
    "mira-chic": { label: "Sand Coat", sneakers: false },
    "mira-festival": { label: "River Festival", sneakers: false },
    "kit-survey": { label: "Field Survey", sneakers: false },
    "mei-archivist": { label: "Seed Archivist", sneakers: false },
    "mei-chic": { label: "City Trench", sneakers: false },
    "mei-faire": { label: "Seed Faire", sneakers: false },
    "linnea-stockholm": { label: "Café Stockholm", sneakers: true },
    "linnea-midsummer": { label: "Midsummer", sneakers: true },
    "linnea-coastal": { label: "Coastal Morning", sneakers: true },
    "jun-scout": { label: "Trail Scout", sneakers: false },
    "ren-orchard": { label: "Orchard Chore", sneakers: false },
    "rowan-keeper": { label: "Orchard Keeper", sneakers: false },
    "jun-rambler": { label: "Ridge Runner", sneakers: false },
    "ren-promenade": { label: "Orchard Social", sneakers: true },
    "rowan-aviator": { label: "Cider Market", sneakers: false },
} as const;

const trips = { ...excursions, ...borrowed };

export const excursionLook = (style: Wardrobe) => Object.values(trips).find(row => wardrobe.top[style.top] === row.label);

/** An explicit pair overrides the sole of the outfit. */
export function wearsSneakers(style: Wardrobe, key?: string) {
    const pair = shoeChoice(style.footwear);
    return pair ? pair.key === "sneakers" : key === "ren-promenade" ||
        key === "linnea-coastal" || key === "linnea-stockholm" || key === "linnea-midsummer" ||
        !!(travelLook(style) || excursionLook(style)?.sneakers);
}

/** The top of the shaft and the trouser cuff move together. */
export const bootLift = (style: Wardrobe) => adjustment(style.bootHeight) * .085;

/** Low shoes have no shaft to extend, even when a saved boot adjustment is nonzero. */
export function hasBootShaft(style: Wardrobe, key?: string) {
    const pair = shoeChoice(style.footwear);
    if ((style.independentShoes || style.bottom) && style.footwear && !pair) {
        const name = wardrobe.footwear[style.footwear];
        return name === "Ankle boots" || name === "Thigh-high boots" || name === "Creek wellies";
    }
    return pair ? pair.key === "lace" : !wearsSneakers(style, key) &&
        !key?.endsWith("mei-gallery") && !key?.endsWith("kit-survey") && key !== "kit-evening";
}