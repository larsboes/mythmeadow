import { characters } from "../../domain/characters";
import { TOWN_BUILDINGS } from "../../domain/map";
import type { FarmSnapshot } from "../../game/schema";
import { playChime } from "../audio";
import type { ButtonItem } from "../ui/keyed-list";

export type TownSnapshot = Pick<FarmSnapshot, "town" | "wood" | "ownSlot" | "moveInProposer" | "players">;
export type TownActions = {
    buildTown: (idx: number, price: number) => void;
    proposeMoveIn: (idx: number) => void;
    declineMoveIn: () => void;
};

const OWNER_SLOT = 0;

function proposerName(snapshot: TownSnapshot) {
    const player = snapshot.players.find(({ slot }) => slot === snapshot.moveInProposer);
    return characters[player?.appearance ?? -1]?.name ?? "A friend";
}

/**
 * Town building rows. A villager move-in is proposed by a guest and confirmed, and paid for, by
 * the farm owner in the first seat. The room enforces the same rule.
 */
export function townRows(snapshot: TownSnapshot, crowns: number, actions: TownActions) {
    return TOWN_BUILDINGS.map((b, idx) => {
        const built = Boolean(snapshot.town[b.id]);
        const costText = b.wood > 0 ? `${b.price}c + ${b.wood}w` : `${b.price}c`;
        const canAfford = crowns >= b.price && snapshot.wood >= b.wood;
        const build: ButtonItem = { key: "build", label: built ? "Built ✓" : `Build (${costText})`, disabled: built || !canAfford,
            onClick: () => { void playChime("buy"); actions.buildTown(idx, b.price); } };
        const row = { key: b.id, label: b.name, detail: b.perk, tone: "muted" as const, actions: [build] };
        if (!("moveIn" in b) || built) return row;
        const proposed = snapshot.moveInProposer >= 0;
        if (snapshot.ownSlot !== OWNER_SLOT) {
            return { ...row, actions: [{ key: "build", label: proposed ? "Proposed · the owner decides" : `Propose ${b.moveIn}'s move-in`,
                disabled: proposed, onClick: () => actions.proposeMoveIn(idx) }] };
        }
        if (!proposed) return row;
        return {
            ...row, detail: `${row.detail} ${proposerName(snapshot)} proposed ${b.moveIn}'s move-in.`,
            actions: [{ ...build, label: `Confirm (${costText})` },
                { key: "decline", label: "Decline", onClick: () => actions.declineMoveIn() }],
        };
    });
}
