import { HOME_WARDROBE, readWardrobe, type Wardrobe } from "../../domain/characters";
import { nearbyArena } from "../../domain/district-arenas";
import {
    DECOR_ITEMS, FISH_CATCHES, FORAGE_SPOTS, landmarkNear, regionLandmarks,
    SEEDS, styleShops, type Tile, VALLEY_NPCS, Zone,
} from "../../domain/map";
import { Result, species, wildNear } from "../../domain/progression";
import { Stage } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { districts, nearMarket, valleyShopNear, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot } from "../../server/room/schema";
import { playChime } from "../audio";
import { el, setSelectOptions, setText } from "../ui/dom";
import { bindModal } from "../ui/modal";
import { mountBondVisit } from "./bond-visit-view";
import { renderValleyHub } from "./hub-view";
import { renderValleyMap } from "./map-view";
import { mountStoryView } from "./story-view";
import { mountTraining } from "./training-view";

type WardrobeApi = {
    getCrowns: () => number;
    spendCrowns: (amount: number) => boolean;
    awardCrowns: (amount: number, reason: string) => void;
    closeShop: () => void;
    openStyleShop: (index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void) => void;
};

function bitCount(mask: number) {
    let c = 0;
    for (let b = mask; b; b &= b - 1) c++;
    return c;
}

