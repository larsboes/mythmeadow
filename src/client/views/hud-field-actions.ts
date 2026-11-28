import { GardenStage, gardenGrowth } from "../../domain/garden";
import { FORAGE_SPOTS, SEEDS } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { activePerk, CATCH_CHARMS, charmWoodCost, seedCount, wildSeeds, type SeedBags } from "../../domain/valley-items";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { playChime } from "../audio";
import { setSelectOptions, setText } from "../ui/dom";

type FieldActionElements = {
    seedSelect: HTMLSelectElement;
    gardenAction: HTMLButtonElement;
    forageAction: HTMLButtonElement;
    craftCharm: HTMLButtonElement;
};

const seedLabels = (bags: SeedBags) =>
    SEEDS.map((seed, idx) => `${seed.name} (${seedCount(bags, idx).toLocaleString()})`);

/** The context buttons next to the player: garden plot, forage/chop/pickup, and the Honey Bell craft. */
export function mountFieldActions(elements: FieldActionElements) {
    const { seedSelect, gardenAction, forageAction, craftCharm } = elements;
    let lastBags: SeedBags | undefined;
    setSelectOptions(seedSelect, seedLabels({ seedBag: 0, seedBagExtra: 0 }));

    function updateGarden(snapshot: FarmSnapshot, client: FarmClient) {
        const nearPlot = snapshot.nearPlot;
        if (nearPlot < 0) {
            gardenAction.disabled = true;
            gardenAction.textContent = "Stand by soil bed";
            return;
        }
        const plotValue = snapshot.garden[nearPlot] ?? 0;
        const chosenSeed = Number(seedSelect.value);
        const hasChosenSeed = seedCount(snapshot, chosenSeed) > 0;
        if (plotValue === 0) {
            gardenAction.disabled = !hasChosenSeed;
            gardenAction.textContent = hasChosenSeed ? "Plant plot" : "Need wild seeds";
            gardenAction.onclick = () => { void playChime("soft"); client.plant(nearPlot, chosenSeed); };
        } else if (gardenGrowth(plotValue) < GardenStage.Ripe) {
            gardenAction.disabled = false;
            gardenAction.textContent = "Water plot";
            gardenAction.onclick = () => { void playChime("soft"); client.water(nearPlot); };
        } else {
            gardenAction.disabled = false;
            gardenAction.textContent = "Harvest plot";
            gardenAction.onclick = () => client.harvestPlot(nearPlot);
        }
    }

    /** The first nearby thing to gather wins: pickup, forage spot, tree, fallen wood, wild seeds. */
    function forageChoice(snapshot: FarmSnapshot, client: FarmClient): [string, () => void] | undefined {
        const soft = (act: () => void) => () => { void playChime("soft"); act(); };
        if (snapshot.nearPickup >= 0)
            return [`Open ${PICKUPS[snapshot.nearPickup]!.name}`, () => { void playChime("fanfare"); client.openPickup(); }];
        if (snapshot.nearForage >= 0) return [`Forage ${FORAGE_SPOTS[snapshot.nearForage]!.name}`, soft(() => client.forage())];
        if (snapshot.nearTree) return ["Chop tree (+Wood)", soft(() => client.chopTree())];
        if (snapshot.nearNature === "wood") return ["Chop fallen wood", soft(() => client.forage())];
        if (snapshot.nearNature === "seeds")
            return [`Gather ${wildSeeds(snapshot.zone).map((seed) => SEEDS[seed]!.name).join(" & ")} seeds`, soft(() => client.forage())];
        return undefined;
    }

    return (snapshot: FarmSnapshot, client: FarmClient, onTrail: boolean) => {
        if (snapshot.seedBag !== lastBags?.seedBag || snapshot.seedBagExtra !== lastBags.seedBagExtra) {
            lastBags = { seedBag: snapshot.seedBag, seedBagExtra: snapshot.seedBagExtra };
            const prev = seedSelect.value;
            setSelectOptions(seedSelect, seedLabels(lastBags));
            if (prev) seedSelect.value = prev;
        }
        seedSelect.hidden = onTrail;
        gardenAction.hidden = onTrail;
        // A seed change is local; refresh the plant action before the next room snapshot.
        seedSelect.onchange = () => updateGarden(snapshot, client);
        updateGarden(snapshot, client);

        const bellWood = charmWoodCost(1, activePerk(snapshot.training.roster));
        const bellCrops = CATCH_CHARMS[1].cost.crops;
        setText(craftCharm, `Wood ${snapshot.wood} · Craft Honey Bell (${bellWood}w+${bellCrops}c)`);
        craftCharm.disabled = snapshot.wood < bellWood || snapshot.crops < bellCrops;
        craftCharm.onclick = () => { void playChime("fanfare"); client.craftCharm(1); };

        const forage = forageChoice(snapshot, client);
        forageAction.hidden = !forage;
        if (forage) {
            setText(forageAction, forage[0]);
            forageAction.onclick = forage[1];
        }
    };
}
