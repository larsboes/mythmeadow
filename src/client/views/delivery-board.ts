import { characters } from "../../domain/characters";
import { deliveryCrops, needsDelivery } from "../../domain/market-delivery";
import { Result } from "../../domain/progression";
import { nearMarket } from "../../domain/valley-map";
import { marketChecklist } from "../../domain/willowbank-guidance";
import type { FarmClient, FarmSnapshot, PlayerPosition } from "../../game/schema";
import { setDisclosureOpen } from "../ui/disclosure";
import { retainFocus } from "../ui/focus";
import { buttonList, checkList, syncButton } from "../ui/keyed-list";
import { mountSupper } from "./supper-view";
import { statusText } from "../ui/status";

/** Keep the court board and the travelling Quest notice on the same confirmed room state. */
export function mountDeliveryBoard(root: HTMLElement) {
    const board = root.querySelector<HTMLDetailsElement>("#delivery-board")!;
    const updateSupper = mountSupper(board);
    const summary = board.querySelector("summary")!;
    const quest = root.querySelector<HTMLElement>("#chapter > summary")!;
    const notice = root.querySelector<HTMLElement>("#quest-delivery")!;
    const donate = root.querySelector<HTMLButtonElement>("#donate-market")!;
    const announceQuest = statusText(notice);
    const announceBoard = statusText(board.querySelector<HTMLElement>(".quest-guide-text")!);
    const steps = checkList(board.querySelector("ul")!);
    const actions = buttonList(board.querySelector<HTMLElement>(".actions")!, () => summary);

    return (snapshot: FarmSnapshot, client: FarmClient, own?: PlayerPosition) => {
        const { market, cropVolunteer, ownSlot, players } = snapshot;
        const atCourt = !!own && nearMarket(own);
        const pending = needsDelivery(market);
        const volunteer = players.find(player => player.slot === cropVolunteer);
        const message = volunteer ? `${characters[volunteer.appearance]!.name} is bringing the crops.` : "";
        notice.hidden = !message;
        announceQuest(message);
        const busy = snapshot.training.result === Result.Active;
        const donation = { disabled: busy || snapshot.crops < deliveryCrops, onClick: () => client.donate() };
        retainFocus(donate, () => syncButton(donate, { ...donation, hidden: !atCourt || !pending }), () => quest);
        if (!atCourt) {
            if (!board.hidden) retainFocus(board, () => {
                setDisclosureOpen(board, false, { focusSummary: false });
                board.hidden = true;
            }, () => quest);
            return;
        }
        board.hidden = false;
        updateSupper(snapshot, client, own);
        announceBoard(message || (pending ? "Who can bring two crops?" : "The crops are here."));
        steps(marketChecklist(market));
        const mine = cropVolunteer === ownSlot;
        actions(pending ? [
            { key: "volunteer", label: mine ? "Withdraw" : volunteer ? "Take over delivery" : "Volunteer",
                disabled: busy, onClick: () => client.volunteerCrops(!mine) },
            { key: "donate", label: donate.textContent!, ...donation },
        ] : []);
    };
}
