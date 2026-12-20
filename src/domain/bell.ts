import { FARM_GATE, regionLandmarks, Zone, type Tile } from "./map";
import { species } from "./species";
import { Channel, distance, DRY_BED, FARM_CHANNEL, Form, REED_BANK, Stage, type StoryState } from "./story";
import type { ValleyPosition } from "./valley-map";

export const Clue = { Knock: 1, Stone: 2, Bird: 4, Traced: 8, Map: 16, Reply: 32, Answered: 64 } as const;
export const BellAction = { Follow: 1, Listen: 2, Watch: 3, Trace: 4, Read: 5, Long: 6, Quick: 7,
    Beds: 8, Gate: 9, HangBeds: 10, HangGate: 11, Call: 12, Answer: 13,
} as const;
export type BellState = {
    bellClues: number;
    bellSite: number;
    callPending: number;
    /** Slot plus one of the player handing off this turn. Never saved. */
    bellSender: number;
    missedReply: number;
    bellProposal: number;
};

type Site = { zone: number; tile: Tile; name: string };
type Option = { id: number; label: string; site?: Site; next: Partial<BellState> };
type Lead = { text: string; options: Option[] };

const bellstilt = species.find(({ key }) => key === "bellstilt")!;
const posts = [
    { bit: Clue.Stone, id: BellAction.Listen, label: "Listen at the bellstone",
        site: regionLandmarks.find(({ name }) => name === "The bellstone")!,
        lead: "Listen at Willowbank’s bellstone.", note: "One long knock as the water rises." },
    { bit: Clue.Bird, id: BellAction.Watch, label: "Watch Bellstilt",
        site: { zone: bellstilt.zone!, tile: bellstilt.tile!, name: bellstilt.name },
        lead: "Watch Bellstilt on the west bank in Lantern Reach.", note: "Two quick taps as the last tracks reach dry ground." },
];
const shrine = regionLandmarks.find(({ name }) => name === "The shuttered shrine")!;
const paired = Clue.Knock | Clue.Stone | Clue.Bird;
const traced = paired | Clue.Traced;
const mapped = traced | Clue.Map;
/** Completed shrine and correct rhythm, before a site is chosen. */
export const echoed = mapped | Clue.Reply;
const answered = echoed | Clue.Answered;
/** Saved site IDs also select the answering keeper and the destination of every future call. */
export const bellSites = [
    { id: 1, key: "beds", propose: BellAction.Beds, confirm: BellAction.HangBeds, zone: Zone.Farm,
        tile: [FARM_CHANNEL[0] - 1, FARM_CHANNEL[1]], name: "the beds", warning: "Iona can move the seedlings",
        keeper: "Iona", message: "The seedlings are high and dry.", reply: { zone: Zone.Farm, tile: FARM_CHANNEL, name: "the garden" } },
    { id: 2, key: "gate", propose: BellAction.Gate, confirm: BellAction.HangGate, zone: Zone.Farm,
        tile: FARM_GATE, name: "the farm gate", warning: "Nessa can warn travelers",
        keeper: "Nessa", message: "The last cart is across.", reply: { ...regionLandmarks.find(site => site.name === "Ferry lookout")!,
            name: "Willowbank’s Ferry lookout" } },
] as const;
const history = "At the first long knock, the keepers shut the gates so the creatures could cross. In the flood, the answer never came.";

function giftFor(story: StoryState) {
    return story.form === Form.Reedwake
        ? { tile: REED_BANK, name: "the reed bank", player: "Reedwake", verb: "Tap", beat: "taps", sound: "Tap, tap!" }
        : { tile: DRY_BED, name: "the dry bed", player: "Rainmantle", verb: "Drip", beat: "drops", sound: "Drip, drip!" };
}

function replyLead(story: StoryState, missed: number): Lead {
    const gift = giftFor(story);
    const site = { ...gift, zone: Zone.Farm };
    const hint = missed ? "One long knock. Bellstilt stays still. Think of the last tracks on dry ground." : history;
    return {
        text: `${hint} What should ${gift.player} play at ${gift.name} back home?`,
        options: [
            { id: BellAction.Long, label: `${gift.verb} one long beat`, site, next: { missedReply: 1 } },
            { id: BellAction.Quick, label: `${gift.verb} two quick beats`, site, next: { bellClues: echoed, missedReply: 0 } },
        ],
    };
}

function hangingLead(story: StoryState, proposal: number): Lead {
    const chosen = bellSites.find(site => site.id === proposal);
    const options: Option[] = bellSites.filter(site => site !== chosen).map(site => ({
        id: site.propose, label: `Propose ${site.name}`, next: { bellProposal: site.id },
    }));
    if (chosen) {
        options.unshift({ id: chosen.confirm, label: `Hang the bell by ${chosen.name}`, site: chosen,
            next: { bellSite: chosen.id, bellProposal: 0 } });
        return { text: `Proposed: ${chosen.name}. ${chosen.warning} first. Hang the bell there to make it final.`, options };
    }
    const warnings = bellSites.map(site => `By ${site.name}, ${site.warning}.`).join(" ");
    return { text: `Two quick ${giftFor(story).beat}! Bellstilt echoes them from the far bank. Who hears the warning first? ${warnings}`, options };
}

/** The rillkin repeats the last answer at home until someone rings again. */
export function homeEcho(story: StoryState, { bellClues, callPending }: Pick<BellState, "bellClues" | "callPending">) {
    if (!callPending && (bellClues & Clue.Answered)) return giftFor(story).sound;
}

