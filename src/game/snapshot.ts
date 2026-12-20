import type { World } from "@dylanebert/shallot/ecs";
import { activeBoost } from "../domain/dishes";
import { activeFelled, felledIn } from "../domain/grove";
import { forageNear, gardenPlotNear, isNearCrop, isNearWater, natureNear, treeNear, Zone } from "../domain/map";
import { pickupNear } from "../domain/pickups";
import { TICKS_PER_SECOND, valleyAtmosphere } from "../domain/valley-events";
import { readEggProgress } from "./breeding";
import { readGarden } from "./garden-state";
import {
    Avatar, Bell, Supper, School, Bonds, DECOR_KEYS, DecorState, DishBoost, ForageState,
    Grove, Inventory, IonaAside, MoveIn, PlayerStats, Plot, Showcase, Story, TownState, Trail, Waypoint,
    type FarmSnapshot,
} from "./schema";
import { readTraining } from "./creature-state";

const GROVE_KEYS = ["t0", "t1", "t2", "t3", "t4", "t5", "t6", "t7"] as const;

/** Build the client-facing snapshot for the current room world and local seat. */
export function buildFarmSnapshot(world: World, tick: number): FarmSnapshot | undefined {
    const [plot] = world.query([Plot, Story]);
    const [seat] = world.query([Inventory, Avatar]);
    if (plot === undefined || seat === undefined) return;
    const own = world.get(seat, Avatar)!;
    const story = world.get(plot, Story)!;
    const aside = world.get(plot, IonaAside);
    const inv = world.get(seat, Inventory)!;
    const dc = world.get(plot, DecorState)!;
    const town = world.get(plot, TownState)!;
    const stats = world.get(seat, PlayerStats)!;
    const bonds = world.get(seat, Bonds)!;
    const collectedForage = world.get(plot, ForageState)!.collected;
    const grove = world.get(plot, Grove)!;
    const trail = world.get(plot, Trail)!;
    const atmosphere = valleyAtmosphere(trail.clock);
    const felled = activeFelled(GROVE_KEYS.map((k) => grove[k]), Math.floor(trail.clock / TICKS_PER_SECOND));
    return {
        ...world.get(plot, Bell)!,
        ...world.get(plot, Supper)!,
        ...world.get(plot, School)!,
        market: trail.market,
        cropVolunteer: trail.cropVolunteer - 1,
        ferry: trail.ferry,
        atmosphere,
        waypoints: Array.from(world.query([Avatar, Waypoint])).flatMap((eid) => {
            const waypoint = world.get(eid, Waypoint)!;
            return waypoint.until > trail.clock ? [{ slot: world.get(eid, Avatar)!.slot, zone: waypoint.district }] : [];
        }),
        harvested: world.get(plot, Plot)!.harvested !== 0,
        superseded: world.get(plot, Plot)!.superseded !== 0,
        crops: inv.crops,
        foraged: inv.foraged,
        fished: inv.fished,
        fed: inv.fed,
        requests: inv.requests,
        dishBag: inv.dishBag,
        dishCrowns: inv.dishCrowns,
        dishBoost: activeBoost(world.get(seat, DishBoost)!, tick),
        wood: inv.wood,
        seedBag: inv.seedBag,
        seedBagExtra: inv.seedBagExtra,
        charmBag: inv.charmBag,
        pickups: grove.pickups,
        openedPickups: inv.openedPickups,
        felled,
        nearPickup: pickupNear(own.zone, own.x, own.z, grove.pickups),
        nearTree: treeNear(own.zone, own.x, own.z, felledIn(felled, own.zone)) >= 0,
        ownSlot: own.slot,
        selected: inv.selected !== 0,
        zone: own.zone,
        discovered: trail.discovered,
        collectedForage,
        garden: readGarden(world, plot),
        decor: DECOR_KEYS.map(key => dc[key]),
        showcase: world.get(plot, Showcase),
        town: { bistro: town.bistro, atelier: town.atelier, greenhouse: town.greenhouse, pavilion: town.pavilion, cottage: town.cottage },
        moveInProposer: (world.get(plot, MoveIn)?.proposer ?? 0) - 1,
        stats: { rankXp: stats.rankXp, steward: stats.steward, tactician: stats.tactician, explorer: stats.explorer, patron: stats.patron },
        bonds: { iona: bonds.iona, ellis: bonds.ellis, vera: bonds.vera, coop: bonds.coop, partner: bonds.partner, notes: bonds.notes },
        canReachCrop: own.zone === Zone.Farm && isNearCrop(own.x, own.z),
        nearPlot: own.zone === Zone.Farm ? gardenPlotNear(own.x, own.z) : -1,
        nearForage: forageNear(own.zone, own.x, own.z, collectedForage, atmosphere.weather === "rain"),
        nearNature: natureNear(own.zone, own.x, own.z),
        nearWater: isNearWater(own.zone, own.x, own.z),
        story,
        training: readTraining(world, seat),
        egg: readEggProgress(world, seat, tick),
        ionaAside: aside?.stage === story.stage ? aside.line : undefined,
        players: Array.from(world.query([Avatar]), (eid) => world.get(eid, Avatar)!),
    };
}
