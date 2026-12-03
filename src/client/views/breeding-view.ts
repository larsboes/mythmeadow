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
    const heading = el("strong", { text: "Farm breeding" });
    const hint = el("p");
    const eggLabel = badge("", "breeding-egg");
    const timer = el("p");
    const first = el("select"), second = el("select");
    let breed: BreedingControls["breed"] | undefined;
    const lay = btn("Breed", () => breed?.(Number(first.value), Number(second.value)));
    const pickers = el("div", { className: "breeding-parents" },
        el("label", undefined, "First parent", first), el("label", undefined, "Second parent", second), lay);
    const panel = el("section", { className: "breeding-panel" }, eggLabel, timer, heading, hint, pickers);
    panel.setAttribute("aria-label", "Breeding");
    function updateLay() { lay.disabled = first.value === second.value; }
    first.onchange = second.onchange = updateLay;

    return {
        panel,
        update(roster: CreatureRoster, controls?: BreedingControls) {
            breed = controls?.breed;
            const egg = controls?.egg;
            panel.hidden = !controls || (!roster.entries.length && !egg);
            if (panel.hidden) return;
            const full = roster.entries.length >= ROSTER_CAP;
            heading.hidden = hint.hidden = Boolean(egg);
            eggLabel.hidden = timer.hidden = !egg;
            const parents = egg ? [] : roster.entries.flatMap((creature, slot) => canBreedCreature(creature) ?
                [{ label: companionLabel(creature, slot), value: String(slot) }] : []);
            pickers.hidden = !controls?.nearby || parents.length < 2;
            const options = pickers.hidden ? [] : parents;
            setSelectOptions(first, options);
            setSelectOptions(second, options, 1);
            updateLay();
            setText(eggLabel, egg ? `Egg · ${egg.parents.map((id) => species[id]!.name).join(" + ")}` : "");
            if (egg) {
                const seconds = Math.ceil(egg.ticksLeft / TICKS_PER_SECOND);
                setText(timer, seconds > 0 ? `Hatches in ${seconds}s${full ? " · Roster full" : ""}` :
                    full ? "Ready to hatch · Waiting for space in your roster." : "Hatching…");
                return;
            }
            setText(timer, "");
            setText(hint, !controls?.nearby ? "Breed on the cottage path at Home Farm." :
                parents.length < 2 ? `Train two companions to level ${BREEDING_LEVEL} to breed.` :
                    full ? "Your roster is full. The egg will wait for space." : "Eggs hatch automatically while you play.");
        },
    };
}
