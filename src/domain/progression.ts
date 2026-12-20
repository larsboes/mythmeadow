import {
    activeCreature, addCreature, emptyRoster, grantCreatureXp, hasSpecies, levelFor, ROSTER_CAP,
    switchCreature, type CreatureRoster,
} from "./creature-roster";
import { boostedCatchOdds, boostedTrainingXp, type ActiveDishBoost } from "./dishes";
import { venueForMode, weatherEdges } from "./district-arenas";
import { canClaimLegendary, emptyLegendaryProgress, isLegendarySpecies, legendaryVenues, type LegendaryProgress } from "./legendary";
import { nearestLandmark, regions, type Tile, Zone } from "./map";
import { isWildSpecies, species, type Affinity } from "./species";
import type { ValleyTime, ValleyWeather } from "./valley-events";

export { species };

export const TrainingAction = {
    Befriend: 17, Challenge: 18, Strike: 19, Brace: 20, Signature: 21, Leave: 22, Switch: 23,
    Tactic: 34, Snack: 35, Arena: 36, Catch: 41, DistrictArena: 52, CatchCharm: 54, ClaimLegendary: 58,
} as const;
export const Result = { Idle: 0, Active: 1, Won: 2, Lost: 3 } as const;
/** Transient battle and lifetime catch counters, separate from the personal roster. */
type BattleState = {
    opponent: number; result: number; stamina: number; rivalStamina: number;
    turn: number; focus: number; signatureUsed: number; lastDamage: number; lastReply: number; rewardXp: number;
    rivalStatus: number; arenaMode: number; catchTries: number; caughtTotal: number; phase: number;
};

export type Training = BattleState & { roster: CreatureRoster; earned: readonly number[]; legendary: LegendaryProgress };

export const battleDefaults: BattleState = {
    opponent: 0, result: 0, stamina: 0, rivalStamina: 0,
    turn: 0, focus: 0, signatureUsed: 0, lastDamage: 0, lastReply: 0, rewardXp: 0,
    rivalStatus: 0, arenaMode: 0, catchTries: 0, caughtTotal: 0, phase: 0,
};
export const trainingDefaults: Training = { ...battleDefaults, roster: emptyRoster, earned: [], legendary: emptyLegendaryProgress };

const sparringOpponents = species.flatMap((_, id) => isLegendarySpecies(id) ? [] : [id]);

/** Choose a scaled trial opponent without pulling bosses away from their venues. */
export const sparringOpponent = (partner: number) => sparringOpponents[(partner + 2) % sparringOpponents.length]!;

export function companionName(index: number, level: number) {
    const entry = species[index] ?? species[0];
    return level >= 4 ? entry.evolved ?? entry.name : entry.name;
}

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

/** The individual who fought receives the reward, including on a successful catch. */
export function xpFor(state: Training) {
    return activeCreature(state.roster)?.xp ?? 0;
}

// Profiles keep no catch tile. The permanent spawn is a reliable lead even after a bonus sighting.
const cards = species.map(({ name, zone: spawn, tile }, id) => {
    const ring = legendaryVenues.find(({ opponent }) => opponent === id);
    const zone = spawn ?? ring?.zone ?? Zone.Farm;
    const landmark = tile && nearestLandmark(zone, tile);
    const place = tile ? landmark?.name : ring?.name ?? "Cottage path";
    return { id, name, zone, district: regions[zone]!.name, place, landmark: landmark?.index };
});

/** Valley progress counts each roster species once, in order of discovery. */
export function specimenCards(roster: CreatureRoster) {
    const ids = new Set(roster.entries.map(({ species }) => species));
    return Array.from(ids, (id) => cards[id]!);
}

type BonusWildSpawn = {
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
        if (entry.tile && entry.zone === zone) active.push({ speciesIndex: index, tile: entry.tile });
    });
    for (const spawn of EXTRA_WILD_SPAWNS) {
        if (!isWildSpecies(spawn.speciesIndex) || !spawnActive(spawn, zone, weather, time)) continue;
        active.push({ speciesIndex: spawn.speciesIndex, tile: spawn.tile });
    }
    return active;
}

