import { dishCount, DISHES } from "../../domain/dishes";
import { bondOptions, eventsFor, willowbankGreeting, willowVisits, type VisitFacts } from "../../domain/willowbank-visits";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { playChime } from "../audio";
import { setText } from "../ui/dom";
import { buttonList } from "../ui/keyed-list";
import { mountDialog } from "../ui/modal";
import { statusText } from "../ui/status";

/** The next snapshot, not the click, awards a memory or confirms that a dish was shared. */
export function mountBondVisit(root: HTMLElement) {
    const open = root.querySelector<HTMLButtonElement>("#talk-villager")!;
    const dialog = root.querySelector<HTMLDialogElement>("#bond-visit")!;
    const title = root.querySelector<HTMLElement>("#bond-visit-title")!;
    const line = root.querySelector<HTMLElement>("#bond-visit-line")!;
    const hint = root.querySelector<HTMLElement>("#bond-visit-hint")!;
    const closeButton = root.querySelector<HTMLButtonElement>("#close-bond-visit")!;
    const announce = statusText(root.querySelector<HTMLElement>("#bond-visit-outcome")!);
    const updateActions = buttonList(root.querySelector<HTMLElement>("#bond-visit-actions")!, () => closeButton);
    let latest: { snapshot: FarmSnapshot; near: number; client: FarmClient } | undefined;
    let visiting = -1;
    let pending: number | undefined;
    let confirmed: number | undefined;
    const modal = mountDialog(dialog, {
        closeButton,
        onClose: () => { visiting = -1; pending = confirmed = undefined; },
    });

    function render() {
        const resident = willowVisits[visiting];
        if (!resident || !latest) return;
        const { snapshot, near } = latest;
        const { atmosphere: { phase }, dishBag, market, story, town, bonds } = snapshot;
        const facts: VisitFacts = { phase, dishBag, market, bonds };
        if (pending !== undefined && (bonds.notes & (1 << pending))) {
            confirmed = pending;
            pending = undefined;
            void playChime("soft");
        }
        const memory = eventsFor(visiting).find(({ id }) => id === confirmed);
        setText(title, resident.name);
        setText(line, memory?.line ?? willowbankGreeting(visiting, { ...facts, town, form: story.form }));
        const visitingHere = near === visiting;
        const available = visitingHere ? bondOptions(visiting, facts) : [];
        const guidance = !visitingHere ? "Meet by their shop or stall to continue."
            : !(bonds.notes & (1 << resident.dusk.id)) && !available.some(({ id }) => id === resident.dusk.id)
                ? "Come back after dusk once the market has reopened and you're Confidants."
                : !(bonds.notes & (1 << resident.night.id)) && !available.some(({ id }) => id === resident.night.id)
                    ? bonds.partner === resident.npc + 1 && bonds[resident.bond] >= 90
                        ? "Come back when the stars are out."
                        : "Meet under the stars after choosing them as your Partner and reaching 90 bond."
                    : "";
        const { dish, id } = resident.favorite;
        const food = visitingHere && !dishCount(dishBag, dish) && !(bonds.notes & (1 << id))
            ? `You can cook ${DISHES[dish]!.name} to share in Town & Bonds.` : "";
        setText(hint, [guidance, food].filter(Boolean).join(" "));
        announce(memory && "title" in memory ? `Keepsake: ${memory.title} · In Town & Bonds` : memory ? "Favorite discovered · In Town & Bonds" : "");
        updateActions(available.map(({ id, label }) => ({
            key: id, label, onClick: () => {
                pending = id;
                latest?.client.bondMoment(id);
            },
        })));
    }

    open.onclick = () => {
        const near = latest?.near;
        if (near === undefined || !willowVisits[near]) return;
        modal.open(open, () => {
            visiting = near;
            pending = confirmed = undefined;
            render();
        });
    };

    return {
        isOpen: modal.isOpen,
        update(snapshot: FarmSnapshot, client: FarmClient, near: number) {
            latest = { snapshot, client, near };
            const resident = willowVisits[near];
            open.hidden = !resident;
            if (resident) setText(open, `Talk to ${resident.name.split(" ")[0]}`);
            if (modal.isOpen()) render();
        },
    };
}
