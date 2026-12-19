import { characters, wardrobe } from "../../../domain/characters";

// The item number owns the purchase. Each wearer gets a cut, not another saved slot.
const women = new Set<string>(characters.filter(row => row.group === "Female").map(row => row.name));
const cuts = [
    { name: "Outfit hair", shape: "outfit" },
    { name: "Curtain bangs & waves", shape: "curtain" },
    { name: "Bouncy waves", shape: "waves" },
    { name: "Shoulder-length bob", shape: "lob" },
    { name: "Side-swept waves", shape: "sweep" },
    { name: "High ponytail", shape: "pony" },
    { name: "Low ponytail", shape: "low" },
    { name: "Long sleek", shape: "straight" },
    { name: "Long half-up ribbon", shape: "ribbon" },
    { name: "Long ringlets", shape: "curls" },
    { name: "Braided bun", shape: "braided" },
    { name: "High bun", shape: "bun" },
    { name: "Twin braids", shape: "twins" },
    { name: "Half-up twist", shape: "twist" },
] as const;

export type SalonShape = typeof cuts[number]["shape"];

/** Share the silhouette between the salon and its previews. */
export function longCut(character: string, index: number) {
    return women.has(character) ? cuts[index] : undefined;
}

/** Card and shop labels follow the wearer, not the last person to try on a cut. */
export function haircutName(appearance: number, index: number) {
    return longCut(characters[appearance]!.name, index)?.name ?? wardrobe.hairStyle[index]!;
}
