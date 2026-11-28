import { nearBreedingSpot } from "../../domain/breeding";
import { HOME_WARDROBE, readWardrobe, type Wardrobe } from "../../domain/characters";
import { dishEffect } from "../../domain/dishes";
import { nearbyArena } from "../../domain/district-arenas";
import { valleyAccess } from "../../domain/valley-map";
import {
    DECOR_ITEMS, landmarkNear, regionLandmarks, styleShops, type Tile, VALLEY_NPCS, Zone,
} from "../../domain/map";
import { Result, wildNear } from "../../domain/progression";
import { CATCH_CHARMS } from "../../domain/valley-items";
import { dominantPathName, Market, TICKS_PER_SECOND, valleyRank } from "../../domain/valley-events";
import { districts, nearMarket, valleyShopNear, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { playChime } from "../audio";
import { badge, btn, el, setSelectOptions, setText } from "../ui/dom";
import { bindModal } from "../ui/modal";
import { mountBondVisit } from "./bond-visit-view";
import { mountValleyHub } from "./hub-view";
import { mountFieldActions } from "./hud-field-actions";
import { createRewardFeed, type LootTone } from "./hud-rewards";
import { mountInviteButton } from "./invite-button";
import { renderValleyMap } from "./map-view";
import { mountRegionBanner } from "./region-banner";
import { mountShinyOdds } from "./shiny-odds-view";
import { mountStoryView } from "./story-view";
import { mountTraining } from "./training-view";
import { mountValleyProgress } from "./valley-progress-view";

type WardrobeApi = {
    getCrowns: () => number;
    spendCrowns: (amount: number) => boolean;
    awardCrowns: (amount: number, reason: string) => void;
    closeShop: () => void;
    openStyleShop: (index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void) => void;
};

export function mountHudView(options: {
    root: HTMLElement;
    statusEl: HTMLElement;
    wardrobeView: WardrobeApi;
    onWalkTo: (tile?: ValleyPosition) => void;
    onLootPopup?: (text: string, tone: LootTone) => void;
}) {
    const { root } = options;
    const field = root.querySelector<HTMLElement>("#field")!;
    const dishBoostBadge = badge("", "dish-boost-badge");
    const dishBoostLine = el("div", { className: "dish-boost-line" }, dishBoostBadge);
    dishBoostLine.hidden = true;
    field.append(dishBoostLine);
    const invite = mountInviteButton(root.querySelector<HTMLButtonElement>("#copy")!);
    const plot = root.querySelector<HTMLParagraphElement>("#plot")!;
    const walkStatus = root.querySelector<HTMLElement>("#walk-feedback")!;
    const inventory = root.querySelector<HTMLOutputElement>("#inventory")!;
    const fieldCrowns = root.querySelector<HTMLOutputElement>("#field-crowns")!;
    const playerPath = root.querySelector<HTMLElement>("#player-path")!;
    const timeWeather = root.querySelector<HTMLElement>("#time-weather")!;
    const marketStatus = root.querySelector<HTMLElement>("#market-status")!;
    const donateMarket = root.querySelector<HTMLButtonElement>("#donate-market")!;
    const visitShop = root.querySelector<HTMLButtonElement>("#visit-style-shop")!;
    const placeName = root.querySelector<HTMLElement>("#place-name")!;
    const showRegion = mountRegionBanner(root.querySelector<HTMLElement>("#region-banner")!);
    const updateProgress = mountValleyProgress(root);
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
    const valleyHub = mountValleyHub(root, options.wardrobeView);

    const mapDialog = root.querySelector<HTMLDialogElement>("#valley-map")!;
    const mapDistricts = root.querySelector<HTMLElement>("#map-districts")!;
    bindModal(mapDialog, {
        openButton: root.querySelector<HTMLButtonElement>("#open-map")!,
        closeButton: root.querySelector<HTMLButtonElement>("#close-map")!,
    });

    setSelectOptions(decorSelect, DECOR_ITEMS.map((item) => `${item.name} (${item.price}c)`));
    const worldBar = root.querySelector<HTMLElement>("#world-bar")!;
    const craftCharm = btn("Craft Honey Bell", () => {}, { disabled: true, title: CATCH_CHARMS[1].note });
    worldBar.append(craftCharm);
    const companions = root.querySelector<HTMLElement>("#companions")!;
    const companionPanel = root.querySelector<HTMLDetailsElement>("#companion-panel")!;
    const companionTitle = companionPanel.querySelector("summary")!;
    const renderTraining = mountTraining(companions.querySelector<HTMLElement>("#companion-training")!);
    const updateShinyOdds = mountShinyOdds(companions);
    const updateFieldActions = mountFieldActions({ seedSelect, gardenAction, forageAction, craftCharm });
    const newRewardFeed = () => createRewardFeed({
        awardCrowns: options.wardrobeView.awardCrowns, status: (text) => setText(options.statusEl, text),
        popup: options.onLootPopup,
    });
    let rewardFeed = newRewardFeed();

    let crops = 0;
    let lastTrainingResult: number | undefined;
    let soldCrops = 0;
    let fedCrops = 0;
    let mapKey = "";

    return {
        fieldCrownsEl: fieldCrowns,
        harvestEl: harvest,
        isModalOpen: () => mapDialog.open || valleyHub.dialog.open || bondVisit.isOpen(),
        context: () => Number(mapDialog.open) + 2 * Number(valleyHub.dialog.open) + 4 * Number(bondVisit.isOpen()),
        /** `shared` is false for a room hosted in this tab, which friends cannot join. */
        enterRoom(code: string, shared: boolean) {
            rewardFeed = newRewardFeed();
            dishBoostLine.hidden = true;
            field.hidden = false;
            quest.enterRoom();
            setText(fieldCrowns, String(options.wardrobeView.getCrowns()));
            options.statusEl.textContent = matchMedia("(pointer: coarse)").matches
                ? "Tap a tile or use the arrows · Run · Interact"
                : "WASD/arrows walk · Shift run · Enter dialog · E interact · ? shortcuts";
            invite.show(code, shared);
        },
        bindClient(getClient: () => FarmClient | undefined) {
            donateMarket.onclick = () => getClient()?.donate();
            explore.onclick = () => { void playChime("soft"); getClient()?.explore(); };
            harvest.onclick = () => { void playChime("reward"); getClient()?.harvest(); };
            forageAction.onclick = () => { void playChime("reward"); getClient()?.forage(); };
            fishAction.onclick = () => { void playChime("soft"); getClient()?.fish(); };
            sellCrop.onclick = () => {
                if (crops <= 0) return;
                soldCrops++;
                options.wardrobeView.awardCrowns(30, `sold crop #${soldCrops}`);
                getClient()?.sellCrop();
            };
            feedCompanion.onclick = () => {
                if (crops <= 0) return;
                fedCrops++;
                void playChime("fanfare");
                options.statusEl.textContent = `Companion loved the treat! (+20 XP · #${fedCrops})`;
                getClient()?.feedCompanion();
            };
            shopRequest.onclick = () => {
                if (crops <= 0) return;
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
            showRegion(snapshot.zone, area);

            setText(timeWeather, snapshot.atmosphere.label);
            const boost = snapshot.dishBoost;
            dishBoostLine.hidden = !boost;
            if (boost) setText(dishBoostBadge, `${boost.dish.name}: ${dishEffect(boost.dish)} · ${Math.ceil(boost.remainingTicks / TICKS_PER_SECOND)}s`);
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

            if (mapDialog.open) {
                const key = JSON.stringify([snapshot.zone, snapshot.discovered, snapshot.market,
                    snapshot.players.map(({ slot, zone, appearance }) => [slot, zone, appearance]),
                    snapshot.waypoints, snapshot.training.result, snapshot.training.roster.entries.map(({ species }) => species), snapshot.story.stage,
                    snapshot.story.form, snapshot.ferry]);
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
            const wild = own ? wildNear(snapshot.zone, own.x, own.z, snapshot.atmosphere.weather, snapshot.atmosphere.time) : -1;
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

            rewardFeed(snapshot);
            crops = snapshot.crops;
            updateFieldActions(snapshot, client, onTrail);
            decorSelect.hidden = onTrail;
            placeDecor.hidden = onTrail;

            fishAction.hidden = !snapshot.nearWater;
            sellCrop.disabled = snapshot.crops <= 0;
            feedCompanion.hidden = !snapshot.training.roster.entries.length || snapshot.crops <= 0;
            const shopPending = nearbyShop >= 0 && nearbyShop < styleShops.length && !(snapshot.requests & (1 << nearbyShop));
            shopRequest.hidden = !shopPending;
            if (shopPending) {
                setText(shopRequest, `Deliver crop to ${styleShops[nearbyShop]!.keeper} (+50c)`);
                shopRequest.disabled = snapshot.crops <= 0;
            }
            const decorCost = DECOR_ITEMS[Number(decorSelect.value)]?.price ?? 30;
            placeDecor.disabled = options.wardrobeView.getCrowns() < decorCost;
            setText(fieldCrowns, String(options.wardrobeView.getCrowns()));

            updateProgress(snapshot);
            cropCount.hidden = onTrail && snapshot.zone !== Zone.Willowbank;
            harvest.disabled = snapshot.harvested || !snapshot.canReachCrop;
            harvest.hidden = onTrail || harvest.disabled;

            const topPath = dominantPathName(snapshot.stats);
            setText(playerPath, `Rank ${valleyRank(snapshot.stats.rankXp)} · ${topPath}`);
            const townCount = snapshot.town.bistro + snapshot.town.atelier + snapshot.town.greenhouse + snapshot.town.pavilion;
            const partnerName = snapshot.bonds.partner > 0 ? VALLEY_NPCS[snapshot.bonds.partner - 1]?.name : undefined;

            valleyHub.update(snapshot, client);
            const marker = quest.update(snapshot, client, own, { area, path: topPath, townCount, partnerName });

            const nearby = own ? nearbyArena(own) : undefined;
            const arena = nearby?.rule === "legendary" &&
                !valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster)[nearby.gate] ? undefined : nearby;
            renderTraining(snapshot.training, wild,
                (action, target) => client.train(action, target),
                snapshot.crops, () => {
                    void playChime("soft");
                    client.battleSnack();
                }, arena, Boolean(snapshot.town.pavilion), snapshot.charmBag, boost, {
                    nearby: Boolean(own && nearBreedingSpot(own.zone, own.x, own.z)),
                    egg: snapshot.egg,
                    breed: (first, second) => client.breed(first, second),
                });
            updateShinyOdds(snapshot);
            companionPanel.hidden = false;
            setText(companionTitle, snapshot.training.result === Result.Active ? "Practice" : arena?.name ?? (wild >= 0 ? "Wild creature" : "Companions"));
            if (snapshot.training.result !== Result.Idle && snapshot.training.result !== lastTrainingResult) companionPanel.open = true;
            lastTrainingResult = snapshot.training.result;

            return marker;
        },
    };
}
