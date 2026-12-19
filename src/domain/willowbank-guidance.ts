import { RIVER_DYE_TERRACES, Zone } from "./map";
import { deliveryCrops } from "./market-delivery";
import { Result, type Training } from "./progression";
import { species } from "./species";
import { Stage, type StoryState } from "./story";
import { Market, type valleyAtmosphere } from "./valley-events";
import type { ValleyPosition } from "./valley-map";

const willowbankStarterId = species.findIndex(({ key }) => key === "mosskip");
const mosskip = species[willowbankStarterId]!;
const [x, z] = mosskip.tile!;
export const willowbankStarterSite = { zone: mosskip.zone!, x, z };

const marketTasks: readonly { bit: number; text: string; board?(done: boolean): string; tip?: string }[] = [
    { bit: Market.Produce, text: "Donate two crops at the market court",
        board: done => `Crops donated: ${done ? deliveryCrops : 0}/${deliveryCrops}`,
        tip: "If you need crops, plant, water, and harvest at Home Farm using Tools." },
    { bit: Market.Dye, text: `Inspect the ${RIVER_DYE_TERRACES.name} in southern Lantern Reach`,
        board: () => `Inspect the ${RIVER_DYE_TERRACES.name}` },
    { bit: Market.Trial, text: "Win a Willowbank practice match" },
];

/** The court always shows all three tasks, even when Quest is guiding a personal step. */
export function marketChecklist(market: number) {
    return marketTasks.map(({ bit, text, board }) => {
        const done = Boolean(market & bit);
        return { key: bit, label: board?.(done) ?? text, done };
    });
}

export type GuideAction = { kind: "map" | "companions" | "tools" | "town" } |
    { kind: "walk"; label: string; target: ValleyPosition };
/** One task of a multi-part goal. Done tasks stay listed so the player sees progress. */
type GuideStep = { text: string; done: boolean };
export type Guidance = { text: string; steps?: readonly GuideStep[]; action?: GuideAction };

/** Suggest a next action, without adding a gate or recording any tutorial progress. */
export function willowbankGuidance({ story, zone, market, atmosphere, training }: {
    story: Pick<StoryState, "stage">; zone: number; market: number;
    atmosphere: Pick<ReturnType<typeof valleyAtmosphere>, "phase">;
    training: Pick<Training, "roster" | "result">;
}, wild: number): Guidance | undefined {
    const chapterComplete = story.stage === Stage.Complete;
    if (!chapterComplete && zone !== Zone.Willowbank) return;
    if (market === Market.Open) return { text: atmosphere.phase >= 2
        ? "Willowbank night market is open. The ridge trail is clear."
        : "Willowbank market restored. Visit at dusk for the lantern stalls." };

    if (chapterComplete && !(market & Market.Trial)) {
        if (training.result !== Result.Idle) return {
            text: training.result === Result.Active ? "Finish your current bout in Companions."
                : "Choose Continue in Companions before starting another practice match.",
            action: { kind: "companions" },
        };
        if (zone !== Zone.Willowbank) return {
            text: zone === Zone.Farm
                ? "Follow the south farm path to Willowbank, or select Willowbank on the Valley map to go there."
                : "Choose Willowbank on the Valley map to head back for market practice.",
            action: { kind: "map" },
        };
        const step = training.roster.entries.length
            ? `Choose Practice match near ${mosskip.name} and win a bout for the shared market. Strike, and Brace when your rival is about to lunge.`
            : `The farm’s rillkin is shared. For your own companion, choose Befriend ${mosskip.name} in Companions.`;
        if (wild === willowbankStarterId) return { text: step, action: { kind: "companions" } };
        return {
            text: `Find ${mosskip.name} near Willowbank’s north path. ${step}`,
            action: { kind: "walk", label: `Walk to ${mosskip.name}`, target: willowbankStarterSite },
        };
    }

    const steps = marketTasks.map(({ bit, text }) => ({ text, done: Boolean(market & bit) }));
    const tips = chapterComplete ? marketTasks.flatMap(({ bit, tip }) => tip && !(market & bit) ? [tip] : []) : [];
    return { text: ["Reopen Willowbank market.", ...tips].join(" "), steps };
}
