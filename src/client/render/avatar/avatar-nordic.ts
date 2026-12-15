import { wardrobe, type Wardrobe } from "../../../domain/characters";

/** The saved top selects the collection. Signature curls and Long sleek share all three fits. */
export const nordicLooks = [
    { key: "kit-fjord", label: "Fjord Cashmere", top: wardrobe.top.indexOf("Fjord cashmere"), overlay: 7 },
    { key: "kit-boulevard", label: "Boulevard Coat", top: wardrobe.top.indexOf("Boulevard coat"), overlay: 1 },
    { key: "kit-rose", label: "Rose Tweed", top: wardrobe.top.indexOf("Rose tweed"), overlay: 2 },
] as const;

export const blowout = wardrobe.hairStyle.indexOf("Long sleek");
export const nordicLook = (style: Wardrobe) => nordicLooks.find(row => row.top === style.top);
