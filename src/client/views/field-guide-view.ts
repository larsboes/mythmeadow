import { activeCreature } from "../../domain/creature-roster";
import { SEEDS } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { species } from "../../domain/species";
import type { Training } from "../../domain/progression";
import { districts } from "../../domain/valley-map";
import {
    activePerk, CATCH_CHARMS, charmWoodCost, getPacked, POUCH_CAP,
} from "../../domain/valley-items";
import { playChime } from "../audio";
import { btn, el } from "../ui/dom";
import { listRow } from "../ui/list-row";
import { companionLabel } from "./companion-label";

export type FieldGuideSnapshot = {
    wood: number;
    crops: number;
    seedBag: number;
    charmBag: number;
    pickups: number;
    training: Training;
};

/** Render the 3-tier Catch Charm Workshop and Valley Field Journal (Creature Dex, Dew Orbs, Seeds). */
export function renderFieldGuide(
    snapshot: FieldGuideSnapshot,
    elements: { workshop: HTMLElement; dex: HTMLElement },
    actions: { craftCharm: (tier: number) => void },
) {
    const { roster } = snapshot.training;
    const perk = activePerk(roster);
    const active = activeCreature(roster);
    const activeSpecies = active && species[active.species];
    const perkLabel = activeSpecies && perk
        ? `Active Field Perk: ${activeSpecies.name} (${perk.name}) — ${perk.note}`
        : activeSpecies ? `Active Field Perk: ${activeSpecies.name} has no gathering perk`
            : "Active Field Perk: Catch a companion to unlock passive gathering perks";

    const workshopRows = CATCH_CHARMS.map((charm, tier) => {
        const stock = getPacked(snapshot.charmBag, tier);
        const woodCost = charmWoodCost(tier, perk);
        const cropCost = charm.cost.crops;
        const canCraft = snapshot.wood >= woodCost && snapshot.crops >= cropCost && stock < POUCH_CAP;
        const costText = cropCost > 0 ? `${woodCost} wood + ${cropCost} crop` : `${woodCost} wood`;
        return listRow(
            `${charm.name} (×${stock}) — +${charm.bonus}% catch · ${charm.note}`,
            [btn(stock >= POUCH_CAP ? "Bag full" : `Craft (${costText})`, () => {
                void playChime("fanfare");
                actions.craftCharm(tier);
            }, { disabled: !canCraft })],
            "warm",
        );
    });
    elements.workshop.replaceChildren(
        el("h3", { text: `Charm Workshop · Wood: ${snapshot.wood} · Crops: ${snapshot.crops}` }),
        el("p", { text: perkLabel }),
        ...workshopRows,
    );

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
        idx === 0 ? `${seed.name}: ∞` : `${seed.name}: ${getPacked(snapshot.seedBag, idx)}`,
    ).join(" · ");

    const dexRows = species.flatMap((entry, id) => {
        const perkNote = entry.perk ? ` — ${entry.perk.name}: ${entry.perk.note}` : "";
        const owned = roster.entries.flatMap((creature, slot) =>
            creature.species === id ? [listRow(
                `${companionLabel(creature, slot)} · ${entry.affinity}${slot === roster.activeSlot ? " · Active" : ""}${perkNote}`,
                [], "warm",
            )] : []);
        const source = entry.tile ? "Wild — not yet caught" : "Farm hybrid — not yet hatched";
        return owned.length ? owned : [listRow(`${entry.name} (${entry.affinity}) · ${source}${perkNote}`, [], "muted")];
    });

    elements.dex.replaceChildren(
        el("h3", { text: `Valley Field Journal · Dew Orbs ${orbCount}/${orbTotal}` }),
        el("p", { text: uncollected.length ? `Unopened clues: ${uncollected.join(" · ")}` : "Every Dew Orb in the valley has been opened!" }),
        el("p", { text: `Seed Pouch: ${seedSummary}` }),
        ...dexRows,
    );
}
