import { expect, test } from "bun:test";
import { emptyRoster } from "../../domain/creature-roster";
import { regionLandmarks, Zone } from "../../domain/map";
import { species, specimenCards } from "../../domain/progression";
import { speciesId } from "../fixtures/breeding";

function cardsFor(...keys: string[]) {
    const entries = keys.map((key, slot) => ({ species: speciesId(key), shiny: slot === 0, xp: 0 }));
    return specimenCards({ entries, activeSlot: entries.length - 1 });
}

test("only discovered species have cards, in roster order regardless of duplicates or active slot", () => {
    expect(specimenCards(emptyRoster)).toEqual([]);
    const cards = cardsFor("dewfin", "mosskip", "dewfin");
    expect(cards.map(({ name, district, place }) => [name, district, place])).toEqual([
        ["Dewfin", "Willowbank", "Ferry lookout"],
        ["Mosskip", "Willowbank", "The flood marker"],
    ]);
});

test("each wild card points to the closest landmark in the permanent spawn district", () => {
    for (const { key, zone, tile } of species) {
        if (!tile) continue;
        const card = cardsFor(key)[0]!;
        expect(card.zone).toBe(zone);
        const nearest = regionLandmarks[card.landmark!]!;
        expect(nearest).toMatchObject({ zone, name: card.place });
        const distance = ({ tile: [x, z] }: typeof nearest) => (tile[0] - x) ** 2 + (tile[1] - z) ** 2;
        for (const other of regionLandmarks) {
            if (other.zone === zone) expect(distance(nearest)).toBeLessThanOrEqual(distance(other));
        }
    }
});

test("species without wild spawns point to the breeding path or their own ring", () => {
    const [hybrid, legendary] = cardsFor("siltwhorl", "tidequorum");
    expect(hybrid).toMatchObject({ zone: Zone.Farm, district: "Home Farm", place: "Cottage path", landmark: undefined });
    expect(legendary).toMatchObject({ zone: Zone.Shellbank, district: "Shellbank", place: "Sounding Ring", landmark: undefined });
});
