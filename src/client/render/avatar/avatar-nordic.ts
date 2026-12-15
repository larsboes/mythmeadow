import { wardrobe, type Wardrobe } from "../../../domain/characters";

/** Old Kit wardrobes still resolve these slots. Only Linnea offers them as new choices. */
export const nordicLooks = [
    { key: "linnea-fjord", legacy: "kit-fjord", label: "Fjord Cashmere", top: wardrobe.top.indexOf("Fjord cashmere"), overlay: 7 },
    { key: "linnea-boulevard", legacy: "kit-boulevard", label: "Boulevard Coat", top: wardrobe.top.indexOf("Boulevard coat"), overlay: 1 },
    { key: "linnea-tweed", legacy: "kit-rose", label: "Rose Tweed", top: wardrobe.top.indexOf("Rose tweed"), overlay: 2 },
] as const;

export const blowout = wardrobe.hairStyle.indexOf("Long sleek");
export const nordicLook = (style: Wardrobe) => nordicLooks.find(row => row.top === style.top);
