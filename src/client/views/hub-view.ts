import { dishCookingEffect, dishCount, dishEffect, dishServingCrowns, DISHES } from "../../domain/dishes";
import { VALLEY_NPCS } from "../../domain/map";
import { activeWorldEvents, dominantPathName, TICKS_PER_SECOND, valleyRank, WORLD_EVENT_THRESHOLD } from "../../domain/valley-events";
import { Result } from "../../domain/progression";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { POUCH_CAP } from "../../domain/valley-items";
import { eventsFor, willowVisits } from "../../domain/willowbank-visits";
import { playChime } from "../audio";
import { el, setText } from "../ui/dom";
import type { ButtonItem } from "../ui/keyed-list";
import { rowList } from "../ui/list-row";
import { mountDialog } from "../ui/modal";
import { mountFieldGuide, type FieldGuideSnapshot } from "./field-guide-view";
import { townRows, type TownActions, type TownSnapshot } from "./town-rows";

type HubSnapshot = FieldGuideSnapshot & TownSnapshot & Pick<FarmSnapshot, "dishBag" | "stats" | "bonds" | "training">;

type HubActions = TownActions & {
    craftCharm: (tier: number) => void;
    giftNpc: (idx: number) => void;
    choosePartner: (idx: number) => void;
    cook: (recipeIdx: number) => void;
    serveDish: (index: number) => void;
};

function mountHubLists(elements: Record<"summary" | "workshop" | "dex" | "bonds" | "town" | "kitchen" | "secret", HTMLElement>, close: HTMLElement) {
    const fallback = () => close;
    const updateFieldGuide = mountFieldGuide(elements, fallback);
    const updateBonds = rowList(elements.bonds, fallback);
    const updateTown = rowList(elements.town, fallback);
    const updateKitchen = rowList(elements.kitchen, fallback);
    let displayedMemories = "";

    return (snapshot: HubSnapshot, crowns: number, atmoIdx: number, actions: HubActions) => {
        const rankLevel = valleyRank(snapshot.stats.rankXp);
        const topPath = dominantPathName(snapshot.stats);

        const worldEvents = activeWorldEvents(snapshot.stats);
        const eventNote = worldEvents.length
            ? `Active events: ${worldEvents.map(({ title, bonus, perk }) => `${title} (+${bonus} ${perk})`).join(", ")}`
            : `Reach ${WORLD_EVENT_THRESHOLD} in a path to start its Valley World Event.`;
        const dishes = DISHES.reduce((total, _, index) => total + dishCount(snapshot.dishBag, index), 0);
        const { steward, tactician, explorer, patron, rankXp } = snapshot.stats;
        const stats: readonly [string, string | number][] = [
            ["Valley Rank", `${rankLevel} · ${rankXp} XP`], ["Path", topPath], ["Steward", steward],
            ["Tactician", tactician], ["Explorer", explorer], ["Patron", patron], ["Dishes", dishes],
        ];
        const summaryKey = JSON.stringify([stats, eventNote]);
        if (elements.summary.dataset.key !== summaryKey) {
            elements.summary.dataset.key = summaryKey;
            elements.summary.replaceChildren(
                el("span", { className: "hub-stats" }, ...stats.map(([name, value]) =>
                    el("span", { className: "hub-stat" }, el("small", { text: name }), el("strong", { text: String(value) })))),
                el("span", { className: "hub-event", text: eventNote }));
        }

        updateFieldGuide(snapshot, actions.craftCharm);

        const bondVals = [snapshot.bonds.iona, snapshot.bonds.ellis, snapshot.bonds.vera, snapshot.bonds.coop];
        updateBonds(VALLEY_NPCS.map((npc, idx) => {
            const score = bondVals[idx] ?? 0;
            const tier = score >= 90 ? "Partner" : score >= 60 ? "Confidant" : score >= 30 ? "Friend" : "Acquaintance";
            const rowActions: ButtonItem[] = [{
                key: "gift", label: "Gift crop", disabled: snapshot.crops <= 0 || score >= 100,
                onClick: () => { void playChime("soft"); actions.giftNpc(idx); },
            }];
            if (score >= 60 && snapshot.bonds.partner !== idx + 1) {
                rowActions.push({ key: "partner", label: "Partner",
                    onClick: () => { void playChime("fanfare"); actions.choosePartner(idx); } });
            }
            const shop = willowVisits.findIndex(({ npc: id }) => id === npc.id);
            const memories = eventsFor(shop).filter(({ id }) => snapshot.bonds.notes & (1 << id));
            if (memories.length) {
                rowActions.push({ key: "memories", label: `Memories (${memories.length})`, onClick: () => {
                    const key = memories.map(({ id }) => id).join(",");
                    if (displayedMemories !== key) {
                        displayedMemories = key;
                        elements.secret.replaceChildren(el("h3", { text: `With ${npc.name}` }), ...memories.map((entry) =>
                            el("p", {}, el("strong", { text: "title" in entry ? entry.title : DISHES[entry.dish]!.name }), ` — ${entry.line}`)));
                    }
                    elements.secret.scrollIntoView({ block: "start" });
                } });
            } else if (shop < 0 && (score >= 60 || atmoIdx >= 2)) {
                rowActions.push({ key: "secret", label: "Secret scene", onClick: () => {
                    void playChime("fanfare");
                    displayedMemories = "";
                    setText(elements.secret, `${npc.name}: "${npc.secretLine}"`);
                } });
            }
            return {
                key: npc.id, actions: rowActions, label: npc.name,
                tags: [npc.role, tier, ...snapshot.bonds.partner === idx + 1 ? ["★ Partner"] : []],
                progress: { value: score, max: 100, label: `Bond ${score}/100` },
            };
        }));

        updateTown(townRows(snapshot, crowns, actions));

        const battling = snapshot.training.result === Result.Active;
        updateKitchen(DISHES.map((dish, idx) => {
            const count = dishCount(snapshot.dishBag, idx);
            const rowActions: ButtonItem[] = [{
                key: "cook", label: `Cook (${dish.crops} crop)`, disabled: battling || snapshot.crops < dish.crops || count >= POUCH_CAP,
                onClick: () => { void playChime("soft"); actions.cook(idx); },
            }];
            if (count > 0) {
                const payout = dishServingCrowns(dish, snapshot.town.bistro);
                const reward = payout ? ` (+${payout}c)` : "";
                rowActions.push({ key: "serve", label: `Serve ${dish.name}${reward}`, disabled: battling,
                    onClick: () => { void playChime("reward"); actions.serveDish(idx); } });
            }
            const cooking = dishCookingEffect(dish);
            const serving = `Serve: ${dishEffect(dish)} for ${dish.duration / TICKS_PER_SECOND}s`;
            return { key: idx, label: `${dish.name} ×${count}`, detail: `${serving}${cooking ? ` · Cook: ${cooking}` : ""}`, actions: rowActions, tone: "warm" };
        }));
    };
}