export function wildNear(zone: number, x: number, z: number, weather?: ValleyWeather, time?: ValleyTime) {
    const base = species.findIndex((entry) => entry.tile && entry.zone === zone &&
        Math.abs(x - entry.tile[0]) + Math.abs(z - entry.tile[1]) <= 1);
    if (base >= 0) return base;
    for (const spawn of EXTRA_WILD_SPAWNS) {
        if (!isWildSpecies(spawn.speciesIndex) || !spawnActive(spawn, zone, weather, time)) continue;
        if (Math.abs(x - spawn.tile[0]) + Math.abs(z - spawn.tile[1]) <= 1) return spawn.speciesIndex;
    }
    return -1;
}

export function rivalWillCharge(state: Pick<Training, "turn" | "arenaMode" | "phase">) {
    const venue = venueForMode(state.arenaMode);
    const cadence = venue?.rule === "legendary" ? venue.phases[state.phase]!.chargeEvery : venue?.rule === "signal" ? 2 : 3;
    return (state.turn + 1) % cadence === 0;
}

/** Describe the final reply only for losses at a district venue. */
export function arenaRematchNote(state: Training) {
    if (state.result !== Result.Lost || !venueForMode(state.arenaMode)) return;
    // The warning predicts the next turn. The loss already counts that turn.
    const lunge = rivalWillCharge({ turn: state.turn - 1, arenaMode: state.arenaMode, phase: state.phase });
    const rival = species[state.opponent]!.name;
    return `Turn ${state.turn}: ${rival}’s ${lunge ? "lunge" : "reply"} dealt ${state.lastReply} damage.`;
}

export function partnerCapacity(level: number) {
    return 18 + (level - 1) * 4 + (level >= 4 ? 4 : 0);
}

export function rivalCapacity(rank: number, arenaLevel = 0) {
    return arenaLevel > 0 ? 18 + arenaLevel * 5 : 13 + rank * 4;
}

export function catchOdds(state: Training): number {
    const opponent = species[state.opponent] ?? species[0];
    const partner = species[activeCreature(state.roster)?.species ?? 0]!;
    const level = levelFor(xpFor(state));
    const maxHp = rivalCapacity(opponent.rank, state.arenaMode ? level : 0);
    const hpFactor = Math.max(0, 1 - state.rivalStamina / Math.max(1, maxHp));
    const base = Math.max(10, 32 - opponent.rank * 5);
    const statusBonus = state.rivalStatus > 0 ? 22 : 0;
    const typeBonus = typeMultiplier(partner.affinity, opponent.affinity) > 1 || state.focus ? 15 : 0;
    const tameProgress = state.catchTries * 16;
    return Math.min(100, Math.round(base + hpFactor * 45 + statusBonus + typeBonus + tameProgress));
}

function reward(state: Training, gain: number, boost?: ActiveDishBoost): Training {
    const roster = grantCreatureXp(state.roster, boostedTrainingXp(gain, boost));
    return { ...state, roster, rewardXp: (activeCreature(roster)?.xp ?? 0) - xpFor(state) };
}

function earnEncounter(state: Training): Training {
    return state.earned.includes(state.opponent) ? state : { ...state, earned: [...state.earned, state.opponent] };
}

/** The starter joins freely; later invitations require a win. Charms can catch duplicates. */
export function canBefriend(state: Training, id: number) {
    return isWildSpecies(id) && state.roster.entries.length < ROSTER_CAP && !hasSpecies(state.roster, id) &&
        (state.roster.entries.length === 0 || state.earned.includes(id));
}

