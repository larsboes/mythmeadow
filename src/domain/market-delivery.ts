import { Market } from "./valley-events";
import { nearMarket, type ValleyPosition } from "./valley-map";

/** Produce is one shared delivery, never a partial donation. */
export const deliveryCrops = 2;

export function needsDelivery(market: number) {
    return !(market & Market.Produce);
}

/** A volunteer promises their own trip, not exclusive rights to donate. Only they can withdraw it. */
export function deliveryVolunteer(market: number, current: number, player: ValleyPosition & { slot: number }, volunteer: boolean) {
    if (!needsDelivery(market)) return -1;
    if (!nearMarket(player)) return current;
    if (volunteer) return player.slot;
    return current === player.slot ? -1 : current;
}
