import { activeCreature, levelFor } from "./creature-roster";
import { DISHES } from "./dishes";
import { districtArena, nearbyArena } from "./district-arenas";
import { Ferry, ferryObjective, ferryOptions } from "./ferry-quest";
import { GARDEN_PLOTS, RIVER_DYE_TERRACES, TOWN_BUILDINGS, Zone, type Tile } from "./map";
import { deliveryCrops, needsDelivery } from "./market-delivery";
import { Result, type Training } from "./progression";
import { Stage } from "./story";
import { nearMarket, type ValleyPosition } from "./valley-map";
import { Market } from "./valley-events";
import { courtApproach } from "./willowbank";
import { willowbankGuidance, willowbankStarterSite, type Guidance, type GuideAction } from "./willowbank-guidance";

const mossCourt = districtArena(Zone.Mistwood)!;
const pavilion = TOWN_BUILDINGS.find(({ id }) => id === "pavilion")!;
const trainingDish = DISHES.find((dish) => "onCook" in dish && dish.onCook.kind === "companionXp")!;
const mossCourtTrainingLevel = 3;

const walk = (label: string, zone: number, [x, z]: Tile): GuideAction => ({
    kind: "walk", label, target: { zone, x, z },
});
const [gardenX, gardenZ] = GARDEN_PLOTS[0]!;
export const gardenApproach = [gardenX - 1, gardenZ] as const;

type GuideState = Parameters<typeof willowbankGuidance>[0] & {
    ferry: number;
    crops: number;
    nearPlot: number;
    town: { pavilion: number };
    training: Pick<Training, "roster" | "result" | "arenaMode" | "legendary">;
};

const gardenAction = (nearPlot: number): GuideAction => nearPlot >= 0 ? { kind: "tools" } :
    walk("Walk to the garden", Zone.Farm, gardenApproach);

/** Show the ferry as a lead after the shared market reopens, or whenever a voyage is under way. */
export function hasFerryLead({ story, market, ferry }: Pick<GuideState, "story" | "market" | "ferry">) {
    return ferry < Ferry.Creek && (ferry > Ferry.Waiting || story.stage === Stage.Complete && market === Market.Open);
}

/** Continue the authored leads using the room's existing shared and personal progress. */
export function valleyGuidance(state: GuideState, wild: number, own?: ValleyPosition): Guidance | undefined {
    const { story, market, ferry, town, training, crops, nearPlot } = state;
    const complete = story.stage === Stage.Complete;
    const marketGuide = willowbankGuidance(state, wild);
    const restored = complete && market === Market.Open;

    const ferryLead = hasFerryLead(state);
    if (training.result === Result.Active && (restored || ferryLead)) {
        return { text: "Finish your current bout in Companions.", action: { kind: "companions" } };
    }

    if (ferryLead) {
        const site = ferryObjective(ferry);
        const here = own && ferryOptions(ferry, own).length > 0;
        const name = "name" in site ? site.name : "the ferry lens";
        const text = ferry === Ferry.Waiting
            ? `${marketGuide!.text} The open stalls need a safe way to move goods after dusk. Meet Nessa at the southern landing.`
            : "The Ferry Light can guide the village’s boats or help travelers find the ridge in the dark.";
        return {
            text,
            action: here ? undefined : walk(`Walk to ${name}`, site.zone, site.tile),
        };
    }

    if (!restored) {
        if (!complete || !marketGuide || marketGuide.action) return marketGuide;
        if (needsDelivery(market)) {
            return { ...marketGuide, action: crops < deliveryCrops ? gardenAction(nearPlot) :
                own && nearMarket(own) ? undefined : walk("Walk to the market court", Zone.Willowbank, courtApproach) };
        }
        const { zone, tile, name } = RIVER_DYE_TERRACES;
        const here = own && own.zone === zone && Math.abs(own.x - tile[0]) + Math.abs(own.z - tile[1]) <= 1;
        return { ...marketGuide, action: here ? undefined : walk(`Walk to the ${name}`, zone, tile) };
    }

    if (training.result !== Result.Idle) {
        const wonCourt = training.result === Result.Won && training.arenaMode === mossCourt.mode;
        const text = wonCourt
            ? "You won at Moss Court. Choose Continue, then try the other arenas marked on the Valley map."
            : "Choose Continue in Companions to return to the valley.";
        return { text, action: { kind: "companions" } };
    }

    if (!town.pavilion) return {
        text: `With the light restored, the village can host visiting trainers. Build the ${pavilion.name} in Town & Bonds to open ${mossCourt.name}.`,
        action: { kind: "town" },
    };

    const partner = activeCreature(training.roster);
    if (!partner) return {
        text: "Moss Court is ready. Befriend a wild companion before visiting the ring. Mosskip waits by Willowbank’s north path.",
        action: wild >= 0 ? { kind: "companions" } :
            walk("Walk to Mosskip", willowbankStarterSite.zone, [willowbankStarterSite.x, willowbankStarterSite.z]),
    };

    if (levelFor(partner.xp) < mossCourtTrainingLevel) {
        return {
            text: crops < trainingDish.crops
                ? `Moss Court is open. Plant, water, and harvest a crop using Tools, then cook ${trainingDish.name} in Town & Bonds to train your partner. Practice matches also earn XP.`
                : `Moss Court is open. Cook ${trainingDish.name} in Town & Bonds to train your partner, or earn XP in a practice match.`,
            action: crops < trainingDish.crops ? gardenAction(nearPlot) : { kind: "town" },
        };
    }

    if (training.legendary.defeated) return {
        text: "You’ve won a legendary bout. Check the gold rings on the Valley map for your next challenge.",
        action: { kind: "map" },
    };

    const atCourt = own && nearbyArena(own)?.mode === mossCourt.mode;
    return {
        text: atCourt
            ? "Choose the Moss Court bout in Companions. Tactics hit harder here, and your partner can use their signature move."
            : "The Pavilion is open and your partner is ready. Try a bout at Moss Court in Mistwood.",
        action: atCourt ? { kind: "companions" } : walk("Walk to Moss Court", mossCourt.zone, mossCourt.tile),
    };
}
