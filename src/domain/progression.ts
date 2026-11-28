import { boostedCatchOdds, boostedTrainingXp, type ActiveDishBoost } from "./dishes";
import { venueForMode } from "./district-arenas";
import { type Tile, Zone } from "./map";
import type { ValleyTime, ValleyWeather } from "./valley-events";

export const species = [
    { name: "Mosskip", evolved: "Mossguard", key: "mosskip", signature: "restore", move: "Moss Hop", tactic: "Spore Mist", rank: 1, affinity: "Meadow",
        technique: "Strike and restore 3 stamina.", tacticNote: "Soak/daze rival (-2 attack).", zone: Zone.Willowbank, tile: [5, 2] as Tile },
    { name: "Glowmoth", evolved: "Solmoth", key: "glowmoth", signature: "guard", move: "Lantern Flash", tactic: "Dazzle Dust", rank: 2, affinity: "Light",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Daze rival (halves lunges).", zone: Zone.LanternReach, tile: [6, 3] as Tile },
    { name: "Cindernewt", evolved: "Blazenewt", key: "cindernewt", signature: "power", move: "Cinder Skim", tactic: "Ember Coat", rank: 3, affinity: "Ember",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Burn (3 dmg/turn).", zone: Zone.LanternReach, tile: [14, 11] as Tile },
    { name: "Dewfin", evolved: "Tidefin", key: "dewfin", signature: "restore", move: "Creek Surge", tactic: "River Veil", rank: 1, affinity: "Water",
        technique: "Strike and restore 3 stamina.", tacticNote: "Inflict Soak (-2 attack).", zone: Zone.Willowbank, tile: [10, 9] as Tile },
    { name: "Bramblefox", evolved: "Thornfox", key: "bramblefox", signature: "power", move: "Briar Dash", tactic: "Thorn Snare", rank: 3, affinity: "Meadow",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Soak (-2 attack).", zone: Zone.Mistwood, tile: [4, 4] as Tile },
    { name: "Starowl", evolved: "Astralowl", key: "starowl", signature: "guard", move: "Moonbeam", tactic: "Night Shade", rank: 4, affinity: "Dusk",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Daze rival (halves lunges).", zone: Zone.Mistwood, tile: [11, 10] as Tile },
] as const;

export const TrainingAction = {
    Befriend: 17, Challenge: 18, Strike: 19, Brace: 20, Signature: 21, Leave: 22, Switch: 23,
    Tactic: 34, Snack: 35, Arena: 36, Catch: 41, DistrictArena: 52, CatchCharm: 54,
} as const;
export const Result = { Idle: 0, Active: 1, Won: 2, Lost: 3 } as const;
const thresholds = [0, 10, 24, 42, 64, 92, 126, 166];

/** The most XP a training reward can grant up to. */
export const TRAINING_XP_CAP = thresholds.at(-1)!;

export type Training = {
    owned: number; earned: number; partner: number;
    mossXp: number; glowXp: number; cinderXp: number; dewXp: number; foxXp: number; owlXp: number;
    opponent: number; result: number; stamina: number; rivalStamina: number;
    turn: number; focus: number; signatureUsed: number; lastDamage: number; lastReply: number; rewardXp: number;
    rivalStatus: number; arenaMode: number; catchTries: number; caughtTotal: number;
};

export const trainingDefaults: Training = {
    owned: 0, earned: 0, partner: 0,
    mossXp: 0, glowXp: 0, cinderXp: 0, dewXp: 0, foxXp: 0, owlXp: 0,
    opponent: 0, result: 0, stamina: 0, rivalStamina: 0,
    turn: 0, focus: 0, signatureUsed: 0, lastDamage: 0, lastReply: 0, rewardXp: 0,
    rivalStatus: 0, arenaMode: 0, catchTries: 0, caughtTotal: 0,
};

export const xpFields = ["mossXp", "glowXp", "cinderXp", "dewXp", "foxXp", "owlXp"] as const;

export function companionName(index: number, level: number) {
    const entry = species[index] ?? species[0];
    return level >= 4 ? entry.evolved : entry.name;
}

export type Affinity = (typeof species)[number]["affinity"];

/**
 * Damage multipliers by attacker, then defender. Meadow, Water, and Ember form a triangle with a
 * penalty against the stronger side; Light and Dusk are strong against each other, with no penalty.
 */
const affinityChart: Readonly<Record<Affinity, Partial<Record<Affinity, number>>>> = {
    Meadow: { Water: 1.5, Ember: 0.75 },
    Water: { Ember: 1.5, Meadow: 0.75 },
    Ember: { Meadow: 1.5, Water: 0.75 },
    Light: { Dusk: 1.5 },
    Dusk: { Light: 1.5 },
};

export function typeMultiplier(attacker: Affinity, defender: Affinity): number {
    return affinityChart[attacker][defender] ?? 1;
}

/** The rival status a Tactic inflicts: 1 Burn, 2 Soak, 3 Daze. */
const tacticStatus: Readonly<Record<Affinity, number>> = { Meadow: 2, Water: 2, Ember: 1, Light: 3, Dusk: 3 };

export function xpFor(state: Training, partner = state.partner) {
    return state[xpFields[partner] ?? "mossXp"];
}

export function levelFor(xp: number) {
    return thresholds.filter((threshold) => xp >= threshold).length;
}

export function nextLevelXp(xp: number) {
    return thresholds[levelFor(xp)];
}

export type BonusWildSpawn = {
    readonly speciesIndex: number;
    readonly zone: number;
    readonly tile: Tile;
    readonly weather?: readonly ValleyWeather[];
    readonly times?: readonly ValleyTime[];
};

/** Weather- and time-driven wild creature sightings in tall grass across outer districts. */
export const EXTRA_WILD_SPAWNS: readonly BonusWildSpawn[] = [
    { speciesIndex: 3, zone: Zone.CloverHollow, tile: [11, 13], weather: ["rain"] },
    { speciesIndex: 1, zone: Zone.Willowbank, tile: [18, 12], times: ["dusk", "starlight"] },
    { speciesIndex: 2, zone: Zone.SuncrestRidge, tile: [13, 10], times: ["day", "golden"] },
    { speciesIndex: 5, zone: Zone.FrostpeakPass, tile: [13, 6], times: ["dusk", "starlight"] },
    { speciesIndex: 4, zone: Zone.BriarwoodVale, tile: [10, 12] },
    { speciesIndex: 0, zone: Zone.OrchardUplands, tile: [14, 10], weather: ["petals", "clear"] },
];

function spawnActive(spawn: BonusWildSpawn, zone: number, weather?: ValleyWeather, time?: ValleyTime) {
    if (spawn.zone !== zone) return false;
    if (spawn.weather && (!weather || !spawn.weather.includes(weather))) return false;
    return !spawn.times || (time !== undefined && spawn.times.includes(time));
}

export function activeWildSpawns(zone: number, weather?: ValleyWeather, time?: ValleyTime) {
    const active: { speciesIndex: number; tile: Tile }[] = [];
    species.forEach((entry, index) => {
        if (entry.zone === zone) active.push({ speciesIndex: index, tile: entry.tile });
    });
    for (const spawn of EXTRA_WILD_SPAWNS) {
        if (!spawnActive(spawn, zone, weather, time)) continue;
        active.push({ speciesIndex: spawn.speciesIndex, tile: spawn.tile });
    }
    return active;
}

export function wildNear(zone: number, x: number, z: number, weather?: ValleyWeather, time?: ValleyTime) {
    const base = species.findIndex((entry) => entry.zone === zone &&
        Math.abs(x - entry.tile[0]) + Math.abs(z - entry.tile[1]) <= 1);
    if (base >= 0) return base;
    for (const spawn of EXTRA_WILD_SPAWNS) {
        if (!spawnActive(spawn, zone, weather, time)) continue;
        if (Math.abs(x - spawn.tile[0]) + Math.abs(z - spawn.tile[1]) <= 1) return spawn.speciesIndex;
    }
    return -1;
}

export function rivalWillCharge(state: Pick<Training, "turn" | "arenaMode">) {
    return venueForMode(state.arenaMode)?.rule === "signal" ? state.turn % 2 === 1 : state.turn % 3 === 2;
}

export function partnerCapacity(level: number) {
    return 18 + (level - 1) * 4 + (level >= 4 ? 4 : 0);
}

export function rivalCapacity(rank: number, arenaLevel = 0) {
    return arenaLevel > 0 ? 18 + arenaLevel * 5 : 13 + rank * 4;
}

export function catchOdds(state: Training): number {
    const opponent = species[state.opponent] ?? species[0];
    const partner = species[state.partner] ?? species[0];
    const level = levelFor(xpFor(state));
    const maxHp = rivalCapacity(opponent.rank, state.arenaMode ? level : 0);
    const hpFactor = Math.max(0, 1 - state.rivalStamina / Math.max(1, maxHp));
    const base = Math.max(10, 32 - opponent.rank * 5);
    const statusBonus = state.rivalStatus > 0 ? 22 : 0;
    const typeBonus = typeMultiplier(partner.affinity, opponent.affinity) > 1 || state.focus ? 15 : 0;
    const tameProgress = state.catchTries * 16;
    return Math.min(100, Math.round(base + hpFactor * 45 + statusBonus + typeBonus + tameProgress));
}

function rewardedXp(current: number, gain: number, boost?: ActiveDishBoost) {
    return Math.min(TRAINING_XP_CAP, current + boostedTrainingXp(gain, boost));
}

export function applyTraining(
    state: Training, action: number, rival: number, target?: number, charmBonus = 0, boost?: ActiveDishBoost,
): Training | undefined {
    if (action === TrainingAction.Switch) {
        if (target === undefined || !(state.owned & (1 << target)) || target === state.partner) return;
        const nextLevel = levelFor(xpFor(state, target));
        if (state.result !== Result.Active) return { ...state, partner: target };
        const opponent = species[state.opponent]!;
        const nextPartner = species[target]!;
        const counterAdvantage = typeMultiplier(nextPartner.affinity, opponent.affinity) > 1;
        return {
            ...state,
            partner: target,
            stamina: Math.min(partnerCapacity(nextLevel), state.stamina + (counterAdvantage ? 3 : 0)),
            focus: counterAdvantage ? 1 : 0,
        };
    }
    if (action === TrainingAction.Leave) {
        if (state.result === Result.Idle) return;
        return { ...state, result: Result.Idle, rivalStatus: 0, arenaMode: 0, catchTries: 0 };
    }
    const venue = action === TrainingAction.DistrictArena ? venueForMode(target ?? 0) : undefined;
    if (action === TrainingAction.DistrictArena && !venue) return;
    if (action === TrainingAction.Befriend || action === TrainingAction.Challenge || action === TrainingAction.Arena || venue) {
        if (state.result !== Result.Idle) return;
        const isArena = Boolean(venue) || action === TrainingAction.Arena;
        if (!isArena && rival < 0) return;
        const opponentIdx = venue?.opponent ?? (isArena ? (target ?? 5) % species.length : rival);
        const match = species[opponentIdx]!;
        const bit = 1 << opponentIdx;
        if (action === TrainingAction.Befriend) {
            if ((state.owned & bit) || (state.owned !== 0 && !(state.earned & bit))) return;
            return { ...state, owned: state.owned | bit, partner: opponentIdx, caughtTotal: state.caughtTotal + 1 };
        }
        if (!state.owned) return;
        const pLevel = levelFor(xpFor(state));
        return {
            ...state, opponent: opponentIdx, result: Result.Active, turn: 0, focus: 0,
            signatureUsed: 0, lastDamage: 0, lastReply: 0, rewardXp: 0,
            rivalStatus: 0, arenaMode: venue?.mode ?? Number(isArena), catchTries: 0,
            stamina: partnerCapacity(pLevel),
            rivalStamina: rivalCapacity(match.rank, isArena ? pLevel : 0),
        };
    }
    if (state.result !== Result.Active) return;
    if (action === TrainingAction.Catch) {
        if (state.arenaMode) return;
        const odds = boostedCatchOdds(catchOdds(state), boost, charmBonus);
        const roll = (state.turn * 37 + state.stamina * 13 + state.rivalStamina * 7 + state.catchTries * 29) % 100;
        if (roll < odds) {
            const xp = xpFor(state);
            const opponent = species[state.opponent]!;
            const nextXp = rewardedXp(xp, 6 + opponent.rank * 4, boost);
            return {
                ...state,
                owned: state.owned | (1 << state.opponent),
                earned: state.earned | (1 << state.opponent),
                caughtTotal: state.caughtTotal + 1,
                result: Result.Won,
                lastDamage: 0,
                lastReply: 0,
                rewardXp: nextXp - xp,
                [xpFields[state.partner]!]: nextXp,
            };
        }
        // Failed throw increases taming progress and rival still takes a turn
        const opponent = species[state.opponent]!;
        let reply = rivalWillCharge(state) ? 7 + opponent.rank : 3 + opponent.rank;
        if (state.rivalStatus === 2) reply = Math.max(1, reply - 2);
        const stamina = Math.max(0, state.stamina - reply);
        if (stamina === 0) {
            const xp = xpFor(state);
            const insightXp = rewardedXp(xp, 5, boost);
            return { ...state, catchTries: state.catchTries + 1, lastReply: reply, stamina: 0, result: Result.Lost, rewardXp: insightXp - xp, [xpFields[state.partner]!]: insightXp };
        }
        return { ...state, catchTries: state.catchTries + 1, turn: state.turn + 1, lastDamage: 0, lastReply: reply, stamina };
    }
    if (action !== TrainingAction.Strike && action !== TrainingAction.Brace &&
        action !== TrainingAction.Signature && action !== TrainingAction.Tactic &&
        action !== TrainingAction.Snack) return;

    const opponent = species[state.opponent]!;
    const activePartner = species[state.partner]!;
    const xp = xpFor(state);
    const level = levelFor(xp);
    const brace = action === TrainingAction.Brace;
    const signature = action === TrainingAction.Signature;
    const tactic = action === TrainingAction.Tactic;
    const snack = action === TrainingAction.Snack;
    if (signature && (level < 2 || state.signatureUsed)) return;
    const rule = venueForMode(state.arenaMode)?.rule;
    const healing = snack ? 6 : (brace && rule === "breather") || (signature && activePartner.signature === "restore") ? 3 : 0;
    const strength = signature && activePartner.signature === "power" ? 3 : 0;
    const guard = signature && activePartner.signature === "guard";
    const evoBonus = level >= 4 ? 2 : 0;
    const rawDamage = brace || snack ? 0
        : tactic ? 3 + Math.floor(level / 2) + (rule === "bramble" ? 2 : 0)
        : (signature ? 8 : 5) + level + evoBonus + (state.focus ? 3 : 0) + strength;
    const mult = typeMultiplier(activePartner.affinity, opponent.affinity);
    const burnTick = state.rivalStatus === 1 ? 3 : 0;
    const damage = (brace || snack ? 0 : Math.max(1, Math.round(rawDamage * mult))) + burnTick;
    const nextStatus = tactic ? tacticStatus[activePartner.affinity] : state.rivalStatus;
    const rivalStamina = Math.max(0, state.rivalStamina - damage);
    const next = {
        ...state, rivalStamina, lastDamage: damage, turn: state.turn + 1, rivalStatus: nextStatus,
        stamina: Math.min(partnerCapacity(level), state.stamina + healing),
        focus: Number(brace || snack), signatureUsed: signature ? 1 : state.signatureUsed,
    };
    if (rivalStamina === 0) {
        const xpGain = state.arenaMode ? 14 + level * 2 : 6 + opponent.rank * 4;
        const nextXp = rewardedXp(xp, xpGain, boost);
        return {
            ...next, result: Result.Won, earned: state.earned | (1 << state.opponent), lastReply: 0,
            rewardXp: nextXp - xp,
            [xpFields[state.partner]!]: nextXp,
        };
    }
    const baseRank = state.arenaMode ? Math.max(opponent.rank, level) : opponent.rank;
    let reply = rivalWillCharge(state) ? 7 + baseRank : state.turn % 3 === 1 ? 2 : 3 + baseRank;
    if (nextStatus === 2) reply = Math.max(1, reply - 2);
    if (nextStatus === 3 && rivalWillCharge(state)) reply = Math.ceil(reply / 2);
    const lastReply = brace ? Math.ceil(reply / 3) : guard ? Math.ceil(reply / 2) : reply;
    const stamina = Math.max(0, next.stamina - lastReply);
    if (stamina === 0) {
        // Non-punishing defeat: keep insight XP and never lose Crowns or items!
        const insightXp = rewardedXp(xp, 5, boost);
        return { ...next, lastReply, stamina: 0, result: Result.Lost, rewardXp: insightXp - xp, [xpFields[state.partner]!]: insightXp };
    }
    return { ...next, lastReply, stamina, result: Result.Active };
}
