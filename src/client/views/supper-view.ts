import { dishCount, DISHES } from "../../domain/dishes";
import { GARDEN_PLOTS, SPAWN_TILES, Zone } from "../../domain/map";
import { Result } from "../../domain/progression";
import { atSupperSite, supperLead, supperSeeds, SupperStep } from "../../domain/supper";
import type { ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot, PlayerPosition } from "../../game/schema";
import { buttonList, type ButtonItem } from "../ui/keyed-list";
import { statusText } from "../ui/status";

/** Quest offers walks to the court. Only the board can take a bowl. */
export function mountSupper(panel: HTMLDetailsElement, walkTo?: (target: ValleyPosition) => void) {
    const root = panel.querySelector<HTMLElement>(walkTo ? "#supper-quest" : "#supper-board")!;
    const announce = statusText(root.querySelector("p")!);
    const buttons = buttonList(root.querySelector(".actions")!, () => panel.querySelector("summary")!);
    let confirming: number | undefined;
    let reset: (() => void) | undefined;
    panel.addEventListener("toggle", () => { if (!panel.open) reset?.(); });

    return function update(snapshot: FarmSnapshot, client: FarmClient, own?: PlayerPosition) {
        const mark = snapshot.showcase;
        const lead = supperLead(snapshot, own, mark && snapshot.decor[mark.slot]);
        const busy = snapshot.training.result === Result.Active;
        const offers = lead && own && !busy ? lead.offers : [];
        const actions: ButtonItem[] = [];
        let text = lead?.text ?? "";
        let pending = false;
        if (walkTo && own && !busy && lead?.grow) {
            const farm = (x: number, z: number) => () => walkTo({ zone: Zone.Farm, x, z });
            actions.push({ key: "seeds", label: "Walk to wild seeds", onClick: farm(...supperSeeds) },
                { key: "garden", label: "Walk to the supper garden", onClick: farm(...GARDEN_PLOTS[0]!) });
        }
        if (walkTo && own && !busy && snapshot.supper === SupperStep.Read && !snapshot.supperProposal && own.zone !== Zone.Farm) {
            const [x, z] = SPAWN_TILES[0];
            actions.push({ key: "home", label: "Walk home for supper", onClick: () => walkTo({ zone: Zone.Farm, x, z }) });
        }
        const review = (id?: number) => {
            confirming = id;
            update(snapshot, client, own);
        };
        for (const { id, label, site, dish, spot } of offers) {
            if (!atSupperSite(own!, site)) {
                if (walkTo) {
                    const [x, z] = site.approach ?? site.tile;
                    actions.push({ key: site.name, label: `Walk to ${site.name}`, onClick: () => walkTo({ zone: site.zone, x, z }) });
                }
                continue;
            }
            if (site.board && walkTo) {
                text += " Open the Delivery board here.";
                continue;
            }
            if (!site.board && !walkTo) continue;
            const onClick = () => client.supperAction(id, spot);
            if (dish === undefined) {
                actions.push({ key: spot ? `${id}:${spot}` : id, label, onClick });
                continue;
            }
            const count = dishCount(snapshot.dishBag, dish);
            text += ` In your bag: ${count}.`;
            if (count && confirming === id) {
                pending = true;
                text += ` Give up one ${DISHES[dish]!.name} for supper? You won’t get a serving boost or crowns.`;
                // Keep the clicked control inside the disclosure as the click bubbles to the shell.
                actions.push({ key: id, label: "Keep it", onClick: () => review() },
                    { key: "confirm", label: `Confirm: ${label}`, onClick });
            } else {
                actions.push({ key: id, label, disabled: !count, onClick: () => review(id) });
            }
        }
        reset = pending ? () => review() : undefined;
        if (!pending) confirming = undefined;
        root.hidden = !lead || (!walkTo && !snapshot.supper);
        announce(text);
        buttons(actions);
    };
}
