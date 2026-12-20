import { nearBreedingSpot } from "../../domain/breeding";
import { characters, HOME_WARDROBE, readWardrobe, type Wardrobe } from "../../domain/characters";
import { fittedWardrobe } from "../render/avatar/avatar-cast";
import { dishEffect } from "../../domain/dishes";
import { nearbyArena } from "../../domain/district-arenas";
import { trailheadHint } from "../../domain/valley-gates";
import {
    decodeDecor, DECOR_ITEMS, landmarkNear, regionLandmarks, styleShops, type Tile, VALLEY_NPCS, Zone,
} from "../../domain/map";
import { Result, wildNear } from "../../domain/progression";
import { CATCH_CHARMS } from "../../domain/valley-items";
import { dominantPathName, TICKS_PER_SECOND, valleyRank } from "../../domain/valley-events";
import { districts, valleyAccess, valleyShopNear, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { playChime } from "../audio";
import { setDisclosureOpen } from "../ui/disclosure";
import { badge, btn, el, setSelectOptions, setText } from "../ui/dom";
import { buttonList } from "../ui/keyed-list";
import { mountDialog } from "../ui/modal";
import { statusText } from "../ui/status";
import { mountBondVisit } from "./bond-visit-view";
import { mountDeliveryBoard } from "./delivery-board";
import { mountValleyHub } from "./hub-view";
import { mountFieldActions } from "./hud-field-actions";
import { createRewardFeed, type LootTone } from "./hud-rewards";
import { mountValleyMap } from "./map-view";
import { mountRegionBanner } from "./region-banner";
import { mountShinyOdds } from "./shiny-odds-view";
import { mountSpecimenCards } from "./specimen-cards";
import { mountStoryView } from "./story-view";
import { mountTraining } from "./training-view";
import { mountValleyProgress } from "./valley-progress-view";

type WardrobeApi = {
    getCrowns: () => number;
    spendCrowns: (amount: number) => boolean;
    awardCrowns: (amount: number, reason: string) => void;
    openStyleShop: (opener: HTMLElement, index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void, mirror?: boolean) => void;
};

export function mountHudView(options: {
    root: HTMLElement;
    status: (text: string) => void;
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
    const plot = root.querySelector<HTMLParagraphElement>("#plot")!;
    const announceWalk = statusText(root.querySelector<HTMLElement>("#walk-feedback")!);
    const inventory = root.querySelector<HTMLOutputElement>("#inventory")!;
    const fieldCrowns = root.querySelector<HTMLOutputElement>("#field-crowns")!;
    const playerPath = root.querySelector<HTMLElement>("#player-path")!;
    const timeWeather = root.querySelector<HTMLElement>("#time-weather")!;
    const mirror = root.querySelector<HTMLButtonElement>("#open-mirror")!;
    const visitShop = root.querySelector<HTMLButtonElement>("#visit-style-shop")!;
    const placeName = root.querySelector<HTMLElement>("#place-name")!;
    const regionBanner = root.querySelector<HTMLElement>("#region-banner")!;
    const showRegion = mountRegionBanner(regionBanner);
    const trailSign = el("div", { className: "region-banner trail-sign" });
    const showLocalHint = statusText(trailSign);
    regionBanner.after(trailSign);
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

    const bondVisit = mountBondVisit(root);
    const valleyHub = mountValleyHub(root, options.wardrobeView);

    const mapDialog = root.querySelector<HTMLDialogElement>("#valley-map")!;
    const mapDistricts = root.querySelector<HTMLElement>("#map-districts")!;
    const map = mountDialog(mapDialog, {
        openButton: root.querySelector<HTMLButtonElement>("#open-map")!,
        closeButton: root.querySelector<HTMLButtonElement>("#close-map")!,
    });
    // These identities invalidate the HUD when a snapshot-dependent dialog opens or closes.
    const contextDialogs = [[1, map], [2, valleyHub], [4, bondVisit]] as const;

    setSelectOptions(decorSelect, DECOR_ITEMS.map((item) => `${item.name} (${item.price}c)`));
    const craftCharm = btn("Craft Honey Bell", () => {}, { disabled: true, title: CATCH_CHARMS[1].note });
    const crafts = root.querySelector<HTMLElement>("#tool-crafts")!;
    crafts.append(craftCharm);
    const companions = root.querySelector<HTMLElement>("#companions")!;
    const companionPanel = root.querySelector<HTMLDetailsElement>("#companion-panel")!;
    const companionTitle = companionPanel.querySelector("summary")!;
    const toolsPanel = root.querySelector<HTMLDetailsElement>("#tools-panel")!;
    const showPieces = buttonList(crafts, () => toolsPanel.querySelector("summary")!);
    const updateBoard = mountDeliveryBoard(root);
    const quest = mountStoryView(root.querySelector<HTMLDetailsElement>("#chapter")!, {
        openMap: map.open,
        openCompanions: () => setDisclosureOpen(companionPanel, true),
        openTools: () => setDisclosureOpen(toolsPanel, true),
        openTown: valleyHub.open,
        walkTo: options.onWalkTo,
    });
    const renderTraining = mountTraining(companions.querySelector<HTMLElement>("#companion-training")!, companionTitle);
    const onPing = (zone: number) => getClient()?.ping(zone);
    const updateCards = mountSpecimenCards(companions, onPing);
    const updateShinyOdds = mountShinyOdds(companions);
    const updateFieldActions = mountFieldActions({ seedSelect, gardenAction, forageAction, craftCharm });
    const newRewardFeed = () => createRewardFeed({
        awardCrowns: options.wardrobeView.awardCrowns, status: options.status,
        popup: options.onLootPopup,
    });
    let rewardFeed = newRewardFeed();

    let crops = 0;
    let lastTrainingResult: number | undefined;
    let soldCrops = 0;
    let fedCrops = 0;
    let updateMap: ReturnType<typeof mountValleyMap> | undefined;
    let getClient: () => FarmClient | undefined = () => undefined;

    let announcedSuperseded = false;
    return {
        fieldCrownsEl: fieldCrowns,
        harvestEl: harvest,
        context: () => contextDialogs.reduce((mask, [bit, dialog]) => dialog.isOpen() ? mask | bit : mask, 0),
        enterRoom(newChapter: boolean) {
            rewardFeed = newRewardFeed();
            valleyHub.enterRoom();
            renderTraining();
            updateCards();
            dishBoostLine.hidden = true;
            field.hidden = false;
            quest.enterRoom();
            setText(fieldCrowns, String(options.wardrobeView.getCrowns()));
            const touch = matchMedia("(pointer: coarse)").matches;
            const controls = touch
                ? "Tap a tile or use the arrows · Run · Interact"
                : "WASD/arrows walk · Shift run · Enter dialog · E interact · ? shortcuts";
            options.status(newChapter
                ? (touch ? "Tap Quest to find Iona. Tap a tile or an arrow to walk." : "Open Quest (Q) to find Iona. Walk with WASD or the arrow keys.")
                : controls);
            if (newChapter) placeName.focus({ preventScroll: true });
        },
        bindClient(activeClient: () => FarmClient | undefined) {
            getClient = activeClient;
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
                options.status(`Companion loved the treat! (+20 XP · #${fedCrops})`);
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
                options.status(`Placed ${item.name} on the farm!`);
                getClient()?.placeDecor(idx);
            };
        },
        update(snapshot: FarmSnapshot, client: FarmClient, walkFeedback: string): Tile | undefined {
            if (snapshot.superseded && !announcedSuperseded) {
                announcedSuperseded = true;
                options.status("Another host reopened this farm, so this room no longer saves. Choose Continue again to play on the saved farm.");
            }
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

            if (map.isOpen()) {
                if (updateMap) updateMap(snapshot);
                else updateMap = mountValleyMap(mapDistricts, snapshot, {
                    onTravel: (zone) => { options.onWalkTo(); getClient()?.travel(zone); },
                    onWalkTo: (pos) => options.onWalkTo(pos),
                    onPing,
                    onClose: map.close,
                });
            }

            const nearbyShop = own && snapshot.training.result !== Result.Active
                ? (snapshot.zone === Zone.Farm ? HOME_WARDROBE : valleyShopNear(own, snapshot.market, snapshot.atmosphere.phase)) : -1;
            bondVisit.update(snapshot, client, nearbyShop);
            mirror.hidden = nearbyShop !== HOME_WARDROBE;
            visitShop.hidden = nearbyShop < 0;
            if (nearbyShop >= 0) {
                setText(visitShop, nearbyShop === HOME_WARDROBE ? "Wardrobe" : `Visit ${styleShops[nearbyShop]!.name}`);
                const visit = (opener: HTMLButtonElement) => options.wardrobeView.openStyleShop(opener, nearbyShop,
                    own!.appearance, fittedWardrobe(own!.appearance, readWardrobe(own!)), outfit => client.restyle(nearbyShop, outfit), opener === mirror);
                visitShop.onclick = () => visit(visitShop);
                mirror.onclick = () => visit(mirror);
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
            announceWalk(walkFeedback);
            const access = valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster);
            const mark = !onTrail && snapshot.showcase;
            const piece = mark && decodeDecor(snapshot.decor[mark.slot]!);
            showLocalHint(mark && piece ? `${characters[mark.appearance]!.name} wants to show you the ${piece.name}.`
                : own ? trailheadHint(own, access) : "");
            explore.hidden = landmark === -1;
            if (landmark >= 0) setText(explore, `Inspect ${regionLandmarks[landmark]!.name}`);
            if (inventory.value !== String(snapshot.crops)) inventory.value = String(snapshot.crops);

            rewardFeed(snapshot);
            crops = snapshot.crops;
            updateFieldActions(snapshot, client, onTrail);
            decorSelect.hidden = onTrail;
            placeDecor.hidden = onTrail;
            showPieces(onTrail ? [] : snapshot.decor.flatMap((word, slot) => {
                const item = decodeDecor(word);
                return item ? [{
                    key: slot, label: `Show off ${item.name} · ${item.tile.join(", ")}`,
                    onClick: () => client.showDecor(slot, word),
                }] : [];
            }));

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
            updateBoard(snapshot, client, own);
            const marker = quest.update(snapshot, client, own, { area, path: topPath, townCount, partnerName, wild });

            const nearby = own ? nearbyArena(own) : undefined;
            const arena = nearby?.rule === "legendary" && !access[nearby.gate] ? undefined : nearby;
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
            updateCards(snapshot);
            updateShinyOdds(snapshot);
            companionPanel.hidden = false;
            setText(companionTitle, snapshot.training.result === Result.Active ? "Practice" : arena?.name ?? (wild >= 0 ? "Wild creature" : "Companions"));
            if (snapshot.training.result !== Result.Idle && snapshot.training.result !== lastTrainingResult) {
                setDisclosureOpen(companionPanel, true, { focusSummary: false });
            }
            lastTrainingResult = snapshot.training.result;

            return marker;
        },
    };
}
