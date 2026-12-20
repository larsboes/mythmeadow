import { dishCount, DISHES } from "./dishes";
import { ferryCrossings, ferrySites } from "./ferry-quest";
import { type Tile, Zone } from "./map";
import { distance, IONA, Stage, type StoryState } from "./story";
import { addPacked } from "./valley-items";
import { nearMarket, valleyAccess, type ValleyPosition } from "./valley-map";
import { courtApproach, marketSquare } from "./willowbank";

export const SupperAction = { Wish: 1, Invite: 2, Bowl: 3, Check: 4, Ask: 5, Collect: 6, Read: 7 } as const;
export const SupperStep = {
    Wish: 1, Invited: 2, Harvested: 3, Checked: 4, CheckedWithCrop: 5, Guest: 6, Ready: 7, Bowl: 9, Collected: 10, Read: 11,
} as const;

// A grower and a scout can finish in either order. The harvest itself stays in the grower’s bag.
const prep = [
    { waiting: SupperStep.Invited, grown: SupperStep.Harvested },
    { waiting: SupperStep.Checked, grown: SupperStep.CheckedWithCrop },
    { waiting: SupperStep.Guest, grown: SupperStep.Ready },
] as const;

export function supperHarvest(supper: number) {
    return prep.find(step => step.waiting === supper)?.grown ?? supper;
}

const routes = [
    { gate: "ferryCreek", signal: { zone: Zone.LanternReach, tile: ferryCrossings.creek.from, name: "the creek light" },
        guest: ferrySites.nessa, where: "the Lantern Reach landing", line: "I’ll tie up the last boat. Don’t wait for me to eat.",
        reply: "The last boat’s in. Tell Iona I saw her ribbon from the river." },
    { gate: "ferryRidge", signal: { zone: Zone.Willowbank, tile: ferryCrossings.ridge.from, name: "the ridge light" },
        guest: ferrySites.alder, where: "the Mistwood ridge", line: "One more cart on the bend. I’ll stay till it’s down.",
        reply: "The carts are home. I could smell that chowder halfway up the ridge." },
] as const;

function litRoute({ story, market, ferry }: Progress) {
    const access = valleyAccess(story, market, ferry);
    return routes.find(route => access[route.gate]);
}
export type SupperState = { supper: number; supperSpot: number };
type Progress = SupperState & { story: StoryState; market: number; ferry: number };
type Site = { zone: number; tile: Tile; approach?: Tile; name: string; board?: boolean };
type Offer = { id: number; label: string; site: Site; next: number; dish?: number };
type Lead = { text: string; offers: Offer[]; grow?: boolean };

/** A wild patch west of the cottage path, within reach of the garden. */
export const supperSeeds = [0, 6] as const;
const cottage = { zone: Zone.Farm, tile: IONA, approach: [IONA[0], IONA[1] + 1], name: "Iona" } as const;
const board = { zone: Zone.Willowbank, tile: marketSquare, approach: courtApproach, name: "the Delivery board", board: true };
const chowder = DISHES.findIndex(dish => dish.name === "Herb & Fish Chowder");

/** Only reachable progress belongs in a checkpoint. */
export function validSupper(state: Progress) {
    const { story, market, supper, supperSpot } = state;
    return !supperSpot && (!supper || story.stage === Stage.Complete && valleyAccess(story, market).ridge &&
        Object.values(SupperStep).some(step => step === supper) && (supper < SupperStep.Checked || !!litRoute(state)));
}

function preparations(supper: number, route: ReturnType<typeof litRoute>): Lead {
    const grow = supperHarvest(supper) !== supper;
    const lines = ["Ellis Vale invites you to supper."];
    const offers: Offer[] = [];
    if (grow) lines.push("Mosskip finds extra seeds in wild plants. Use Tools to plant, water and harvest any crop at Home Farm.");
    else lines.push("The grower brought in a crop.");
    if (!route) lines.push("Finish The Ferry Light first to see which way is safe.");
    else if (supper < SupperStep.Checked) {
        lines.push(`Check ${route.signal.name} on the lit route.`);
        offers.push({ id: SupperAction.Check, label: "Check the light", site: route.signal,
            next: grow ? SupperStep.Checked : SupperStep.CheckedWithCrop });
    } else if (supper < SupperStep.Guest) {
        lines.push(`A lantern still burns at ${route.where}. Ask ${route.guest.name} who’s still at work.`);
        offers.push({ id: SupperAction.Ask, label: `Ask ${route.guest.name} about supper`, site: route.guest,
            next: grow ? SupperStep.Guest : SupperStep.Ready });
    } else {
        lines.push(`${route.guest.name}: “${route.line}”`);
        if (!grow) {
            lines.push("Cook Herb & Fish Chowder in Town & Bonds. Save a bowl at the Delivery board.");
            offers.push({ id: SupperAction.Bowl, label: "Save a bowl", site: board, next: SupperStep.Bowl, dish: chowder });
        }
    }
    return { text: lines.join(" "), offers, grow };
}

/** Shared Quest and board offers. The room checks them again against the sender's position and bag. */
export function supperLead(state: Progress): Lead | undefined {
    const { story, market, supper } = state;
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
    if (supper < SupperStep.Bowl) return preparations(supper, litRoute(state));
    const route = litRoute(state)!;
    const keeper = route.guest.name;
    if (supper === SupperStep.Bowl) return {
        text: `Ellis: “One bowl, one seat. I’ve tied Iona’s ribbon to the chair.” Collect ${keeper}’s reply at the Delivery board.`,
        offers: [{ id: SupperAction.Collect, label: `Collect ${keeper}’s reply`, site: board, next: SupperStep.Collected }],
    };
    if (supper === SupperStep.Collected) return {
        text: `${keeper}’s reply is folded into the invitation. Read it with Iona at Home Farm.`,
        offers: [{ id: SupperAction.Read, label: "Read the reply with Iona", site: cottage, next: SupperStep.Read }],
    };
    return { text: `${keeper}: “${route.reply}” Iona: “Next time, could we eat a little closer to the farm?”`, offers: [] };
}

/** The journal records shared outcomes and the job still open, not the cook’s inventory. */
export function supperJournal(state: Progress) {
    const lead = supperLead(state);
    if (!lead) return [];
    const { supper } = state;
    const notes = ["A place for Iona. Iona would like a seat at Willowbank’s market court."];
    if (supper >= SupperStep.Wish) notes.push("We took Iona’s wish from the cottage.");
    if (supper >= SupperStep.Bowl) {
        const route = litRoute(state)!;
        notes.push(`We harvested a crop and checked ${route.signal.name}. ${route.guest.name} was still at work.`,
            "We saved a bowl of Herb & Fish Chowder. Ellis kept a seat for Iona.");
    }
    if (supper >= SupperStep.Read) notes.push("We read the reply with Iona at home.");
    return [...notes, lead.text];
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
