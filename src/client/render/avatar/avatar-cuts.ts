import { characters, wardrobe } from "../../../domain/characters";

// The item number owns the purchase. Each wearer gets a cut, not another saved slot.
const women = new Set<string>(characters.filter(row => row.group === "Female").map(row => row.name));
const cuts = [
    { name: "Outfit hair", shape: "outfit", illustration: 0 },
    { name: "Curtain bangs & waves", shape: "curtain", illustration: 1 },
    { name: "Bouncy waves", shape: "waves", illustration: 2 },
    { name: "Shoulder-length bob", shape: "lob", illustration: 1 },
    { name: "Side-swept waves", shape: "sweep", illustration: 1 },
    { name: "High ponytail", shape: "pony", illustration: 5 },
    { name: "Low ponytail", shape: "low", illustration: 5 },
    { name: "Long sleek", shape: "straight", illustration: 7 },
    { name: "Long half-up ribbon", shape: "ribbon", illustration: 8 },
    { name: "Long ringlets", shape: "curls", illustration: 2 },
    { name: "Braided bun", shape: "braided", illustration: 10 },
    { name: "High bun", shape: "bun", illustration: 10 },
    { name: "Twin braids", shape: "twins", illustration: 12 },
    { name: "Half-up twist", shape: "twist", illustration: 8 },
] as const;

export type SalonShape = typeof cuts[number]["shape"];

/** Share the silhouette between the salon, its previews and the illustrated fallback. */
export function longCut(character: string, index: number) {
    return women.has(character) ? cuts[index] : undefined;
}

/** Card and shop labels follow the wearer, not the last person to try on a cut. */
export function haircutName(appearance: number, index: number) {
    return longCut(characters[appearance]!.name, index)?.name ?? wardrobe.hairStyle[index]!;
}
