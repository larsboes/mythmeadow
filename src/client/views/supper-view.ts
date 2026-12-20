import { dishCount, DISHES } from "../../domain/dishes";
import { Zone } from "../../domain/map";
import { gardenApproach } from "../../domain/valley-guidance";
import { Result } from "../../domain/progression";
import { atSupperSite, supperLead, supperSeeds } from "../../domain/supper";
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
        const lead = supperLead(snapshot);
        const busy = snapshot.training.result === Result.Active;
        const offers = lead && own && !busy ? lead.offers : [];
        const actions: ButtonItem[] = [];
        let text = lead?.text ?? "";
        let pending = false;
        if (walkTo && own && !busy && lead?.grow) {
            const farm = (x: number, z: number) => () => walkTo({ zone: Zone.Farm, x, z });
            actions.push({ key: "seeds", label: "Walk to wild seeds", onClick: farm(...supperSeeds) },
                { key: "garden", label: "Walk to the supper garden", onClick: farm(...gardenApproach) });
        }
        const review = (id?: number) => {
            confirming = id;
            update(snapshot, client, own);
        };
        for (const { id, label, site, dish } of offers) {
            if (!atSupperSite(own!, site)) {
                if (walkTo) {
                    const [x, z] = site.approach ?? site.tile;
                    actions.push({ key: site.name, label: `Walk to ${site.name}`, onClick: () => walkTo({ zone: site.zone, x, z }) });
                }
                continue;
            }
            if (Boolean(site.board) === Boolean(walkTo)) continue;
            const onClick = () => client.supperAction(id);
            if (dish === undefined) {
                actions.push({ key: id, label, onClick });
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