type CrownWallet = {
    getCrowns: () => number;
    spendCrowns: (amount: number) => boolean;
};

/** Bind the Valley Hub dialog under `root`. It re-renders only while open and only when its inputs change. */
export function mountValleyHub(root: HTMLElement, wallet: CrownWallet) {
    const dialog = root.querySelector<HTMLDialogElement>("#valley-hub")!;
    const part = (id: string) => root.querySelector<HTMLElement>(`#hub-${id}`)!;
    const elements = {
        summary: part("path-summary"), workshop: part("workshop"), dex: part("dex"),
        bonds: part("bonds"), town: part("town"), kitchen: part("kitchen"), secret: part("secret"),
    };
    const closeButton = root.querySelector<HTMLButtonElement>("#close-valley-hub")!;
    const updateLists = mountHubLists(elements, closeButton);
    const modal = mountDialog(dialog, {
        openButton: root.querySelector<HTMLButtonElement>("#open-valley-hub")!, closeButton,
    });
    let key = "";
    return {
        isOpen: modal.isOpen,
        open: modal.open,
        enterRoom() { key = ""; },
        update(snapshot: FarmSnapshot, client: FarmClient) {
            if (!modal.isOpen()) return;
            const crowns = wallet.getCrowns();
            const next = JSON.stringify([snapshot.crops, snapshot.dishBag, snapshot.wood, snapshot.seedBag, snapshot.seedBagExtra,
                snapshot.charmBag, snapshot.pickups, snapshot.training.roster, snapshot.training.result,
                snapshot.stats, snapshot.bonds, snapshot.town, snapshot.moveInProposer, snapshot.ownSlot, crowns,
                snapshot.atmosphere.phase]);
            if (next === key) return;
            key = next;
            updateLists(snapshot, crowns, snapshot.atmosphere.phase, {
                craftCharm: (tier) => client.craftCharm(tier),
                giftNpc: (idx) => client.giftNpc(idx),
                choosePartner: (idx) => client.choosePartner(idx),
                buildTown: (idx, price) => {
                    wallet.spendCrowns(price);
                    client.buildTown(idx);
                },
                proposeMoveIn: (idx) => client.buildTown(idx),
                declineMoveIn: () => client.declineMoveIn(),
                cook: (recipeIdx) => client.cook(recipeIdx),
                serveDish: (index) => client.serveDish(index),
            });
        },
    };
}
