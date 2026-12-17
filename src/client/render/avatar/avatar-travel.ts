import { shoeChoice, wardrobe, type Wardrobe } from "../../../domain/characters";

import { adjustment } from "../../../domain/tailoring";

/** The saved top owns each travel cut. Unsupported combinations use the nearest illustrated outfit. */
export const travelLooks = [
    { key: "mira-creekside", label: "Creekside", overlay: 7 },
    { key: "mira-ferry", label: "Ferry Day", overlay: 11 },
    { key: "mira-wayfarer", label: "Wayfarer", overlay: 6 },
] as const;

export const travelLook = (style: Wardrobe) => travelLooks.find(row => wardrobe.top[style.top] === row.label);

/** Personal fitted tops and their nearest illustrated underlayers. */
export const excursions = {
    "mei-gallery": { label: "Gallery Day", overlay: 6, sneakers: false },
    "kit-harbour": { label: "Harbour Walk", overlay: 7, sneakers: true },
    "rowan-ridge": { label: "North Ridge", overlay: 14, sneakers: false },
    "jun-coast": { label: "Coastal Express", overlay: 7, sneakers: true },
    "ren-sunday": { label: "Sunday Social", overlay: 9, sneakers: true },
    "rowan-linen": { label: "Cider Terrace", overlay: 15, sneakers: true },
    "linnea-breeze": { label: "Nordic Breeze", overlay: 6, sneakers: true },
    "linnea-riviera": { label: "Riviera", overlay: 6, sneakers: true },
    "linnea-rose": { label: "Rose Garden", overlay: 2, sneakers: true },
    "linnea-islands": { label: "Archipelago", overlay: 9, sneakers: true },
    "mei-tea": { label: "Afternoon Tea", overlay: 6, sneakers: true },
    "mei-pearl": { label: "Pearl Cashmere", overlay: 7, sneakers: false },
    "mei-camellia": { label: "Camellia Tweed", overlay: 2, sneakers: false },
    "mei-terrace": { label: "Reading Terrace", overlay: 9, sneakers: true },
    "kit-sound": { label: "Sound Crossing", overlay: 6, sneakers: true },
    "kit-poppy": { label: "Poppy Picnic", overlay: 11, sneakers: true },
    "mira-inlet": { label: "Inlet Morning", overlay: 6, sneakers: true },
    "mira-cloud": { label: "Cloud Cashmere", overlay: 7, sneakers: true },
    "mira-orchid": { label: "Orchid Tweed", overlay: 2, sneakers: true },
} as const;

/** Signature and collection slots mean different things on different wearers.
 * Give their shared versions unambiguous tops without changing the original presets. */
export const borrowed = {
    "mira-study": { label: "Creek Guide", overlay: 14, sneakers: false },
    "mira-promenade": { label: "Summer Promenade", overlay: 6, sneakers: false },
    "mira-chic": { label: "Sand Coat", overlay: 1, sneakers: false },
    "mira-festival": { label: "River Festival", overlay: 11, sneakers: false },
    "kit-survey": { label: "Field Survey", overlay: 8, sneakers: false },
    "mei-archivist": { label: "Seed Archivist", overlay: 8, sneakers: false },
    "mei-chic": { label: "City Trench", overlay: 1, sneakers: false },
    "mei-faire": { label: "Seed Faire", overlay: 6, sneakers: false },
    "linnea-stockholm": { label: "Café Stockholm", overlay: 1, sneakers: true },
    "linnea-midsummer": { label: "Midsummer", overlay: 6, sneakers: true },
    "linnea-coastal": { label: "Coastal Morning", overlay: 6, sneakers: true },
    "jun-scout": { label: "Trail Scout", overlay: 14, sneakers: false },
    "ren-orchard": { label: "Orchard Chore", overlay: 10, sneakers: false },
    "rowan-keeper": { label: "Orchard Keeper", overlay: 16, sneakers: false },
    "jun-rambler": { label: "Ridge Runner", overlay: 7, sneakers: false },
    "ren-promenade": { label: "Orchard Social", overlay: 14, sneakers: true },
    "rowan-aviator": { label: "Cider Market", overlay: 14, sneakers: false },
} as const;

const trips = { ...excursions, ...borrowed };
export const personalTops = [
    ...travelLooks, ...Object.entries(trips).map(([key, row]) => ({ key, ...row })),
];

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