function callLead(story: StoryState, bell: BellState, hung: typeof bellSites[number], slot: number): Lead {
    if (bell.callPending) {
        const sender = bell.bellSender === slot + 1;
        const turn = sender ? "Leave it for a friend or come back on another visit." : "Send two quick taps.";
        return {
            text: `One long knock. ${hung.keeper}: “${hung.message} Is the crossing clear?” Answer from ${hung.reply.name}. ${turn}`,
            options: sender ? [] : [{ id: BellAction.Answer, label: `Answer ${hung.keeper} with two quick taps`,
                site: hung.reply, next: { bellClues: answered, callPending: 0, bellSender: 0 } }],
        };
    }
    const echo = homeEcho(story, bell);
    const line = echo ? `${echo} At Home Farm, ${giftFor(story).player} repeats the reply. ${hung.keeper} heard it.`
        : `The bell hangs by ${hung.name}. ${hung.warning} first. Leave one long knock for a friend.`;
    return {
        text: line,
        options: [{ id: BellAction.Call, label: "Leave a call", site: hung, next: { callPending: 1, bellSender: slot + 1 } }],
    };
}

/** Only reachable combinations may enter through checkpoint or room hydration. */
export function validBell(stage: number, clues: number, site: number, pending: number) {
    if (clues && stage !== Stage.Complete) return false;
    if (site) return (clues === echoed || clues === answered) && bellSites.some(choice => choice.id === site) && pending <= 1;
    if (pending) return false;
    return clues === 0 || (clues <= paired && Boolean(clues & Clue.Knock)) || clues === traced || clues === mapped || clues === echoed;
}

/** Stand on the destination or one cardinal step away, in the same district. */
export function atBellSite({ zone, x, z }: ValleyPosition, site: Site) {
    return zone === site.zone && distance(x, z, site.tile) <= 1;
}

function knockSite(story: StoryState) {
    return story.channel === Channel.Clearing
        ? { zone: Zone.Farm, tile: REED_BANK, name: "the reed bank" }
        : { zone: Zone.Farm, tile: FARM_CHANNEL, name: "the farm beds" };
}

/** Keep both sounds and the unfinished job readable even after the lead moves on. */
export function bellJournal(story: StoryState, { bellClues: clues, bellSite, callPending }: Pick<BellState, "bellClues" | "bellSite" | "callPending">) {
    if (story.stage !== Stage.Complete) return [];
    const site = knockSite(story);
    const entries = [`The answering bell. One long knock from ${site.name} at Home Farm.`];
    if (!clues) return [...entries, "Follow the knock where we sent the water."];
    for (const post of posts) {
        entries.push(clues & post.bit ? `${post.site.name}: ${post.note}` : post.lead);
    }
    if (clues === paired) entries.push("Meet at the shuttered shrine in Lantern Reach to trace the creek map.");
    if (clues === traced) entries.push("We traced the creek map. The worn key still waits at the shuttered shrine.");
    if (!(clues & Clue.Map)) return entries;
    entries.push(history);
    const gift = giftFor(story);
    if (!(clues & Clue.Reply)) return [...entries, `Try a reply with ${gift.player} at ${gift.name}.`];
    entries.push(`Bellstilt echoed ${gift.player}’s two quick ${gift.beat}.`);
    const hung = bellSites.find(site => site.id === bellSite);
    if (!hung) return [...entries, "Choose who hears the warning first. Hang the bell by the beds or the farm gate."];
    entries.push(`We hung the bell by ${hung.name}. ${hung.warning} first.`);
    if (clues & Clue.Answered) entries.push(`${hung.keeper} heard the answer. ${gift.player} repeated it at home: ${gift.sound}`);
    if (callPending) entries.push(`One long knock still waits. Answer ${hung.keeper} from ${hung.reply.name}.`);
    else if (!(clues & Clue.Answered)) entries.push("Leave a call for a friend.");
    return entries;
}

/** Quest and the room derive the same offers, independent of landmark discovery. */
export function bellLead(story: StoryState, bell: BellState, slot: number): Lead | undefined {
    if (story.stage !== Stage.Complete) return;
    const { bellClues: clues, bellSender } = bell;
    if (!clues) {
        const site = knockSite(story);
        return {
            text: `One long knock from ${site.name} at Home Farm. Follow the water you sent there.`,
            options: [{ id: BellAction.Follow, label: "Follow the knock", site, next: { bellClues: Clue.Knock } }],
        };
    }

    const hung = bellSites.find(site => site.id === bell.bellSite);
    if (hung) return callLead(story, bell, hung, slot);
    if (clues === echoed) return hangingLead(story, bell.bellProposal);
    if (clues === mapped) return replyLead(story, bell.missedReply);
    if (clues === traced) return {
        text: "Water fills the worn grooves. One line runs from the bellstone to a pair of footprints. Read the key together.",
        options: [{ id: BellAction.Read, label: "Read the worn key", site: shrine, next: { bellClues: mapped } }],
    };
    const notes = posts.filter(post => clues & post.bit).map(post => post.note);
    if (clues === paired) return {
        text: [...notes, "Meet at the shuttered shrine in Lantern Reach. Look for the key to the creek map."].join(" "),
        options: [{ id: BellAction.Trace, label: "Trace the creek map", site: shrine, next: { bellClues: traced } }],
    };
    const waiting = posts.filter(post => !(clues & post.bit));
    const handedOff = bellSender === slot + 1;
    return {
        text: ["Iona: “There used to be an answer.”", ...notes, ...waiting.map(post => post.lead),
            handedOff ? "Ask a friend to listen, or come back on another visit." : ""].join(" ").trim(),
        options: handedOff ? [] : waiting.map(({ id, label, site, bit }) => ({
            id, label, site, next: { bellClues: clues | bit, bellSender: waiting.length === 2 ? slot + 1 : 0 },
        })),
    };
}
