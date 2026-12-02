import { FISH_CATCHES, SEEDS } from "../../domain/map";
import { countBits } from "../../domain/bits";
import { PICKUPS } from "../../domain/pickups";
import { Result } from "../../domain/progression";
import { CATCH_CHARMS, getPacked, seedCount } from "../../domain/valley-items";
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
    "crops" | "foraged" | "fished" | "discovered" | "openedPickups" | "wood" | "charmBag" | "seedBag" | "seedBagExtra" | "market" | "dishCrowns"> & {
    trainingResult: number;
};

const countersOf = (s: FarmSnapshot): Counters => ({
    crops: s.crops, foraged: s.foraged, fished: s.fished, discovered: s.discovered, openedPickups: s.openedPickups,
    wood: s.wood, charmBag: s.charmBag, seedBag: s.seedBag, seedBagExtra: s.seedBagExtra, market: s.market, dishCrowns: s.dishCrowns,
    trainingResult: s.training.result,
});

/** Pop up one line per finite bag slot that grew. */
function bagGains(names: readonly { name: string }[], change: (slot: number) => number,
    tone: LootTone, popup: RewardSinks["popup"]) {
    names.forEach(({ name }, slot) => {
        const diff = change(slot);
        if (diff > 0) popup?.(`+${diff} ${name}`, tone);
    });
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
        if (before.seedBag !== now.seedBag || before.seedBagExtra !== now.seedBagExtra) {
            bagGains(SEEDS, (slot) => seedCount(now, slot) - seedCount(before, slot), "seed", popup);
        }
        if (before.charmBag !== now.charmBag) {
            bagGains(CATCH_CHARMS, (slot) => getPacked(now.charmBag, slot) - getPacked(before.charmBag, slot), "charm", popup);
        }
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
            void playChime("fanfare");
            status(`Found ${pickup.name}!`);
        });
        if (before.market !== Market.Open && now.market === Market.Open) {
            awardCrowns(75, "Willowbank market reopened");
            void playChime("fanfare");
        }
    };
}
