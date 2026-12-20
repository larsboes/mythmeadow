import type { World } from "@dylanebert/shallot/ecs";
import { lookFields } from "../domain/characters";
import { decodeHomestead, saveHomestead } from "../domain/homestead-save";
import { decodePersonal, restoreDishBag } from "../domain/personal-save";
import { restoreEgg } from "./breeding";
import { CheckpointLoader, isCheckpointPayload, readCheckpointPayload } from "./checkpoint";
import { writeRoster } from "./creature-state";
import { PLOT_KEYS, readGarden } from "./garden-state";
import {
    Avatar, Bell, Supper, School, Bonds, CreatureTraining, DECOR_KEYS, DecorState, ForageState, GardenPlots,
    Grove, Inventory, LegendaryRecord, PlayerStats, Plot, Restore, Showcase, Story, TownState, Trail,
} from "./schema";

const TOWN_KEYS = ["bistro", "atelier", "greenhouse", "pavilion"] as const;
const STORY_KEYS = ["stage", "channel", "form", "experience", "proposal"] as const;
const STAT_KEYS = ["rankXp", "steward", "tactician", "explorer", "patron"] as const;
const BOND_KEYS = ["iona", "ellis", "vera", "coop"] as const;

export function readHomestead(world: World, plot: number) {
    const decor = world.get(plot, DecorState)!;
    const { discovered, market, ferry } = world.get(plot, Trail)!;
    return saveHomestead({
        ...world.get(plot, Bell)!,
        ...world.get(plot, Supper)!,
        ...world.get(plot, School)!,
        garden: readGarden(world, plot),
        decor: DECOR_KEYS.map(key => decor[key]),
        town: world.get(plot, TownState)!,
        discovered,
        collectedForage: world.get(plot, ForageState)!.collected,
        market,
        ferry,
        pickups: world.get(plot, Grove)?.pickups ?? 0,
        story: world.get(plot, Story)!,
        harvested: Boolean(world.get(plot, Plot)!.harvested),
    });
}

/** Restore a validated `homesteadIntent` array. Legacy saves carry only the garden, decor, town, and trail. */
function restoreHomestead(world: World, plot: number, values: number[]) {
    const saved = decodeHomestead(values);
    world.add(plot, School, { lessons: saved.lessons ?? 0, practiced: saved.practiced ?? 0, pinnedLesson: saved.pinnedLesson ?? 0, lessonProposal: 0 });
    world.add(plot, Supper, { supper: saved.supper ?? 0, supperSpot: saved.supperSpot ?? 0, supperProposal: 0 });
    world.add(plot, Bell, { bellClues: saved.bellClues ?? 0, bellSite: saved.bellSite ?? 0,
        callPending: saved.callPending ?? 0, bellSender: 0, missedReply: 0, bellProposal: 0 });
    const gpStore = world.storage(GardenPlots);
    for (const key of PLOT_KEYS) gpStore[key].set(plot, saved[key]!);
    if (world.has(plot, Showcase)) world.remove(plot, Showcase);
    const dcStore = world.storage(DecorState);
    for (const key of DECOR_KEYS) dcStore[key].set(plot, saved[key]!);
    const townStore = world.storage(TownState);
    for (const key of TOWN_KEYS) townStore[key].set(plot, saved[key]!);
    // Legacy fields reset to the same defaults as a fresh room when replacing a checkpoint.
    townStore.cottage.set(plot, saved.cottage ?? 0);
    const trail = world.storage(Trail);
    trail.discovered.set(plot, saved.discovered!);
    trail.market.set(plot, saved.market ?? 0);
    trail.cropVolunteer.set(plot, 0);
    trail.ferry.set(plot, saved.ferry ?? 0);
    world.storage(ForageState).collected.set(plot, saved.collectedForage!);
    world.storage(Grove).pickups.set(plot, saved.pickups ?? 0);
    const story = world.storage(Story);
    for (const key of STORY_KEYS) story[key].set(plot, saved[key] ?? 0);
    world.storage(Plot).harvested.set(plot, saved.harvested ?? 0);
}

/** Restore a validated personal profile onto a seat once per session. Old profiles lack the trailing fields. */
export function applyLoadProfile(world: World, seat: number, tick: number, values: number[]) {
    if (world.get(seat, Restore)!.personal) return;
    world.storage(Restore).personal.set(seat, 1);
    const saved = decodePersonal(values.slice(1));
    const invStore = world.storage(Inventory);
    invStore.crops.set(seat, saved.crops!);
    invStore.dishBag.set(seat, restoreDishBag(saved));
    if (saved.wood !== undefined) invStore.wood.set(seat, saved.wood);
    if (saved.seedBag !== undefined) invStore.seedBag.set(seat, saved.seedBag);
    invStore.seedBagExtra.set(seat, saved.seedBagExtra);
    if (saved.charmBag !== undefined) invStore.charmBag.set(seat, saved.charmBag);
    const pStats = world.storage(PlayerStats);
    for (const path of STAT_KEYS) pStats[path].set(seat, saved[path]!);
    const bondStore = world.storage(Bonds);
    for (const npc of BOND_KEYS) bondStore[npc].set(seat, Math.min(100, saved[npc]!));
    bondStore.partner.set(seat, saved.partnerBond!);
    bondStore.notes.set(seat, saved.notes ?? 0);
    world.storage(CreatureTraining).caughtTotal.set(seat, saved.caughtTotal!);
    writeRoster(world, seat, saved.roster);
    world.add(seat, LegendaryRecord, saved.legendary);
    if (saved.egg) restoreEgg(world, seat, tick, saved.egg);
    world.resource(CheckpointLoader).profileLoaded?.(seat);
}

export function applyLoadHomestead(world: World, seat: number, plot: number, values: number[]) {
    const payload = values.slice(1);
    const loader = world.resource(CheckpointLoader);
    if (isCheckpointPayload(payload)) {
        const checkpoint = readCheckpointPayload(payload);
        if (checkpoint) loader.load?.(seat, checkpoint);
        return;
    }
    if (loader.allowsLegacy && !loader.allowsLegacy(seat)) return;
    if (world.get(seat, Avatar)!.slot !== 0 || world.get(plot, Restore)?.homestead) return;
    loadHomestead(world, plot, payload);
}

/** Install a validated world and prevent a subsequent ordinary LoadHomestead from replacing it. */
export function loadHomestead(world: World, plot: number, values: number[]) {
    world.add(plot, Restore, { homestead: 1 });
    restoreHomestead(world, plot, values);
}

export function applyAppearance(world: World, seat: number, values: number[]) {
    if (world.get(seat, Inventory)!.selected) return;
    const [, appearance, ...style] = values;
    const avatar = world.storage(Avatar);
    avatar.appearance.set(seat, appearance!);
    lookFields.forEach((field, index) => avatar[field].set(seat, style[index]!));
    world.storage(Inventory).selected.set(seat, 1);
}
