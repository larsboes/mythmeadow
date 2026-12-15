import { activeCreature } from "../../domain/creature-roster";
import { SEEDS } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { species } from "../../domain/species";
import type { Training } from "../../domain/progression";
import { districts } from "../../domain/valley-map";
import {
    activePerk, CATCH_CHARMS, charmWoodCost, getPacked, POUCH_CAP, seedCount, type SeedBags,
} from "../../domain/valley-items";
import { playChime } from "../audio";
import { el, setText } from "../ui/dom";
import { rowList, type RowItem } from "../ui/list-row";
import { companionParts } from "./companion-label";

export type FieldGuideSnapshot = SeedBags & {
    wood: number;
    crops: number;
    charmBag: number;
    pickups: number;
    training: Training;
};

/** Mount the Catch Charm Workshop and Field Journal; keep their controls and entries in place. */
export function mountFieldGuide(
    elements: { workshop: HTMLElement; dex: HTMLElement },
    fallback: () => HTMLElement,
) {
    const workshopTitle = el("h3"), perkLine = el("p");
    elements.workshop.append(workshopTitle, perkLine);
    const updateWorkshop = rowList(elements.workshop, fallback);
    const journalTitle = el("h3"), clues = el("p"), seeds = el("p");
    elements.dex.append(journalTitle, clues, seeds);
    const updateDex = rowList(elements.dex);

    return (snapshot: FieldGuideSnapshot, craftCharm: (tier: number) => void) => {
        const { roster } = snapshot.training;
        const perk = activePerk(roster);
        const active = activeCreature(roster);
        const activeSpecies = active && species[active.species];
        const perkLabel = activeSpecies && perk
            ? `Active Field Perk: ${activeSpecies.name} (${perk.name}) — ${perk.note}`
            : activeSpecies ? `Active Field Perk: ${activeSpecies.name} has no gathering perk`
                : "Active Field Perk: Catch a companion to unlock passive gathering perks";

        setText(workshopTitle, `Charm Workshop · Wood: ${snapshot.wood} · Crops: ${snapshot.crops}`);
        setText(perkLine, perkLabel);
        updateWorkshop(CATCH_CHARMS.map((charm, tier) => {
            const stock = getPacked(snapshot.charmBag, tier);
            const woodCost = charmWoodCost(tier, perk);
            const cropCost = charm.cost.crops;
            const canCraft = snapshot.wood >= woodCost && snapshot.crops >= cropCost && stock < POUCH_CAP;
            const costText = cropCost > 0 ? `${woodCost} wood + ${cropCost} crop` : `${woodCost} wood`;
            return {
                key: tier, tone: "warm", label: `${charm.name} (×${stock})`, detail: charm.note,
                actions: [{ key: "craft", label: stock >= POUCH_CAP ? "Bag full" : `Craft (${costText})`, disabled: !canCraft,
                    onClick: () => { void playChime("fanfare"); craftCharm(tier); } }],
            };
        }));

        const orbTotal = PICKUPS.length;
        let orbCount = 0;
        const uncollected: string[] = [];
        PICKUPS.forEach((p, idx) => {
            if (snapshot.pickups & (1 << idx)) orbCount++;
            else if (uncollected.length < 3) {
                const districtName = districts[p.zone]?.name ?? "Valley";
                uncollected.push(`${p.name} (${districtName})`);
            }
        });
        const seedSummary = SEEDS.map((seed, idx) =>
            `${seed.name}: ${seedCount(snapshot, idx).toLocaleString()}`,
        ).join(" · ");

        setText(journalTitle, `Valley Field Journal · Dew Orbs ${orbCount}/${orbTotal}`);
        setText(clues, uncollected.length ? `Unopened clues: ${uncollected.join(" · ")}` : "Every Dew Orb in the valley has been opened!");
        setText(seeds, `Seed Pouch: ${seedSummary}`);
        updateDex(species.flatMap<RowItem>((entry, id) => {
            const perkNote = entry.perk ? `${entry.perk.name}: ${entry.perk.note}` : undefined;
            const owned = roster.entries.flatMap<RowItem>((creature, slot) => {
                if (creature.species !== id) return [];
                const { name, tags } = companionParts(creature, slot);
                return [{ key: `${id}:${slot}`, tone: "warm", label: name, detail: perkNote,
                    tags: [...tags, entry.affinity, ...slot === roster.activeSlot ? ["Active"] : []] }];
            });
            const source = entry.tile ? "Wild — not yet caught" : "Farm hybrid — not yet hatched";
            return owned.length ? owned : [{ key: String(id), tone: "muted", label: entry.name, tags: [entry.affinity, source], detail: perkNote }];
        }));
    };
}
