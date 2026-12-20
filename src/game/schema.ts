import { component, text, u32 } from "@dylanebert/shallot/ecs";
import type { SchoolState } from "../domain/school";
import type { SupperState } from "../domain/supper";
import type { BellState } from "../domain/bell";
import type { EggProgress } from "../domain/breeding";
import { lookFields, type Wardrobe } from "../domain/characters";
import { creatureSlots } from "../domain/creature-roster";
import type { ActiveDishBoost } from "../domain/dishes";
import type { FelledTree } from "../domain/grove";
import { IONA_LINE_BYTES } from "../domain/iona";
import { SPAWN_TILES } from "../domain/map";
import type { NatureKind } from "../domain/map";
import type { Training } from "../domain/progression";
import { species } from "../domain/species";
import type { StoryState } from "../domain/story";
import type { valleyAtmosphere } from "../domain/valley-events";

/** `superseded` is 1 once a newer claim of this homestead stopped the room's saves. */
export const Plot = component("FarmPlot", { harvested: u32, superseded: u32 });
export const Story = component("ValleyStory", { stage: u32, channel: u32, form: u32, experience: u32, proposal: u32 });
export const IonaAside = component("IonaAside", { stage: u32, line: text(IONA_LINE_BYTES) });

const wardrobeComponents = Object.fromEntries(
    lookFields.map((field) => [field, u32]),
) as Record<keyof Wardrobe, typeof u32>;

export const Avatar = component("FarmAvatar", {
    slot: u32, x: u32, z: u32, zone: u32, deck: u32, appearance: u32, activeCompanion: u32, companionShiny: u32, running: u32, toolUse: u32, ...wardrobeComponents,
});
export const Trail = component("WillowbankTrail", {
    discovered: u32, market: u32, clock: u32, ferry: u32,
    /** Room only: volunteer slot plus one, or zero when unclaimed. */
    cropVolunteer: u32,
});
export const Waypoint = component("ValleyWaypoint", { district: u32, until: u32 });
export const Restore = component("ValleyRestore", { personal: u32, homestead: u32 });
export const GardenPlots = component("GardenPlots", { p0: u32, p1: u32, p2: u32, p3: u32, p4: u32 });
export const ForageState = component("ForageState", { collected: u32 });
export const DECOR_KEYS = ["d0", "d1", "d2", "d3"] as const;
export const DecorState = component("DecorState", { d0: u32, d1: u32, d2: u32, d3: u32 });
export const TownState = component("TownState", { bistro: u32, atelier: u32, greenhouse: u32, pavilion: u32, cottage: u32 });
/** A guest's pending villager move-in: the proposer's slot plus one, 0 when none. Never saved. */
export const MoveIn = component("FarmMoveIn", { proposer: u32 });
export const PlayerStats = component("PlayerStats", { rankXp: u32, steward: u32, tactician: u32, explorer: u32, patron: u32 });
export const Bonds = component("PlayerBonds", { iona: u32, ellis: u32, vera: u32, coop: u32, partner: u32, notes: u32 });
export const Inventory = component("FarmInventory", {
    crops: u32, selected: u32, foraged: u32, fished: u32, fed: u32, requests: u32,
    wood: u32, seedBag: u32, charmBag: u32, openedPickups: u32, dishBag: u32, dishCrowns: u32, seedBagExtra: u32,
});
export const DishBoost = component("DishBoost", { kind: u32, endTick: u32 });
/** Shared by everyone in the room: opened pickups and a ring of recently felled trees. */
export const Grove = component("ValleyGrove", {
    pickups: u32, t0: u32, t1: u32, t2: u32, t3: u32, t4: u32, t5: u32, t6: u32, t7: u32,
});
export const CreatureTraining = component("CreatureTraining", {
    opponent: u32, result: u32, stamina: u32, rivalStamina: u32, turn: u32, focus: u32,
    signatureUsed: u32, lastDamage: u32, lastReply: u32, rewardXp: u32,
    rivalStatus: u32, arenaMode: u32, catchTries: u32, caughtTotal: u32, phase: u32,
});
/** Private components on the seat, not on the public avatar. */
type RosterFields = Record<"activeSlot" | "count" | (typeof creatureSlots)[number], typeof u32>;
export const Roster = component<RosterFields>("CreatureRoster", {
    activeSlot: u32, count: u32,
    ...Object.fromEntries(creatureSlots.map((slot) => [slot, u32])),
});
/** The seat's permanent boss wins and catches; never shared with guests. */
export const LegendaryRecord = component("LegendaryRecord", { defeated: u32, caught: u32 });
export const Incubation = component("CreatureEgg", { first: u32, second: u32, hatchTick: u32 });
export const encounterFields = species.map((_, id) => `win${id}` as const);
export const EncounterWins = component("EncounterWins",
    Object.fromEntries(encounterFields.map((field) => [field, u32])) as Record<(typeof encounterFields)[number], typeof u32>,
);

/** The owner-only movement clock and most recent request refused by cooldown. Never saved. */
export const MoveClock = component("FarmMoveClock", { nextTick: u32, cooldownRejectedId: u32 });

/** Optional farm marker. Capture the character, since a departing player's slot can be reused. */
export const Showcase = component("FarmShowcase", { slot: u32, appearance: u32, until: u32 });

export const Bell = component("AnsweringBell", { bellClues: u32, bellSite: u32, callPending: u32, bellSender: u32, missedReply: u32, bellProposal: u32 });

export const slots = SPAWN_TILES.map((_, slot) => slot);
export const Supper = component("Supper", { supper: u32, supperSpot: u32, supperProposal: u32 });

export const School = component("CottageSchool", { lessons: u32, practiced: u32, pinnedLesson: u32, lessonProposal: u32 });

