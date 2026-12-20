import { dishCount, DISHES } from "./dishes";
import { type Tile, Zone } from "./map";
import { distance, IONA, Stage, type StoryState } from "./story";
import { addPacked } from "./valley-items";
import { nearMarket, valleyAccess, type ValleyPosition } from "./valley-map";
import { courtApproach, marketSquare } from "./willowbank";

export const SupperAction = { Wish: 1, Invite: 2, Bowl: 3 } as const;
export const SupperStep = { Wish: 1, Invited: 2, Bowl: 9 } as const;
export type SupperState = { supper: number; supperSpot: number };
type Progress = SupperState & { story: StoryState; market: number; ferry: number };
type Site = { zone: number; tile: Tile; approach?: Tile; name: string; board?: boolean };
type Offer = { id: number; label: string; site: Site; next: number; dish?: number };
type Lead = { text: string; offers: Offer[] };

const cottage = { zone: Zone.Farm, tile: IONA, approach: [IONA[0], IONA[1] + 1], name: "Iona" } as const;
const board = { zone: Zone.Willowbank, tile: marketSquare, approach: courtApproach, name: "the Delivery board", board: true };
const chowder = DISHES.findIndex(dish => dish.name === "Herb & Fish Chowder");

/** Only reachable progress belongs in a checkpoint. */
export function validSupper(state: Progress) {
    const { story, market, supper, supperSpot } = state;
    return !supperSpot && (!supper || story.stage === Stage.Complete && valleyAccess(story, market).ridge &&
        Object.values(SupperStep).some(step => step === supper));
}

/** Shared Quest and board offers. The room checks them again against the sender's position and bag. */
export function supperLead({ story, market, supper }: Progress): Lead | undefined {
    if (story.stage !== Stage.Complete) return;
    if (!valleyAccess(story, market).ridge) return { text: "Reopen Willowbank market, then visit Iona at home.", offers: [] };
    if (!supper) return {
        text: "Iona: “Save me a little space in the court next time you go.” Visit her by the cottage.",
        offers: [{ id: SupperAction.Wish, label: "Take Iona’s wish", site: cottage, next: SupperStep.Wish }],
    };
    if (supper === SupperStep.Wish) return {
        text: "Tell Ellis Vale at the Delivery board in Willowbank’s market court.",
        offers: [{ id: SupperAction.Invite, label: "Tell Ellis Vale", site: board, next: SupperStep.Invited }],
    };
    if (supper === SupperStep.Invited) return {
        text: "Ellis Vale invites you to supper. Cook Herb & Fish Chowder in Town & Bonds. Save a bowl at the Delivery board.",
        offers: [{ id: SupperAction.Bowl, label: "Save a bowl", site: board, next: SupperStep.Bowl, dish: chowder }],
    };
    return { text: "Ellis: “One bowl, one seat. I’ve tied Iona’s ribbon to the chair.”", offers: [] };
}

export function atSupperSite(pos: ValleyPosition, site: Site) {
    return site.board ? nearMarket(pos) : pos.zone === site.zone && distance(pos.x, pos.z, site.tile) <= 1;
}

/** Re-evaluate the open invitation before charging one dish. No serving rewards. */
export function takeSupperAction(state: Progress, pos: ValleyPosition, dishBag: number, id: number) {
    const offer = supperLead(state)?.offers.find(choice => choice.id === id);
    if (!offer || !atSupperSite(pos, offer.site)) return;
    if (offer.dish !== undefined) {
        if (!dishCount(dishBag, offer.dish)) return;
        dishBag = addPacked(dishBag, offer.dish, -1);
    }
    return { supper: offer.next, dishBag };
}
