import { BREEDING_LEVEL, canBreedCreature, type EggProgress } from "../../domain/breeding";
import { ROSTER_CAP, type CreatureRoster } from "../../domain/creature-roster";
import { species } from "../../domain/species";
import { TICKS_PER_SECOND } from "../../domain/valley-events";
import { badge, btn, el, setSelectOptions, setText } from "../ui/dom";
import { companionLabel } from "./companion-label";

export type BreedingControls = {
    readonly nearby: boolean;
    readonly egg?: EggProgress;
    breed(first: number, second: number): void;
};

/** Keep the incubation clock independent of the roster and the parent pickers. */
export function mountBreeding() {
    const panel = el("section", { className: "breeding-panel" });
    panel.setAttribute("aria-label", "Breeding");
    const timer = el("p");
    let key = "";
    let breed: BreedingControls["breed"] | undefined;
    return {
        panel,
        update(roster: CreatureRoster, inBattle: boolean, controls?: BreedingControls) {
            breed = controls?.breed;
            const egg = controls?.egg;
            panel.hidden = !controls || (!roster.entries.length && !egg);
            if (panel.hidden) return;
            const full = roster.entries.length >= ROSTER_CAP;
            if (egg) {
                const eggKey = JSON.stringify(egg.parents);
                if (key !== eggKey) {
                    key = eggKey;
                    const parents = egg.parents.map((id) => species[id]!.name).join(" + ");
                    panel.replaceChildren(badge(`Egg · ${parents}`, "breeding-egg"), timer);
                }
                const seconds = Math.ceil(egg.ticksLeft / TICKS_PER_SECOND);
                setText(timer, seconds > 0 ? `Hatches in ${seconds}s${full ? " · Roster full" : ""}` :
                    full ? "Ready to hatch · Waiting for space in your roster." : "Hatching…");
                return;
            }
            const parents = roster.entries.flatMap((creature, slot) => canBreedCreature(creature) ?
                [{ label: companionLabel(creature, slot), value: String(slot) }] : []);
            const hint = inBattle ? "Finish practice before breeding." : !controls?.nearby ? "Breed on the cottage path at Home Farm." :
                parents.length < 2 ? `Train two companions to level ${BREEDING_LEVEL} to breed.` :
                    full ? "Your roster is full. The egg will wait for space." : "Eggs hatch automatically while you play.";
            const enabled = !inBattle && controls?.nearby && parents.length >= 2;
            const next = JSON.stringify([hint, enabled && parents]);
            if (key === next) return;
            key = next;
            panel.replaceChildren(el("strong", { text: "Farm breeding" }), el("p", { text: hint }));
            if (!enabled) return;
            const first = el("select"), second = el("select");
            for (const picker of [first, second]) setSelectOptions(picker, parents);
            second.selectedIndex = 1;
            const lay = btn("Breed", () => breed?.(Number(first.value), Number(second.value)));
            first.onchange = second.onchange = () => { lay.disabled = first.value === second.value; };
            panel.append(el("div", { className: "breeding-parents" },
                el("label", undefined, "First parent", first), el("label", undefined, "Second parent", second), lay));
        },
    };
}
