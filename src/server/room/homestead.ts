import type { World } from "@dylanebert/shallot/ecs";
import { wardrobeFields } from "../../domain/characters";
import { saveHomestead } from "../../domain/homestead-save";
import {
    Avatar, Bonds, CreatureTraining, DecorState, ForageState, GardenPlots,
    Inventory, PlayerStats, Plot, Restore, Story, TownState, Trail,
} from "./schema";

const PLOT_KEYS = ["p0", "p1", "p2", "p3", "p4"] as const;
const DECOR_KEYS = ["d0", "d1", "d2", "d3"] as const;

export function readHomestead(world: World, plot: number) {
    const { p0, p1, p2, p3, p4 } = world.get(plot, GardenPlots)!;
    const { d0, d1, d2, d3 } = world.get(plot, DecorState)!;
    const { discovered, market, ferry } = world.get(plot, Trail)!;
    return saveHomestead({
        garden: [p0, p1, p2, p3, p4],
        decor: [d0, d1, d2, d3],
        town: world.get(plot, TownState)!,
        discovered,
        collectedForage: world.get(plot, ForageState)!.collected,
        market,
        ferry,
        story: world.get(plot, Story)!,
        harvested: Boolean(world.get(plot, Plot)!.harvested),
    });
}

export function restoreHomestead(world: World, plot: number, values: number[]) {
    const state = world.storage(Story);
    const [p0, p1, p2, p3, p4, d0, d1, d2, d3, bistro, atelier, greenhouse, pavilion, discovered, collectedForage, market, stage, channel, form, experience, proposal, harvested, ferry] = values;
    const gpStore = world.storage(GardenPlots);
    [p0, p1, p2, p3, p4].forEach((val, idx) => gpStore[PLOT_KEYS[idx]!].set(plot, val!));
    const dcStore = world.storage(DecorState);
    [d0, d1, d2, d3].forEach((val, idx) => dcStore[DECOR_KEYS[idx]!].set(plot, val!));
    const townStore = world.storage(TownState);
    townStore.bistro.set(plot, bistro!);
    townStore.atelier.set(plot, atelier!);
    townStore.greenhouse.set(plot, greenhouse!);
    townStore.pavilion.set(plot, pavilion!);
    world.storage(Trail).discovered.set(plot, discovered!);
    world.storage(ForageState).collected.set(plot, collectedForage!);
    if (market !== undefined) {
        world.storage(Trail).market.set(plot, market);
        world.storage(Trail).ferry.set(plot, ferry ?? 0);
        state.stage.set(plot, stage!);
        state.channel.set(plot, channel!);
        state.form.set(plot, form!);
        state.experience.set(plot, experience!);
        state.proposal.set(plot, proposal!);
        world.storage(Plot).harvested.set(plot, harvested!);
    }
}

export function applyLoadProfile(world: World, seat: number, values: number[]) {
    if (world.get(seat, Restore)!.personal) return;
    world.storage(Restore).personal.set(seat, 1);
    const [, crops, dishes, rankXp, steward, tactician, explorer, patron,
        iona, ellis, vera, coop, partnerBond, owned, partnerCreature,
        mossXp, glowXp, cinderXp, dewXp, foxXp, owlXp, caughtTotal, notes] = values;
    const invStore = world.storage(Inventory);
    invStore.crops.set(seat, crops!);
    invStore.dishes.set(seat, dishes!);
    const pStats = world.storage(PlayerStats);
    pStats.rankXp.set(seat, rankXp!);
    pStats.steward.set(seat, steward!);
    pStats.tactician.set(seat, tactician!);
    pStats.explorer.set(seat, explorer!);
    pStats.patron.set(seat, patron!);
    const bondStore = world.storage(Bonds);
    bondStore.iona.set(seat, Math.min(100, iona!));
    bondStore.ellis.set(seat, Math.min(100, ellis!));
    bondStore.vera.set(seat, Math.min(100, vera!));
    bondStore.coop.set(seat, Math.min(100, coop!));
    bondStore.partner.set(seat, partnerBond!);
    bondStore.notes.set(seat, notes ?? 0);
    const tStore = world.storage(CreatureTraining);
    tStore.owned.set(seat, owned!);
    tStore.earned.set(seat, owned!);
    tStore.partner.set(seat, partnerCreature!);
    tStore.mossXp.set(seat, mossXp!);
    tStore.glowXp.set(seat, glowXp!);
    tStore.cinderXp.set(seat, cinderXp!);
    tStore.dewXp.set(seat, dewXp!);
    tStore.foxXp.set(seat, foxXp!);
    tStore.owlXp.set(seat, owlXp!);
    tStore.caughtTotal.set(seat, caughtTotal!);
    if (owned!) world.storage(Avatar).activeCompanion.set(seat, partnerCreature! + 1);
}

export function applyLoadHomestead(world: World, seat: number, plot: number, values: number[]) {
    if (world.get(seat, Avatar)!.slot !== 0 || world.get(plot, Restore)?.homestead) return;
    world.add(plot, Restore, { homestead: 1 });
    restoreHomestead(world, plot, values.slice(1));
}

export function applyAppearance(world: World, seat: number, values: number[]) {
    if (world.get(seat, Inventory)!.selected) return;
    const [, appearance, ...style] = values;
    const avatar = world.storage(Avatar);
    avatar.appearance.set(seat, appearance!);
    wardrobeFields.forEach((field, index) => avatar[field].set(seat, style[index]!));
    world.storage(Inventory).selected.set(seat, 1);
}
