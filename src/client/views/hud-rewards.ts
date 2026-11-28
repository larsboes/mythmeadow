import { FISH_CATCHES, SEEDS } from "../../domain/map";
import { countBits } from "../../domain/bits";
import { PICKUPS } from "../../domain/pickups";
import { Result } from "../../domain/progression";
import { CATCH_CHARMS, getPacked } from "../../domain/valley-items";
import { Market } from "../../domain/valley-events";
import type { FarmSnapshot } from "../../game/schema";
import { playChime } from "../audio";

export type LootTone = "wood" | "seed" | "charm" | "gold" | "forage";

type RewardSinks = {
    awardCrowns: (amount: number, reason: string) => void;
    status: (text: string) => void;
    popup?: (text: string, tone: LootTone) => void;
};

type Counters = Pick<FarmSnapshot,
    "crops" | "foraged" | "fished" | "discovered" | "openedPickups" | "wood" | "charmBag" | "seedBag" | "market" | "dishCrowns"> & {
    trainingResult: number;
};

const countersOf = (s: FarmSnapshot): Counters => ({
    crops: s.crops, foraged: s.foraged, fished: s.fished, discovered: s.discovered, openedPickups: s.openedPickups,
    wood: s.wood, charmBag: s.charmBag, seedBag: s.seedBag, market: s.market, dishCrowns: s.dishCrowns,
    trainingResult: s.training.result,
});

/** Pop up one line per packed bag slot that grew. */
function bagGains(before: number, after: number, names: readonly { name: string }[], first: number,
    tone: LootTone, popup: RewardSinks["popup"]) {
    if (before === after) return;
    for (let idx = first; idx < names.length; idx++) {
        const diff = getPacked(after, idx) - getPacked(before, idx);
        if (diff > 0) popup?.(`+${diff} ${names[idx]!.name}`, tone);
    }
}

/**
 * Compares each snapshot with the one before and turns every gain into crowns and a loot popup.
 * Crowns live on the client (wardrobe), so the server's counters are the only signal of a reward.
 */
export function createRewardFeed({ awardCrowns, status, popup }: RewardSinks) {
    let last: Counters | undefined;
    return (snapshot: FarmSnapshot) => {
        const now = countersOf(snapshot);
        const before = last;
        last = now;
        if (!before) return;

        if (now.crops > before.crops) {
            const gain = now.crops - before.crops;
            awardCrowns(gain * 25, "harvested crop");
            popup?.(`+${gain} Crop`, "seed");
        }
        const foraged = now.foraged - before.foraged;
        if (foraged > 0) {
            const crowns = foraged * 15;
            awardCrowns(crowns, "foraged valley find");
            popup?.(`+${foraged} Forage · +${crowns}c`, "forage");
        }
        if (now.dishCrowns > before.dishCrowns) {
            const crowns = now.dishCrowns - before.dishCrowns;
            awardCrowns(crowns, "bistro dish");
            popup?.(`+${crowns}c Bistro dish`, "gold");
        }
        if (now.wood > before.wood) popup?.(`+${now.wood - before.wood} Wood`, "wood");
        bagGains(before.seedBag, now.seedBag, SEEDS, 1, "seed", popup);
        bagGains(before.charmBag, now.charmBag, CATCH_CHARMS, 0, "charm", popup);
        if (now.fished > before.fished) {
            const fish = FISH_CATCHES[now.fished % FISH_CATCHES.length]!;
            awardCrowns(fish.crowns, `caught ${fish.name}`);
            popup?.(`${fish.name} · +${fish.crowns}c`, "gold");
        }
        const newLandmarks = countBits(now.discovered & ~before.discovered);
        if (newLandmarks > 0) {
            awardCrowns(newLandmarks * 20, "landmark journal");
            popup?.(`+${newLandmarks * 20}c Landmark`, "gold");
        }
        if (before.trainingResult === Result.Active && now.trainingResult === Result.Won) {
            const { arenaMode } = snapshot.training;
            const bonus = arenaMode && snapshot.town.pavilion ? 50 : arenaMode ? 35 : 15;
            awardCrowns(bonus, arenaMode ? "arena victory" : "practice match");
            popup?.(`+${bonus}c Victory`, "gold");
        }
        PICKUPS.forEach((pickup, i) => {
            const bit = 1 << i;
            if (!(now.openedPickups & bit) || (before.openedPickups & bit)) return;
            if (pickup.reward.kind === "crowns") {
                awardCrowns(pickup.reward.amount, pickup.name);
                popup?.(`+${pickup.reward.amount}c`, "gold");
            }
            status(`Found ${pickup.name}!`);
        });
        if (before.market !== Market.Open && now.market === Market.Open) {
            awardCrowns(75, "Willowbank market reopened");
            void playChime("fanfare");
        }
    };
}