export function applyTraining(
    state: Training, action: number, rival: number, target?: number, charmBonus = 0, boost?: ActiveDishBoost, weather?: ValleyWeather,
): Training | undefined {
    if (action === TrainingAction.Switch) {
        const roster = target === undefined ? undefined : switchCreature(state.roster, target);
        if (!roster) return;
        const next = activeCreature(roster)!;
        const nextLevel = levelFor(next.xp);
        if (state.result !== Result.Active) return { ...state, roster };
        const opponent = species[state.opponent]!;
        const nextPartner = species[next.species]!;
        const counterAdvantage = typeMultiplier(nextPartner.affinity, opponent.affinity) > 1;
        return {
            ...state,
            roster,
            stamina: Math.min(partnerCapacity(nextLevel), state.stamina + (counterAdvantage ? 3 : 0)),
            focus: counterAdvantage ? 1 : 0,
        };
    }
    if (action === TrainingAction.Leave) {
        if (state.result === Result.Idle) return;
        return { ...state, result: Result.Idle, rivalStatus: 0, arenaMode: 0, phase: 0, catchTries: 0 };
    }
    if (action === TrainingAction.ClaimLegendary) {
        const venue = venueForMode(target ?? 0);
        if (venue?.rule !== "legendary" || state.result === Result.Active ||
            !canClaimLegendary(state.legendary, venue.bit) || hasSpecies(state.roster, venue.opponent)) return;
        const roster = addCreature(state.roster, venue.opponent, false);
        if (!roster) return;
        return { ...state, roster, caughtTotal: state.caughtTotal + 1,
            legendary: { ...state.legendary, caught: state.legendary.caught | venue.bit } };
    }
    const venue = action === TrainingAction.DistrictArena ? venueForMode(target ?? 0) : undefined;
    if (action === TrainingAction.DistrictArena && !venue) return;
    if (action === TrainingAction.Befriend || action === TrainingAction.Challenge || action === TrainingAction.Arena || venue) {
        if (state.result !== Result.Idle) return;
        const isArena = Boolean(venue) || action === TrainingAction.Arena;
        if (!isArena && !isWildSpecies(rival)) return;
        const opponentIdx = venue?.opponent ?? (isArena ? (target ?? sparringOpponents.at(-1)!) : rival);
        const match = species[opponentIdx];
        const boss = venue?.rule === "legendary" ? venue : undefined;
        if (!match || (!boss && isLegendarySpecies(opponentIdx)) || (boss && (state.legendary.defeated & boss.bit))) return;
        if (action === TrainingAction.Befriend) {
            if (!canBefriend(state, opponentIdx)) return;
            const roster = addCreature(state.roster, opponentIdx, false)!;
            return { ...state, roster: { ...roster, activeSlot: roster.entries.length - 1 }, caughtTotal: state.caughtTotal + 1 };
        }
        if (!activeCreature(state.roster)) return;
        const pLevel = levelFor(xpFor(state));
        return {
            ...state, opponent: opponentIdx, result: Result.Active, turn: 0, focus: 0,
            signatureUsed: 0, lastDamage: 0, lastReply: 0, rewardXp: 0,
            rivalStatus: 0, arenaMode: venue?.mode ?? Number(isArena), phase: 0, catchTries: 0,
            stamina: partnerCapacity(pLevel),
            rivalStamina: boss?.phases[0].stamina ?? rivalCapacity(match.rank, isArena ? pLevel : 0),
        };
    }
    const active = activeCreature(state.roster);
    if (state.result !== Result.Active || !active) return;
    if (action === TrainingAction.Catch) {
        if (state.arenaMode || !isWildSpecies(state.opponent) || state.roster.entries.length >= ROSTER_CAP) return;
        const odds = boostedCatchOdds(catchOdds(state), boost, charmBonus);
        const roll = (state.turn * 37 + state.stamina * 13 + state.rivalStamina * 7 + state.catchTries * 29) % 100;
        if (roll < odds) {
            const opponent = species[state.opponent]!;
            const roster = addCreature(state.roster, state.opponent, false)!;
            return reward(earnEncounter({
                ...state, roster, caughtTotal: state.caughtTotal + 1,
                result: Result.Won, lastDamage: 0, lastReply: 0,
            }), 6 + opponent.rank * 4, boost);
        }
        // Failed throw increases taming progress and rival still takes a turn
        const opponent = species[state.opponent]!;
        let reply = rivalWillCharge(state) ? 7 + opponent.rank : 3 + opponent.rank;
        if (state.rivalStatus === 2) reply = Math.max(1, reply - 2);
        const stamina = Math.max(0, state.stamina - reply);
        if (stamina === 0) {
            return reward({ ...state, catchTries: state.catchTries + 1, lastReply: reply, stamina: 0, result: Result.Lost }, 5, boost);
        }
        return { ...state, catchTries: state.catchTries + 1, turn: state.turn + 1, lastDamage: 0, lastReply: reply, stamina };
    }
    if (action !== TrainingAction.Strike && action !== TrainingAction.Brace &&
        action !== TrainingAction.Signature && action !== TrainingAction.Tactic &&
        action !== TrainingAction.Snack) return;

    const opponent = species[state.opponent]!;
    const activePartner = species[active.species]!;
    const level = levelFor(active.xp);
    const brace = action === TrainingAction.Brace;
    const signature = action === TrainingAction.Signature;
    const tactic = action === TrainingAction.Tactic;
    const snack = action === TrainingAction.Snack;
    if (signature && (level < 2 || state.signatureUsed)) return;
    const activeVenue = venueForMode(state.arenaMode);
    const boss = activeVenue?.rule === "legendary" ? activeVenue : undefined;
    const rule = activeVenue?.rule;
    const healing = snack ? 6 : (brace && rule === "breather") || (signature && activePartner.signature === "restore") ? 3 : 0;
    const strength = signature && activePartner.signature === "power" ? 3 : 0;
    const guard = signature && activePartner.signature === "guard";
    const evoBonus = level >= 4 ? 2 : 0;
    const skyEdge = rule === "weather" && weather ? weatherEdges[weather][activePartner.affinity] ?? 0 : 0;
    const rawDamage = brace || snack ? 0
        : (tactic ? 3 + Math.floor(level / 2) + (rule === "bramble" ? 2 : 0)
            : (signature ? 8 : 5) + level + evoBonus + (state.focus ? 3 : 0) + strength) + skyEdge;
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
        const phase = boss?.phases[state.phase + 1];
        // Each phase gets a fresh bar; overkill and statuses do not carry across the break.
        if (phase) return { ...next, phase: state.phase + 1, rivalStamina: phase.stamina, rivalStatus: 0, lastReply: 0 };
        const xpGain = state.arenaMode ? 14 + level * 2 : 6 + opponent.rank * 4;
        const victory = { ...next, result: Result.Won, lastReply: 0 };
        return reward(boss ? { ...victory, legendary: { ...state.legendary, defeated: state.legendary.defeated | boss.bit } }
            : earnEncounter(victory), xpGain, boost);
    }
    const phase = boss?.phases[state.phase];
    const baseRank = phase ? opponent.rank : state.arenaMode ? Math.max(opponent.rank, level) : opponent.rank;
    const charging = rivalWillCharge(state);
    let reply = (charging ? 7 + baseRank : state.turn % 3 === 1 ? 2 : 3 + baseRank) + (phase?.attack ?? 0);
    if (nextStatus === 2) reply = Math.max(1, reply - 2);
    if (nextStatus === 3 && charging) reply = Math.ceil(reply / 2);
    const lastReply = brace ? Math.ceil(reply / 3) : guard ? Math.ceil(reply / 2) : reply;
    const stamina = Math.max(0, next.stamina - lastReply);
    if (stamina === 0) {
        // Non-punishing defeat: keep insight XP and never lose Crowns or items!
        return reward({ ...next, lastReply, stamina: 0, result: Result.Lost }, 5, boost);
    }
    return { ...next, lastReply, stamina, result: Result.Active };
}
