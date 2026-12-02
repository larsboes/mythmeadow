import { dishCookingEffect, dishCount, dishEffect, dishServingCrowns, DISHES } from "../../domain/dishes";
import { TOWN_BUILDINGS, VALLEY_NPCS } from "../../domain/map";
import { activeWorldEvents, dominantPathName, TICKS_PER_SECOND, valleyRank, WORLD_EVENT_THRESHOLD } from "../../domain/valley-events";
import { Result } from "../../domain/progression";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { POUCH_CAP } from "../../domain/valley-items";
import { eventsFor, willowVisits } from "../../domain/willowbank-visits";
import { playChime } from "../audio";
import { btn, el } from "../ui/dom";
import { bindModal } from "../ui/modal";
import { listRow } from "../ui/list-row";
import { renderFieldGuide, type FieldGuideSnapshot } from "./field-guide-view";

type HubSnapshot = FieldGuideSnapshot & Pick<FarmSnapshot, "dishBag" | "town" | "stats" | "bonds" | "training">;

function renderValleyHub(
    snapshot: HubSnapshot,
    crowns: number,
    atmoIdx: number,
    elements: {
        summary: HTMLElement;
        workshop: HTMLElement;
        dex: HTMLElement;
        bonds: HTMLElement;
        town: HTMLElement;
        kitchen: HTMLElement;
        secret: HTMLElement;
    },
    actions: {
        craftCharm: (tier: number) => void;
        giftNpc: (idx: number) => void;
        choosePartner: (idx: number) => void;
        buildTown: (idx: number, price: number) => void;
        cook: (recipeIdx: number) => void;
        serveDish: (index: number) => void;
    },
) {
    const rankLevel = valleyRank(snapshot.stats.rankXp);
    const topPath = dominantPathName(snapshot.stats);

    const worldEvents = activeWorldEvents(snapshot.stats);
    const eventNote = worldEvents.length
        ? ` · Active Events: ${worldEvents.map(({ title, bonus, perk }) => `${title} (+${bonus} ${perk})`).join(", ")}`
        : ` · Reach ${WORLD_EVENT_THRESHOLD} in a path to start its Valley World Event`;
    const dishes = DISHES.reduce((total, _, index) => total + dishCount(snapshot.dishBag, index), 0);
    elements.summary.textContent =
        `Valley Rank ${rankLevel} (${snapshot.stats.rankXp} XP) · Dominant Path: ${topPath} · ` +
        `Steward ${snapshot.stats.steward} · Tactician ${snapshot.stats.tactician} · Explorer ${snapshot.stats.explorer} · Patron ${snapshot.stats.patron} · Dishes: ${dishes}${eventNote}`;

    renderFieldGuide(snapshot, { workshop: elements.workshop, dex: elements.dex }, { craftCharm: actions.craftCharm });

    const bondVals = [snapshot.bonds.iona, snapshot.bonds.ellis, snapshot.bonds.vera, snapshot.bonds.coop];
    elements.bonds.replaceChildren(...VALLEY_NPCS.map((npc, idx) => {
        const score = bondVals[idx] ?? 0;
        const tier = score >= 90 ? "Partner" : score >= 60 ? "Confidant" : score >= 30 ? "Friend" : "Acquaintance";
        const rowActions = [
            btn("Gift crop", () => {
                void playChime("soft");
                actions.giftNpc(idx);
            }, { disabled: snapshot.crops <= 0 || score >= 100 }),
        ];
        if (score >= 60 && snapshot.bonds.partner !== idx + 1) {
            rowActions.push(btn("Partner", () => {
                void playChime("fanfare");
                actions.choosePartner(idx);
            }));
        }
        const shop = willowVisits.findIndex(({ npc: id }) => id === npc.id);
        const memories = eventsFor(shop).filter(({ id }) => snapshot.bonds.notes & (1 << id));
        if (memories.length) {
            rowActions.push(btn(`Memories (${memories.length})`, () => {
                elements.secret.replaceChildren(el("h3", { text: `With ${npc.name}` }), ...memories.map((entry) =>
                    el("p", {}, el("strong", { text: "title" in entry ? entry.title : DISHES[entry.dish]!.name }), ` — ${entry.line}`)));
                elements.secret.scrollIntoView({ block: "start" });
            }));
        } else if (shop < 0 && (score >= 60 || atmoIdx >= 2)) {
            rowActions.push(btn("Secret scene", () => {
                void playChime("fanfare");
                elements.secret.textContent = `${npc.name}: "${npc.secretLine}"`;
            }));
        }
        return listRow(
            `${npc.name} (${npc.role}) · ${tier} (${score}/100)${snapshot.bonds.partner === idx + 1 ? " ★ Partner" : ""}`,
            rowActions,
        );
    }));

    elements.town.replaceChildren(...TOWN_BUILDINGS.map((b, idx) => {
        const built = Boolean(snapshot.town[b.id]);
        const costText = b.wood > 0 ? `${b.price}c + ${b.wood}w` : `${b.price}c`;
        const canAfford = crowns >= b.price && snapshot.wood >= b.wood;
        return listRow(
            `${b.name} — ${b.perk}`,
            [btn(built ? "Built ✓" : `Build (${costText})`, () => {
                if (!canAfford) return;
                void playChime("buy");
                actions.buildTown(idx, b.price);
            }, { disabled: built || !canAfford })],
            "muted",
        );
    }));

    const battling = snapshot.training.result === Result.Active;
    elements.kitchen.replaceChildren(...DISHES.map((dish, idx) => {
        const count = dishCount(snapshot.dishBag, idx);
        const rowActions = [
            btn(`Cook (${dish.crops} crop)`, () => {
                void playChime("soft");
                actions.cook(idx);
            }, { disabled: battling || snapshot.crops < dish.crops || count >= POUCH_CAP }),
        ];
        if (count > 0) {
            const payout = dishServingCrowns(dish, snapshot.town.bistro);
            const reward = payout ? ` (+${payout}c)` : "";
            rowActions.push(btn(`Serve ${dish.name}${reward}`, () => {
                void playChime("reward");
                actions.serveDish(idx);
            }, { disabled: battling }));
        }
        const cooking = dishCookingEffect(dish);
        const serving = `Serve: ${dishEffect(dish)} for ${dish.duration / TICKS_PER_SECOND}s`;
        return listRow(`${dish.name} ×${count} — ${serving}${cooking ? ` · Cook: ${cooking}` : ""}`, rowActions, "warm");
    }));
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
    const modal = bindModal(dialog, {
        openButton: root.querySelector<HTMLButtonElement>("#open-valley-hub")!,
        closeButton: root.querySelector<HTMLButtonElement>("#close-valley-hub")!,
    });
    let key = "";
    return {
        dialog,
        open: modal.open,
        enterRoom() { key = ""; },
        update(snapshot: FarmSnapshot, client: FarmClient) {
            if (!dialog.open) return;
            const crowns = wallet.getCrowns();
            const next = JSON.stringify([snapshot.crops, snapshot.dishBag, snapshot.wood, snapshot.seedBag, snapshot.seedBagExtra,
                snapshot.charmBag, snapshot.pickups, snapshot.training.roster, snapshot.training.result,
                snapshot.stats, snapshot.bonds, snapshot.town, crowns,
                snapshot.atmosphere.phase]);
            if (next === key) return;
            key = next;
            renderValleyHub(snapshot, crowns, snapshot.atmosphere.phase, elements, {
                craftCharm: (tier) => client.craftCharm(tier),
                giftNpc: (idx) => client.giftNpc(idx),
                choosePartner: (idx) => client.choosePartner(idx),
                buildTown: (idx, price) => {
                    wallet.spendCrowns(price);
                    client.buildTown(idx);
                },
                cook: (recipeIdx) => client.cook(recipeIdx),
                serveDish: (index) => client.serveDish(index),
            });
        },
    };
}
