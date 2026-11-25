import { type Tile, Zone } from "./map";

export const species = [
    { name: "Mosskip", key: "mosskip", move: "Moss Hop", rank: 1, affinity: "Meadow", technique: "Strike and restore 3 stamina.",
        zone: Zone.Willowbank, tile: [6, 2] as Tile },
    { name: "Glowmoth", key: "glowmoth", move: "Lantern Flash", rank: 2, affinity: "Light", technique: "Strike and blunt the rival’s reply.",
        zone: Zone.LanternReach, tile: [8, 3] as Tile },
    { name: "Cindernewt", key: "cindernewt", move: "Cinder Skim", rank: 3, affinity: "Ember", technique: "Strike for 3 extra damage.",
        zone: Zone.LanternReach, tile: [13, 10] as Tile },
] as const;

export const TrainingAction = { Befriend: 17, Challenge: 18, Strike: 19, Brace: 20, Signature: 21, Leave: 22, Switch: 23 } as const;
export const Result = { Idle: 0, Active: 1, Won: 2, Lost: 3 } as const;
const thresholds = [0, 10, 24, 42, 64];

export type Training = {
    owned: number; earned: number; partner: number; mossXp: number; glowXp: number; cinderXp: number;
    opponent: number; result: number; stamina: number; rivalStamina: number;
    turn: number; focus: number; signatureUsed: number; lastDamage: number; lastReply: number; rewardXp: number;
};

export const trainingDefaults: Training = {
    owned: 0, earned: 0, partner: 0, mossXp: 0, glowXp: 0, cinderXp: 0,
    opponent: 0, result: 0, stamina: 0, rivalStamina: 0, turn: 0, focus: 0,
    signatureUsed: 0, lastDamage: 0, lastReply: 0, rewardXp: 0,
};

const xpFields = ["mossXp", "glowXp", "cinderXp"] as const;

export function xpFor(state: Training, partner = state.partner) {
    return state[xpFields[partner] ?? "mossXp"];
}

export function levelFor(xp: number) {
    return thresholds.filter((threshold) => xp >= threshold).length;
}

export function nextLevelXp(xp: number) {
    return thresholds[levelFor(xp)];
}

export function wildNear(zone: number, x: number, z: number) {
    return species.findIndex((entry) => entry.zone === zone &&
        Math.abs(x - entry.tile[0]) + Math.abs(z - entry.tile[1]) <= 1);
}

export function rivalWillCharge(state: Training) {
    return state.turn % 3 === 2;
}

export function partnerCapacity(level: number) {
    return 18 + (level - 1) * 4;
}

export function rivalCapacity(rank: number) {
    return 13 + rank * 4;
}

export function applyTraining(state: Training, action: number, rival: number, target?: number): Training | undefined {
    if (action === TrainingAction.Switch) {
        if (state.result === Result.Active || target === undefined || !(state.owned & (1 << target))) return;
        return { ...state, partner: target };
    }
    if (action === TrainingAction.Leave) {
        if (state.result === Result.Idle) return;
        return { ...state, result: Result.Idle };
    }
    if (action === TrainingAction.Befriend || action === TrainingAction.Challenge) {
        if (state.result !== Result.Idle || rival < 0) return;
        const match = species[rival]!;
        const bit = 1 << rival;
        if (action === TrainingAction.Befriend) {
            if ((state.owned & bit) || (state.owned !== 0 && !(state.earned & bit))) return;
            return { ...state, owned: state.owned | bit, partner: rival };
        }
        if (!state.owned) return;
        return {
            ...state, opponent: rival, result: Result.Active, turn: 0, focus: 0,
            signatureUsed: 0, lastDamage: 0, lastReply: 0, rewardXp: 0,
            stamina: partnerCapacity(levelFor(xpFor(state))), rivalStamina: rivalCapacity(match.rank),
        };
    }
    if (state.result !== Result.Active) return;
    if (action !== TrainingAction.Strike && action !== TrainingAction.Brace &&
        action !== TrainingAction.Signature) return;

    const opponent = species[state.opponent]!;
    const xp = xpFor(state);
    const level = levelFor(xp);
    const brace = action === TrainingAction.Brace;
    const signature = action === TrainingAction.Signature;
    if (signature && (level < 2 || state.signatureUsed)) return;
    const healing = signature && state.partner === 0 ? 3 : 0;
    const strength = signature && state.partner === 2 ? 3 : 0;
    const damage = brace ? 0 : (signature ? 8 : 5) + level + (state.focus ? 3 : 0) + strength;
    const rivalStamina = Math.max(0, state.rivalStamina - damage);
    const next = {
        ...state, rivalStamina, lastDamage: damage, turn: state.turn + 1,
        stamina: Math.min(partnerCapacity(level), state.stamina + healing),
        focus: Number(brace), signatureUsed: signature ? 1 : state.signatureUsed,
    };
    if (rivalStamina === 0) {
        const nextXp = Math.min(thresholds.at(-1)!, xp + 6 + opponent.rank * 4);
        return {
            ...next, result: Result.Won, earned: state.earned | (1 << state.opponent), lastReply: 0,
            rewardXp: nextXp - xp,
            [xpFields[state.partner]!]: nextXp,
        };
    }
    const reply = rivalWillCharge(state) ? 7 + opponent.rank : state.turn % 3 === 1 ? 2 : 3 + opponent.rank;
    const guard = signature && state.partner === 1;
    const lastReply = brace ? Math.ceil(reply / 3) : guard ? Math.ceil(reply / 2) : reply;
    const stamina = Math.max(0, next.stamina - lastReply);
    return { ...next, lastReply, stamina, result: stamina ? Result.Active : Result.Lost };
}