export function mountHudView(options: {
    root: HTMLElement;
    statusEl: HTMLElement;
    wardrobeView: WardrobeApi;
    onWalkTo: (tile?: ValleyPosition) => void;
}) {
    const { root } = options;
    const field = root.querySelector<HTMLElement>("#field")!;
    const copy = root.querySelector<HTMLButtonElement>("#copy")!;
    const plot = root.querySelector<HTMLParagraphElement>("#plot")!;
    const walkStatus = root.querySelector<HTMLElement>("#walk-feedback")!;
    const inventory = root.querySelector<HTMLOutputElement>("#inventory")!;
    const fieldCrowns = root.querySelector<HTMLOutputElement>("#field-crowns")!;
    const valleyRoute = root.querySelector<HTMLElement>("#valley-route")!;
    const routeStops = valleyRoute.querySelectorAll<HTMLElement>("span[data-zone]");
    const valleyStats = root.querySelector<HTMLElement>("#valley-stats")!;
    const valleyKeepsake = root.querySelector<HTMLElement>("#valley-keepsake")!;
    const playerPath = root.querySelector<HTMLElement>("#player-path")!;
    const timeWeather = root.querySelector<HTMLElement>("#time-weather")!;
    const marketStatus = root.querySelector<HTMLElement>("#market-status")!;
    const donateMarket = root.querySelector<HTMLButtonElement>("#donate-market")!;
    const visitShop = root.querySelector<HTMLButtonElement>("#visit-style-shop")!;
    const placeName = root.querySelector<HTMLElement>("#place-name")!;
    const regionBanner = root.querySelector<HTMLElement>("#region-banner")!;
    const explore = root.querySelector<HTMLButtonElement>("#explore")!;
    const cropCount = root.querySelector<HTMLElement>(".inventory")!;
    const seedSelect = root.querySelector<HTMLSelectElement>("#seed-select")!;
    const gardenAction = root.querySelector<HTMLButtonElement>("#garden-action")!;
    const forageAction = root.querySelector<HTMLButtonElement>("#forage-action")!;
    const fishAction = root.querySelector<HTMLButtonElement>("#fish-action")!;
    const sellCrop = root.querySelector<HTMLButtonElement>("#sell-crop")!;
    const feedCompanion = root.querySelector<HTMLButtonElement>("#feed-companion")!;
    const shopRequest = root.querySelector<HTMLButtonElement>("#shop-request")!;
    const decorSelect = root.querySelector<HTMLSelectElement>("#decor-select")!;
    const placeDecor = root.querySelector<HTMLButtonElement>("#place-decor")!;
    const harvest = root.querySelector<HTMLButtonElement>("#harvest")!;

    const quest = mountStoryView(root.querySelector<HTMLDetailsElement>("#chapter")!);
    const bondVisit = mountBondVisit(root);

    const mapDialog = root.querySelector<HTMLDialogElement>("#valley-map")!;
    const mapDistricts = root.querySelector<HTMLElement>("#map-districts")!;
    bindModal(mapDialog, {
        openButton: root.querySelector<HTMLButtonElement>("#open-map")!,
        closeButton: root.querySelector<HTMLButtonElement>("#close-map")!,
    });

    const valleyHub = root.querySelector<HTMLDialogElement>("#valley-hub")!;
    const hubPathSummary = root.querySelector<HTMLElement>("#hub-path-summary")!;
    const hubBonds = root.querySelector<HTMLElement>("#hub-bonds")!;
    const hubTown = root.querySelector<HTMLElement>("#hub-town")!;
    const hubKitchen = root.querySelector<HTMLElement>("#hub-kitchen")!;
    const hubSecret = root.querySelector<HTMLElement>("#hub-secret")!;
    bindModal(valleyHub, {
        openButton: root.querySelector<HTMLButtonElement>("#open-valley-hub")!,
        closeButton: root.querySelector<HTMLButtonElement>("#close-valley-hub")!,
    });

    setSelectOptions(seedSelect, SEEDS.map((seed) => seed.name));
    setSelectOptions(decorSelect, DECOR_ITEMS.map((item) => `${item.name} (${item.price}c)`));
    const companions = root.querySelector<HTMLElement>("#companions")!;
    const companionPanel = root.querySelector<HTMLDetailsElement>("#companion-panel")!;
    const companionTitle = companionPanel.querySelector("summary")!;
    const renderTraining = mountTraining(companions);

    let lastCrops: number | undefined;
    let lastForaged: number | undefined;
    let lastFished: number | undefined;
    let lastDiscovered: number | undefined;
    let lastMarket: number | undefined;
    let lastRouteZone: number | undefined;
    let lastBannerZone = -1;
    let bannerTimer = 0;
    let keepsakeKey = "";
    let lastTrainingResult: number | undefined;
    let soldCrops = 0;
    let fedCrops = 0;
    let mapKey = "";
    let hubKey = "";
    let copyReset = 0;

    return {
        fieldCrownsEl: fieldCrowns,
        harvestEl: harvest,
        isModalOpen: () => mapDialog.open || valleyHub.open || bondVisit.isOpen(),
        context: () => Number(mapDialog.open) + 2 * Number(valleyHub.open) + 4 * Number(bondVisit.isOpen()),
        enterRoom(code: string) {
            field.hidden = false;
            quest.enterRoom();
            setText(fieldCrowns, String(options.wardrobeView.getCrowns()));
            options.statusEl.textContent = matchMedia("(pointer: coarse)").matches
                ? "Tap a tile or use the arrows · Run · Interact"
                : "WASD/arrows walk · Shift run · Enter dialog · E interact · ? shortcuts";
            copy.textContent = "Copy invite";
            const invite = new URL(location.href);
            invite.searchParams.set("room", code);
            copy.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(invite.href);
                    copy.textContent = "Copied!";
                } catch {
                    prompt("Copy this invite link:", invite.href);
                    copy.textContent = "Link ready";
                }
                clearTimeout(copyReset);
                copyReset = window.setTimeout(() => { copy.textContent = "Copy invite"; }, 2200);
            };
        },
        bindClient(getClient: () => FarmClient | undefined) {
            donateMarket.onclick = () => getClient()?.donate();
            explore.onclick = () => { void playChime("soft"); getClient()?.explore(); };
            harvest.onclick = () => { void playChime("reward"); getClient()?.harvest(); };
            forageAction.onclick = () => { void playChime("reward"); getClient()?.forage(); };
            fishAction.onclick = () => { void playChime("soft"); getClient()?.fish(); };
            sellCrop.onclick = () => {
                if ((lastCrops ?? 0) <= 0) return;
                soldCrops++;
                options.wardrobeView.awardCrowns(30, `sold crop #${soldCrops}`);
                getClient()?.sellCrop();
            };
            feedCompanion.onclick = () => {
                if ((lastCrops ?? 0) <= 0) return;
                fedCrops++;
                void playChime("fanfare");
                options.statusEl.textContent = `Companion loved the treat! (+20 XP · #${fedCrops})`;
                getClient()?.feedCompanion();
            };
            shopRequest.onclick = () => {
                if ((lastCrops ?? 0) <= 0) return;
                options.wardrobeView.awardCrowns(50, "village request");
                getClient()?.fulfillRequest();
            };
            placeDecor.onclick = () => {
                const idx = Number(decorSelect.value);
                const item = DECOR_ITEMS[idx];
                if (!item || !options.wardrobeView.spendCrowns(item.price)) return;
                options.statusEl.textContent = `Placed ${item.name} on the farm!`;
                getClient()?.placeDecor(idx);
            };
        },
        update(snapshot: FarmSnapshot, client: FarmClient, walkFeedback: string): Tile | undefined {
            const onTrail = snapshot.zone !== Zone.Farm;
            const inReach = snapshot.zone === Zone.LanternReach;
            const inMistwood = snapshot.zone === Zone.Mistwood;
            const area = districts[snapshot.zone]?.name ?? "Home Farm";
            const own = snapshot.players.find((player) => player.slot === snapshot.ownSlot);
            if (snapshot.zone !== lastBannerZone) {
                lastBannerZone = snapshot.zone;
                regionBanner.replaceChildren(
                    el("small", { text: snapshot.zone === Zone.Farm ? "Homestead" : "Entering Region" }),
                    el("strong", { text: area }),
                );
                regionBanner.hidden = false;
                regionBanner.classList.remove("is-fading");
                clearTimeout(bannerTimer);
                bannerTimer = window.setTimeout(() => {
                    regionBanner.classList.add("is-fading");
                    bannerTimer = window.setTimeout(() => { regionBanner.hidden = true; }, 450);
                }, 2400);
            }

            setText(timeWeather, snapshot.atmosphere.label);
            marketStatus.hidden = snapshot.zone !== Zone.Willowbank;
            const marketOpen = snapshot.market === Market.Open;
            const evening = snapshot.atmosphere.phase >= 2;
            if (!marketStatus.hidden) {
                const remaining = [
                    !(snapshot.market & Market.Produce) ? "donate two crops at the square" : "",
                    !(snapshot.market & Market.Dye) ? "inspect the River-dye terraces" : "",
                    !(snapshot.market & Market.Trial) ? "win a Willowbank practice match" : "",
                ].filter(Boolean);
                setText(marketStatus, marketOpen
                    ? evening ? "Willowbank night market is open. The ridge trail is clear."
                        : "Willowbank market restored. Visit at dusk for the lantern stalls."
                    : `Reopen Willowbank market — ${remaining.join(" · ")}`);
            }
            donateMarket.hidden = !own || !nearMarket(own) || Boolean(snapshot.market & Market.Produce);
            donateMarket.disabled = snapshot.crops < 2 || snapshot.training.result === Result.Active;
            if (lastMarket !== undefined && lastMarket !== Market.Open && marketOpen) {
                options.wardrobeView.awardCrowns(75, "Willowbank market reopened");
                void playChime("fanfare");
            }
            lastMarket = snapshot.market;

            if (mapDialog.open) {
                const key = JSON.stringify([snapshot.zone, snapshot.discovered, snapshot.market,
                    snapshot.players.map(({ slot, zone, appearance }) => [slot, zone, appearance]),
                    snapshot.waypoints, snapshot.training.result]);
                if (key !== mapKey) {
                    mapKey = key;
                    renderValleyMap(mapDistricts, snapshot, {
                        onTravel: (zone) => { options.onWalkTo(); client.travel(zone); },
                        onWalkTo: (pos) => options.onWalkTo(pos),
                        onPing: (zone) => client.ping(zone),
                        onClose: () => mapDialog.close(),
                    });
                }
            }

            const nearbyShop = own && snapshot.training.result !== Result.Active
                ? (snapshot.zone === Zone.Farm ? HOME_WARDROBE : valleyShopNear(own, snapshot.market, snapshot.atmosphere.phase)) : -1;
            bondVisit.update(snapshot, client, nearbyShop);
            visitShop.hidden = nearbyShop < 0;
            if (nearbyShop >= 0) {
                setText(visitShop, nearbyShop === HOME_WARDROBE ? "Wardrobe" : `Visit ${styleShops[nearbyShop]!.name}`);
                visitShop.onclick = () => options.wardrobeView.openStyleShop(nearbyShop, own!.appearance, readWardrobe(own!), (outfit) =>
                    client.restyle(nearbyShop, outfit));
            }

            const landmark = onTrail && own ? landmarkNear(snapshot.zone, own.x, own.z, snapshot.discovered) : -1;
            const wild = own ? wildNear(snapshot.zone, own.x, own.z) : -1;
            const nextPlot = inMistwood ? "Browse the mossy sundial and market well. North returns to Lantern Reach." :
                inReach ? "Follow the lanterns to the shrine or head south to Mistwood Market. North leads back to Willowbank." :
                onTrail ? "The lane opposite the boardwalk leads to the market court, tailor, and salon. Follow the creek south to Lantern Reach." :
                "Cross the north-east bridge to the East Orchard, or follow the south path to Willowbank Trail.";
            setText(placeName, area);
            const tile = own ? `${own.zone}:${own.x}:${own.z}` : "";
            if (placeName.dataset.tile !== tile) placeName.dataset.tile = tile;
            setText(plot, nextPlot);
            setText(walkStatus, walkFeedback);
            explore.hidden = landmark === -1;
            if (landmark >= 0) setText(explore, `Inspect ${regionLandmarks[landmark]!.name}`);
            if (inventory.value !== String(snapshot.crops)) inventory.value = String(snapshot.crops);

            if (lastCrops !== undefined && snapshot.crops > lastCrops) {
                options.wardrobeView.awardCrowns((snapshot.crops - lastCrops) * 25, "harvested crop");
            }
            if (lastForaged !== undefined && snapshot.foraged > lastForaged) {
                options.wardrobeView.awardCrowns(15, "foraged valley find");
            }
            if (lastFished !== undefined && snapshot.fished > lastFished) {
                const catchItem = FISH_CATCHES[snapshot.fished % FISH_CATCHES.length]!;
                options.wardrobeView.awardCrowns(catchItem.crowns, `caught ${catchItem.name}`);
            }
            if (lastDiscovered !== undefined && snapshot.discovered !== lastDiscovered) {
                let count = 0;
                for (let bit = snapshot.discovered & ~lastDiscovered; bit; bit &= bit - 1) count++;
                if (count > 0) options.wardrobeView.awardCrowns(count * 20, "landmark journal");
            }
            if (lastTrainingResult === Result.Active && snapshot.training.result === Result.Won) {
                const winBonus = snapshot.training.arenaMode && snapshot.town.pavilion ? 50 : snapshot.training.arenaMode ? 35 : 15;
                options.wardrobeView.awardCrowns(winBonus, snapshot.training.arenaMode ? "arena victory" : "practice match");
            }
            lastCrops = snapshot.crops;
            lastForaged = snapshot.foraged;
            lastFished = snapshot.fished;
            lastDiscovered = snapshot.discovered;

            const nearPlot = snapshot.nearPlot;
            const plotValue = nearPlot >= 0 ? snapshot.garden[nearPlot] ?? 0 : 0;
            seedSelect.hidden = onTrail;
            gardenAction.hidden = onTrail;
            decorSelect.hidden = onTrail;
            placeDecor.hidden = onTrail;
            if (nearPlot >= 0) {
                gardenAction.disabled = false;
                if (plotValue === 0) {
                    gardenAction.textContent = "Plant plot";
                    gardenAction.onclick = () => { void playChime("soft"); client.plant(nearPlot, Number(seedSelect.value)); };
                } else if (plotValue % 10 < 3) {
                    gardenAction.textContent = "Water plot";
                    gardenAction.onclick = () => { void playChime("soft"); client.water(nearPlot); };
                } else {
                    gardenAction.textContent = "Harvest plot";
                    gardenAction.onclick = () => client.harvestPlot(nearPlot);
                }
            } else {
                gardenAction.disabled = true;
                gardenAction.textContent = "Stand by soil bed";
            }

            const natureLabel = snapshot.nearNature === "tree" ? "Trim branches & gather wood"
                : snapshot.nearNature === "wood" ? "Chop fallen wood"
                : snapshot.nearNature === "seeds" ? "Collect wild seeds" : undefined;
            forageAction.hidden = snapshot.nearForage < 0 && !natureLabel;
            if (snapshot.nearForage >= 0) setText(forageAction, `Forage ${FORAGE_SPOTS[snapshot.nearForage]!.name}`);
            else if (natureLabel) setText(forageAction, natureLabel);
            fishAction.hidden = !snapshot.nearWater;
            sellCrop.disabled = snapshot.crops <= 0;
            feedCompanion.hidden = !snapshot.training.owned || snapshot.crops <= 0;
            const shopPending = nearbyShop >= 0 && nearbyShop < styleShops.length && !(snapshot.requests & (1 << nearbyShop));
            shopRequest.hidden = !shopPending;
            if (shopPending) {
                setText(shopRequest, `Deliver crop to ${styleShops[nearbyShop]!.keeper} (+50c)`);
                shopRequest.disabled = snapshot.crops <= 0;
            }
            const decorCost = DECOR_ITEMS[Number(decorSelect.value)]?.price ?? 30;
            placeDecor.disabled = options.wardrobeView.getCrowns() < decorCost;
            setText(fieldCrowns, String(options.wardrobeView.getCrowns()));

            if (lastRouteZone !== snapshot.zone) {
                lastRouteZone = snapshot.zone;
                for (const span of routeStops) {
                    if (Number(span.dataset.zone) === snapshot.zone) span.setAttribute("aria-current", "location");
                    else span.removeAttribute("aria-current");
                }
            }
            const landmarksFound = bitCount(snapshot.discovered);
            const forageFound = bitCount(snapshot.collectedForage);
            const companionsOwned = bitCount(snapshot.training.owned);
            setText(valleyStats, `Landmarks ${landmarksFound}/${regionLandmarks.length} · Forage ${forageFound}/${FORAGE_SPOTS.length} · Companions ${companionsOwned}/${species.length}`);
            const chapterDone = snapshot.story.stage === Stage.Complete;
            valleyKeepsake.hidden = !chapterDone;
            const nextKeepsakeKey = chapterDone ? `${snapshot.story.form}:${landmarksFound}:${forageFound}` : "";
            if (chapterDone && keepsakeKey !== nextKeepsakeKey) {
                const branch = snapshot.story.form === 1 ? "Reedwake" : "Rainmantle";
                valleyKeepsake.replaceChildren(
                    el("strong", { text: `The Waking Valley Complete · ${branch} Path` }),
                    el("span", { text: `Discovered ${landmarksFound}/${regionLandmarks.length} landmarks, ${forageFound}/${FORAGE_SPOTS.length} valley forageables, and ${companionsOwned}/${species.length} companions. Keep farming, fishing, and styling — or open a new room to explore the other branch.` }),
                );
            }
            keepsakeKey = nextKeepsakeKey;
            cropCount.hidden = onTrail && snapshot.zone !== Zone.Willowbank;
            harvest.disabled = snapshot.harvested || !snapshot.canReachCrop;
            harvest.hidden = onTrail || harvest.disabled;

            const rankLevel = 1 + Math.floor(snapshot.stats.rankXp / 40);
            const pathPairs = [
                ["Steward", snapshot.stats.steward],
                ["Tactician", snapshot.stats.tactician],
                ["Explorer", snapshot.stats.explorer],
                ["Patron", snapshot.stats.patron],
            ] as const;
            const topPath = pathPairs.reduce((best, cur) => cur[1] > best[1] ? cur : best, ["Balanced", 0] as readonly [string, number])[0];
            setText(playerPath, `Rank ${rankLevel} · ${topPath}`);
            const townCount = snapshot.town.bistro + snapshot.town.atelier + snapshot.town.greenhouse + snapshot.town.pavilion;
            const partnerName = snapshot.bonds.partner > 0 ? VALLEY_NPCS[snapshot.bonds.partner - 1]?.name : undefined;

            const marker = quest.update(snapshot, client, own, { area, path: topPath, townCount, partnerName });

            if (valleyHub.open) {
                const key = JSON.stringify([snapshot.crops, snapshot.dishes, snapshot.stats, snapshot.bonds,
                    snapshot.town, options.wardrobeView.getCrowns(), snapshot.atmosphere.phase]);
                if (key !== hubKey) {
                    hubKey = key;
                    renderValleyHub(
                        snapshot,
                        options.wardrobeView.getCrowns(),
                        snapshot.atmosphere.phase,
                        { summary: hubPathSummary, bonds: hubBonds, town: hubTown, kitchen: hubKitchen, secret: hubSecret },
                        {
                            giftNpc: (idx) => client.giftNpc(idx),
                            choosePartner: (idx) => client.choosePartner(idx),
                            buildTown: (idx, price) => {
                                options.wardrobeView.spendCrowns(price);
                                client.buildTown(idx);
                            },
                            cook: (recipeIdx) => client.cook(recipeIdx),
                            serveDish: () => {
                                options.wardrobeView.awardCrowns(snapshot.town.bistro ? 45 : 35, "bistro dish");
                                client.serveDish();
                            },
                        },
                    );
                }
            }

            const arena = own ? nearbyArena(own) : undefined;
            renderTraining(snapshot.training, wild,
                (action, target) => client.train(action, target),
                snapshot.crops, () => {
                    void playChime("soft");
                    client.battleSnack();
                }, arena, Boolean(snapshot.town.pavilion));
            companionPanel.hidden = companions.hidden;
            setText(companionTitle, snapshot.training.result === Result.Active ? "Practice" : arena?.name ?? (wild >= 0 ? "Wild creature" : "Companions"));
            if (companionPanel.hidden) companionPanel.open = false;
            else if (snapshot.training.result !== Result.Idle && snapshot.training.result !== lastTrainingResult) companionPanel.open = true;
            lastTrainingResult = snapshot.training.result;

            return marker;
        },
    };
}