export const schema = [
    Plot, Avatar, Inventory, Story, IonaAside, Trail, CreatureTraining, Roster, EncounterWins,
    GardenPlots, ForageState, DecorState, TownState, PlayerStats, Bonds, Waypoint, Grove, DishBoost, Incubation, LegendaryRecord, MoveClock, MoveIn, Showcase, Bell, Supper, School,
];

export const Action = {
    Harvest: 0, Move: 1, Explore: 15, Appearance: 16, Restyle: 24,
    Plant: 25, Water: 26, HarvestPlot: 27, Forage: 28, Fish: 29, PlaceDecor: 30, FeedCompanion: 31, SellCrop: 32,
    FulfillRequest: 33, BuildTown: 37, GiftNpc: 38, ChoosePartner: 39, BattleSnack: 40,
    Cook: 42, ServeDish: 43, LoadProfile: 44, LoadHomestead: 45, Donate: 46, Travel: 47, Ping: 48, Run: 49, Ferry: 50, BondMoment: 51,
    OpenPickup: 53, CraftCharm: 55, ChopTree: 56, Breed: 57, DeclineMoveIn: 59, VolunteerCrops: 60, ShowDecor: 61, Bell: 62, Supper: 63,
    StartBook: 64, ProposeLesson: 65, PinLesson: 66,
} as const;

/** Room ticks between straight walking and running steps. A diagonal waits `stepLength` times as long. */
export const MOVE_INTERVAL = 7;
export const RUN_INTERVAL = 5;

export type PlayerPosition = {
    slot: number; x: number; z: number; zone: number;
    /** 1 while the player stands on a rope-bridge deck above (x, z). */
    deck?: number;
    appearance: number;
    activeCompanion: number; companionShiny: number; running: number; toolUse: number;
} & Wardrobe;

export type FarmSnapshot = BellState & SupperState & SchoolState & {
    harvested: boolean;
    /** Another host reopened this homestead, so this room no longer saves. */
    superseded: boolean;
    crops: number;
    foraged: number;
    fished: number;
    fed: number;
    requests: number;
    dishBag: number;
    dishCrowns: number;
    dishBoost?: ActiveDishBoost;
    /** Gathered goods. Read seed stock across both words with `seedCount`. */
    wood: number;
    seedBag: number;
    seedBagExtra: number;
    charmBag: number;
    /** Opened overworld pickups, one bit per `PICKUPS` entry. */
    pickups: number;
    /** Pickup claims by this seat only, not persisted with the shared world. */
    openedPickups: number;
    /** Trees that are down right now and have not yet regrown. */
    felled: FelledTree[];
    nearPickup: number;
    nearTree: boolean;
    ownSlot: number;
    selected: boolean;
    zone: number;
    discovered: number;
    market: number;
    /** Volunteer slot, or -1 when nobody is bringing crops. */
    cropVolunteer: number;
    ferry: number;
    atmosphere: ReturnType<typeof valleyAtmosphere>;
    waypoints: { slot: number; zone: number }[];
    collectedForage: number;
    garden: number[];
    decor: number[];
    showcase?: { slot: number; appearance: number; until: number };
    town: { bistro: number; atelier: number; greenhouse: number; pavilion: number; cottage: number };
    /** Slot of the guest who proposed a villager move-in, or -1. */
    moveInProposer: number;
    stats: { rankXp: number; steward: number; tactician: number; explorer: number; patron: number };
    bonds: { iona: number; ellis: number; vera: number; coop: number; partner: number; notes: number };
    canReachCrop: boolean;
    nearPlot: number;
    nearForage: number;
    nearNature?: NatureKind;
    nearWater: boolean;
    players: PlayerPosition[];
    story: StoryState;
    ionaAside?: string;
    training: Training;
    egg?: EggProgress;
};

/** Identify a submitted move on the current room link, including a confirmed cooldown refusal. */
export type MoveRequest = {
    connectionCurrent(): boolean;
    cooldownRejected(): boolean;
};

export type FarmClient = {
    update(): void;
    move(dx: number, dz: number, running?: boolean): MoveRequest | undefined;
    harvest(): void;
    chooseAppearance(appearance: number, style?: Partial<Wardrobe>): void;
    restyle(shop: number, style: Wardrobe): void;
    train(action: number, target?: number): void;
    breed(first: number, second: number): void;
    explore(): void;
    donate(): void;
    volunteerCrops(volunteer: boolean): void;
    ferryAction(action: number): void;
    bellAction(action: number): void;
    supperAction(action: number, spot?: number): void;
    startBook(): void;
    proposeLesson(id: number): void;
    pinLesson(id: number): void;
    travel(zone: number): void;
    ping(zone: number): void;
    storyAction(id: number): void;
    plant(plotIdx: number, seedType: number): void;
    water(plotIdx: number): void;
    harvestPlot(plotIdx: number): void;
    forage(): void;
    fish(): void;
    chopTree(): void;
    openPickup(): void;
    craftCharm(tier: number): void;
    placeDecor(decorType: number): void;
    showDecor(slot: number, word: number): void;
    feedCompanion(): void;
    sellCrop(): void;
    fulfillRequest(): void;
    buildTown(idx: number): void;
    /** The farm owner turns down a guest's villager move-in proposal. */
    declineMoveIn(): void;
    giftNpc(npcIdx: number): void;
    choosePartner(npcIdx: number): void;
    bondMoment(id: number): void;
    battleSnack(): void;
    cook(recipeIdx: number): void;
    serveDish(index: number): void;
    loadProfile(values: number[]): void;
    loadHomestead(values: number[]): void;
    snapshot(): FarmSnapshot | undefined;
};

export const FarmSession = { create: (): { client?: FarmClient } => ({}) };
