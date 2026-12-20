import { dishCount, DISHES } from "./dishes";
import { ferryCrossings, ferrySites } from "./ferry-quest";
import { DECOR_ITEMS, decodeDecor, homeFarm, type Tile, Zone } from "./map";
import { distance, IONA, Stage, type StoryState } from "./story";
import { addPacked } from "./valley-items";
import { farmPropAt, nearMarket, valleyAccess, type ValleyPosition } from "./valley-map";
import { courtApproach, marketSquare } from "./willowbank";

export const SupperAction = { Wish: 1, Invite: 2, Bowl: 3, Check: 4, Ask: 5, Collect: 6, Read: 7, Propose: 8, Confirm: 9, Tart: 10 } as const;
export const SupperStep = {
    Wish: 1, Invited: 2, Harvested: 3, Checked: 4, CheckedWithCrop: 5, Guest: 6, Ready: 7, Bowl: 9, Collected: 10, Read: 11, Hosted: 12, Tart: 13,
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
export type SupperState = { supper: number; supperSpot: number; supperProposal: number };
type Progress = Omit<SupperState, "supperProposal"> & {
    story: StoryState; market: number; ferry: number; supperProposal?: number;
};
type Site = { zone: number; tile: Tile; approach?: Tile; name: string; board?: boolean };
type Offer = { id: number; label: string; site: Site; next: number; dish?: number; spot?: number };
type Lead = { text: string; offers: Offer[]; grow?: boolean };

/** A wild patch west of the cottage path. */
export const supperSeeds = [0, 6] as const;
const cottage = { zone: Zone.Farm, tile: IONA, approach: [IONA[0], IONA[1] + 1], name: "Iona" } as const;
const board = { zone: Zone.Willowbank, tile: marketSquare, approach: courtApproach, name: "the Delivery board", board: true };
const chowder = DISHES.findIndex(dish => dish.name === "Herb & Fish Chowder");
const tart = DISHES.findIndex(dish => dish.name === "Moonberry Tart");

// Two fixed bytes, independent of future district growth. Zero means no invitation.
export const supperWord = (x: number, z: number) => 1 + x * 256 + z;
export const supperTile = (word: number): Tile => [Math.floor((word - 1) / 256), (word - 1) % 256];

export function validSupperSpot(word: number) {
    if (!Number.isInteger(word) || word <= 0 || word > 65536) return false;
    const [x, z] = supperTile(word);
    return homeFarm.terrain.inside(x, z) && !farmPropAt(x, z) && homeFarm.isWalkable(x, z);
}

export function validSupperAction(id: number, args: readonly number[]) {
    if (id === SupperAction.Propose || id === SupperAction.Confirm) return args.length === 1 && validSupperSpot(args[0]!);
    return !args.length && Object.values(SupperAction).some(action => action === id);
}

/** Only reachable progress belongs in a checkpoint. */
export function validSupper(state: Progress) {
    const { story, market, supper, supperSpot } = state;
    if (!supper) return !supperSpot;
    if (story.stage !== Stage.Complete || !valleyAccess(story, market).ridge) return false;
    if (supper >= SupperStep.Checked && !litRoute(state)) return false;
    return Object.values(SupperStep).some(step => step === supper) &&
        (supper >= SupperStep.Hosted ? validSupperSpot(supperSpot) : !supperSpot);
}

function preparations(supper: number, route: ReturnType<typeof litRoute>): Lead {
    const grow = supperHarvest(supper) !== supper;
    const lines = ["Ellis Vale invites you to supper."];
    const offers: Offer[] = [];
    if (grow) lines.push("Gather wild seeds with Mosskip for extra stock. Use Tools to plant, water and harvest any crop at Home Farm.");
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

function spotSite(word: number) {
    return { zone: Zone.Farm, tile: supperTile(word), name: "the supper spot" };
}

function pickSpot(proposed: number, pos?: ValleyPosition, marked?: number): Lead {
    const offers: Offer[] = [];
    let text = "Choose a supper spot at Home Farm. You can also use Show off on a nearby Garden Bench in Tools.";
    if (proposed) {
        const site = spotSite(proposed);
        text = `Proposed: Home Farm ${site.tile.join(", ")}. Confirm here to keep the invitation on this tile for good.`;
        offers.push({ id: SupperAction.Confirm, label: "Confirm supper spot", site, spot: proposed, next: SupperStep.Hosted });
    }
    if (pos?.zone === Zone.Farm) {
        const item = marked && decodeDecor(marked);
        const decor = item && DECOR_ITEMS[item.kind];
        const bench = item && decor && "seat" in decor && distance(pos.x, pos.z, item.tile) <= 1 ? item.tile : undefined;
        const propose = (spot: number, label: string) => {
            if (spot !== proposed && validSupperSpot(spot)) {
                offers.push({ id: SupperAction.Propose, site: spotSite(spot), spot, next: SupperStep.Read, label });
            }
        };
        if (bench) propose(supperWord(...bench), "Propose the Garden Bench");
        if (!bench || distance(pos.x, pos.z, bench)) propose(supperWord(pos.x, pos.z), "Propose this tile");
    }
    return { text, offers };
}

function readTogether(route: typeof routes[number]) {
    return `${route.guest.name}: “${route.reply}” Iona: “Next time, could we eat a little closer to the farm?”`;
}

/** Shared Quest and board offers. The room checks them again against the sender's position and bag. */
export function supperLead(state: Progress, pos?: ValleyPosition, marked?: number): Lead | undefined {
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
    const route = litRoute(state);
    if (!route) return;
    const keeper = route.guest.name;
    if (supper === SupperStep.Bowl) return {
        text: `Ellis: “One bowl, one seat. I’ve tied Iona’s ribbon to the chair.” Collect ${keeper}’s reply at the Delivery board.`,
        offers: [{ id: SupperAction.Collect, label: `Collect ${keeper}’s reply`, site: board, next: SupperStep.Collected }],
    };
    if (supper === SupperStep.Collected) return {
        text: `${keeper}’s reply is folded into the invitation. Read it with Iona at Home Farm.`,
        offers: [{ id: SupperAction.Read, label: "Read the reply with Iona", site: cottage, next: SupperStep.Read }],
    };
    if (supper === SupperStep.Read) {
        const choice = pickSpot(state.supperProposal ?? 0, pos, marked);
        return { ...choice, text: `${readTogether(route)} ${choice.text}` };
    }
    const site = spotSite(state.supperSpot);
    const invitation = `Supper at Home Farm ${site.tile.join(", ")}.`;
    if (supper === SupperStep.Hosted) return {
        text: `${invitation} Cook a Moonberry Tart in Town & Bonds and add it to the invitation here.`,
        offers: [{ id: SupperAction.Tart, label: "Add a Moonberry Tart", site, dish: tart, next: SupperStep.Tart }],
    };
    return { text: `${invitation} Moonberry Tart for everyone. Iona: “This time, I’ll stay for a second slice.”`, offers: [] };
}

/** The journal records shared outcomes and the job still open, not the cook’s inventory. */
export function supperJournal(state: Progress) {
    const lead = supperLead({ ...state, supperProposal: 0 });
    if (!lead) return [];
    const { supper } = state;
    const notes = [supper ? "A place for Iona. She asked for a seat in Willowbank’s market court." : "A place for Iona."];
    const route = litRoute(state);
    if (supper >= SupperStep.Bowl) notes.push("Ellis invited us to supper. We harvested a crop at Home Farm.");
    if (route && supper >= SupperStep.Checked) notes.push(`We checked ${route.signal.name}.`);
    if (route && supper >= SupperStep.Guest) notes.push(`${route.guest.name} was still at work at ${route.where}.`);
    if (supper >= SupperStep.Bowl) notes.push("We saved a bowl of Herb & Fish Chowder. Ellis kept a seat for Iona.");
    if (route && supper >= SupperStep.Collected) notes.push(`We picked up ${route.guest.name}’s reply at the board.`);
    if (supper >= SupperStep.Read) notes.push("We read the reply with Iona at home.");
    if (route && supper >= SupperStep.Hosted) notes.push(readTogether(route));
    return [...notes, lead.text];
}

export function atSupperSite(pos: ValleyPosition, site: Site) {
    return site.board ? nearMarket(pos) : pos.zone === site.zone && distance(pos.x, pos.z, site.tile) <= 1;
}

/** Re-evaluate the open invitation before charging one dish. No serving rewards. */
export function takeSupperAction(state: Progress, pos: ValleyPosition, dishBag: number, id: number, spot = 0, marked?: number) {
    const offer = supperLead(state, pos, marked)?.offers.find(choice => choice.id === id && (choice.spot ?? 0) === spot);
    if (!offer || !atSupperSite(pos, offer.site)) return;
    if (offer.dish !== undefined) {
        if (!dishCount(dishBag, offer.dish)) return;
        dishBag = addPacked(dishBag, offer.dish, -1);
    }
    return { supper: offer.next, dishBag, supperProposal: id === SupperAction.Propose ? spot : 0,
        supperSpot: id === SupperAction.Confirm ? spot : state.supperSpot };
}
