import { RECIPES, TOWN_BUILDINGS, VALLEY_NPCS } from "../../domain/map";
import { eventsFor, willowVisits } from "../../domain/willowbank-visits";
import { playChime } from "../audio";
import { btn, el } from "../ui/dom";
import { listRow } from "../ui/list-row";

type HubSnapshot = {
    crops: number;
    dishes: number;
    town: { bistro: number; atelier: number; greenhouse: number; pavilion: number };
    stats: { rankXp: number; steward: number; tactician: number; explorer: number; patron: number };
    bonds: { iona: number; ellis: number; vera: number; coop: number; partner: number; notes: number };
};

export function renderValleyHub(
    snapshot: HubSnapshot,
    crowns: number,
    atmoIdx: number,
    elements: {
        summary: HTMLElement;
        bonds: HTMLElement;
        town: HTMLElement;
        kitchen: HTMLElement;
        secret: HTMLElement;
    },
    actions: {
        giftNpc: (idx: number) => void;
        choosePartner: (idx: number) => void;
        buildTown: (idx: number, price: number) => void;
        cook: (recipeIdx: number) => void;
        serveDish: () => void;
    },
) {
    const rankLevel = 1 + Math.floor(snapshot.stats.rankXp / 40);
    const pathPairs = [
        ["Steward", snapshot.stats.steward],
        ["Tactician", snapshot.stats.tactician],
        ["Explorer", snapshot.stats.explorer],
        ["Patron", snapshot.stats.patron],
    ] as const;
    const topPath = pathPairs.reduce((best, cur) => cur[1] > best[1] ? cur : best, ["Balanced", 0] as readonly [string, number])[0];

    elements.summary.textContent =
        `Valley Rank ${rankLevel} (${snapshot.stats.rankXp} XP) · Dominant Path: ${topPath} · ` +
        `Steward ${snapshot.stats.steward} · Tactician ${snapshot.stats.tactician} · Explorer ${snapshot.stats.explorer} · Patron ${snapshot.stats.patron} · Dishes: ${snapshot.dishes}`;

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
                    el("p", {}, el("strong", { text: "title" in entry ? entry.title : "Moonberry Tart" }), ` — ${entry.line}`)));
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
        return listRow(
            `${b.name} — ${b.perk}`,
            [btn(built ? "Built ✓" : `Build (${b.price}c)`, () => {
                if (crowns < b.price) return;
                void playChime("buy");
                actions.buildTown(idx, b.price);
            }, { disabled: built || crowns < b.price })],
            "muted",
        );
    }));

    elements.kitchen.replaceChildren(...RECIPES.map((recipe, idx) => {
        const rowActions = [
            btn("Cook (1 crop)", () => {
                void playChime("soft");
                actions.cook(idx);
            }, { disabled: snapshot.crops <= 0 }),
        ];
        if (idx === 0 && snapshot.dishes > 0) {
            rowActions.push(btn(`Serve dish (+${snapshot.town.bistro ? 45 : 35}c)`, () => {
                void playChime("reward");
                actions.serveDish();
            }));
        }
        return listRow(`${recipe.name} — ${recipe.effect}`, rowActions, "warm");
    }));
}
