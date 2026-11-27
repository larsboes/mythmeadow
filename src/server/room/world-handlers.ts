import type { World } from "@dylanebert/shallot/ecs";
import { HOME_WARDROBE, shopFields, wardrobeFields } from "../../domain/characters";
import { advanceFerry, Ferry, ferryOptions } from "../../domain/ferry-quest";
import {
    forageNear, gardenPlotNear, isNearCrop, isNearWater,
    landmarkNear, natureNear, regionLandmarks, RIVER_DYE_TERRACES, styleShops,
    TOWN_BUILDINGS, Zone,
} from "../../domain/map";
import { xpFields } from "../../domain/progression";
import { Channel, distance, Form, OFFERING_STONE, Stage, StoryAction, storyChoices } from "../../domain/story";
import { Market, valleyAtmosphere } from "../../domain/valley-events";
import { canTravel, districts, nearMarket, valleyAccess, valleyShopNear, valleyStep } from "../../domain/valley-map";
import {
    Action, Avatar, Bonds, CreatureTraining, DecorState, ForageState, GardenPlots,
    Inventory, MOVE_INTERVAL, MoveClock, PlayerStats, Plot,
    RUN_INTERVAL, Story, TownState, Trail, Waypoint,
} from "./schema";

const NPC_KEYS = ["iona", "ellis", "vera", "coop"] as const;
const PLOT_KEYS = ["p0", "p1", "p2", "p3", "p4"] as const;
const DECOR_KEYS = ["d0", "d1", "d2", "d3"] as const;

export type PathField = "steward" | "tactician" | "explorer" | "patron";

/** Grant affinity path points and valley rank XP to a player seat. */
export function grantPath(world: World, seat: number, field: PathField, pts: number, rxp = 10) {
    const stats = world.get(seat, PlayerStats)!;
    const store = world.storage(PlayerStats);
    store[field].set(seat, stats[field] + pts);
    store.rankXp.set(seat, stats.rankXp + rxp);
}

function applyFarmLocalAction(world: World, seat: number, plot: number, tick: number, action: number, dx: number, dz: number) {
    const { x, z } = world.get(seat, Avatar)!;
    const story = world.get(plot, Story)!;
    const inventory = world.get(seat, Inventory)!;
    const state = world.storage(Story);

    if (action === Action.Plant) {
        const key = PLOT_KEYS[dx]!;
        const plots = world.get(plot, GardenPlots)!;
        if (gardenPlotNear(x, z) === dx && plots[key] === 0) {
            world.storage(GardenPlots)[key].set(plot, (dz + 1) * 10 + 1);
            world.storage(Avatar).toolUse.set(seat, tick * 4 + 1);
        }
        return;
    }
    if (action === Action.Water) {
        const key = PLOT_KEYS[dx]!;
        const val = world.get(plot, GardenPlots)![key];
        if (gardenPlotNear(x, z) === dx && val > 0 && val % 10 < 3) {
            world.storage(GardenPlots)[key].set(plot, Math.floor(val / 10) * 10 + 3);
            world.storage(Avatar).toolUse.set(seat, tick * 4 + 2);
        }
        return;
    }
    if (action === Action.HarvestPlot) {
        const key = PLOT_KEYS[dx]!;
        const val = world.get(plot, GardenPlots)![key];
        if (gardenPlotNear(x, z) === dx && val > 0 && val % 10 === 3) {
            const yieldAmount = world.get(plot, TownState)!.greenhouse ? 2 : 1;
            world.storage(GardenPlots)[key].set(plot, 0);
            world.storage(Avatar).toolUse.set(seat, tick * 4 + 3);
            world.storage(Inventory).crops.set(seat, inventory.crops + yieldAmount);
            grantPath(world, seat, "steward", 3, 12);
        }
        return;
    }
    if (action === Action.PlaceDecor) {
        const decor = world.get(plot, DecorState)!;
        const free = DECOR_KEYS.find((k) => decor[k] === 0) ?? "d0";
        world.storage(DecorState)[free].set(plot, (dx + 1) * 100 + x * 10 + z);
        return;
    }
    if (action === Action.Harvest) {
        if (!isNearCrop(x, z) || world.get(plot, Plot)!.harvested) return;
        world.storage(Plot).harvested.set(plot, 1);
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 3);
        world.storage(Inventory).crops.set(seat, 1);
        return;
    }
    if (!storyChoices(story, x, z, inventory.crops).some((entry) => entry.id === action && entry.enabled)) return;
    switch (action) {
        case StoryAction.Talk: state.stage.set(plot, Stage.Tracks); break;
        case StoryAction.Tracks: state.stage.set(plot, Stage.Offering); break;
        case StoryAction.Offer:
            world.storage(Inventory).crops.set(seat, 0);
            state.stage.set(plot, Stage.Waiting);
            break;
        case StoryAction.Clearing:
        case StoryAction.Farm:
            state.proposal.set(plot, action === StoryAction.Clearing ? Channel.Clearing : Channel.Farm);
            break;
        case StoryAction.ConfirmWater:
            state.channel.set(plot, story.proposal);
            state.stage.set(plot, Stage.Dusk);
            break;
        case StoryAction.Rest: state.stage.set(plot, Stage.Morning); break;
        case StoryAction.SeeMorning: state.stage.set(plot, Stage.Bond); break;
        case StoryAction.ScoutReeds: state.experience.set(plot, story.experience | 1); break;
        case StoryAction.TendBeds: state.experience.set(plot, story.experience | 2); break;
        case StoryAction.Reedwake:
        case StoryAction.Rainmantle:
            state.form.set(plot, action === StoryAction.Reedwake ? Form.Reedwake : Form.Rainmantle);
            state.stage.set(plot, Stage.Evolved);
            break;
        case StoryAction.UseGift: state.stage.set(plot, Stage.Complete); break;
    }
}

/** Apply movement, exploration, farming, town, and bond actions outside active creature battles. */
export function applyValleyAction(world: World, seat: number, plot: number, tick: number, values: number[]) {
    const [action, dx, dz] = values;
    const { x, z, zone } = world.get(seat, Avatar)!;
    const story = world.get(plot, Story)!;
    const inventory = world.get(seat, Inventory)!;
    const training = world.get(seat, CreatureTraining)!;

    if (action === Action.Ferry) {
        const stage = world.get(plot, Trail)!.ferry;
        if (inventory.selected && ferryOptions(stage, { zone, x, z }).some((option) => option.action === dx)) {
            const next = advanceFerry(stage, dx!);
            world.storage(Trail).ferry.set(plot, next);
            if (next >= Ferry.Creek) grantPath(world, seat, "patron", 8, 30);
        }
        return;
    }
    if (action === Action.Ping && inventory.selected) {
        const waypoint = world.storage(Waypoint);
        waypoint.district.set(seat, dx!);
        waypoint.until.set(seat, tick + 900);
        return;
    }
    if (action === Action.Travel && inventory.selected) {
        if (dx === zone || !canTravel(dx!, world.get(plot, Trail)!.discovered)) return;
        const [arrivalX, arrivalZ] = districts[dx!]!.arrival;
        const avatar = world.storage(Avatar);
        avatar.x.set(seat, arrivalX);
        avatar.z.set(seat, arrivalZ);
        avatar.zone.set(seat, dx!);
        avatar.running.set(seat, 0);
        world.storage(MoveClock).nextTick.set(seat, tick + MOVE_INTERVAL);
        return;
    }
    if (action === Action.Donate) {
        const market = world.get(plot, Trail)!.market;
        if (inventory.selected && nearMarket({ zone, x, z }) && inventory.crops >= 2 && !(market & Market.Produce)) {
            world.storage(Inventory).crops.set(seat, inventory.crops - 2);
            world.storage(Trail).market.set(plot, market | Market.Produce);
            grantPath(world, seat, "steward", 5, 20);
        }
        return;
    }
    if (action === Action.Restyle) {
        const shop = styleShops[dx!];
        const home = dx === HOME_WARDROBE && zone === Zone.Farm;
        if (inventory.selected && (home || (shop && dx === valleyShopNear({ zone, x, z }, world.get(plot, Trail)!.market, valleyAtmosphere(tick).phase)))) {
            const avatar = world.storage(Avatar);
            const selection = values.slice(2);
            const fields = home ? wardrobeFields : shopFields[shop!.kind];
            for (const field of fields) avatar[field].set(seat, selection[wardrobeFields.indexOf(field)]!);
        }
        return;
    }
    if (action === Action.Explore) {
        const discovered = world.get(plot, Trail)!.discovered;
        const found = landmarkNear(zone, x, z, discovered);
        if (found >= 0) {
            world.storage(Trail).discovered.set(plot, discovered | (1 << found));
            if (regionLandmarks[found] === RIVER_DYE_TERRACES) {
                world.storage(Trail).market.set(plot, world.get(plot, Trail)!.market | Market.Dye);
            }
            grantPath(world, seat, "explorer", 4, 15);
        }
        return;
    }
    if (action === Action.Forage) {
        const collected = world.get(plot, ForageState)!.collected;
        const found = forageNear(zone, x, z, collected, valleyAtmosphere(tick).weather === "rain");
        if (found >= 0) {
            world.storage(ForageState).collected.set(plot, collected | (1 << found));
            world.storage(Inventory).foraged.set(seat, inventory.foraged + 1);
            grantPath(world, seat, "explorer", 2, 10);
            return;
        }
        const nature = natureNear(zone, x, z);
        if (nature === "seeds") {
            world.storage(Inventory).crops.set(seat, inventory.crops + 1);
            grantPath(world, seat, "steward", 2, 6);
        } else if (nature) {
            world.storage(Inventory).foraged.set(seat, inventory.foraged + 1);
            grantPath(world, seat, "explorer", 2, 8);
        }
        return;
    }
    if (action === Action.Fish) {
        if (isNearWater(zone, x, z)) {
            world.storage(Inventory).fished.set(seat, inventory.fished + 1);
            grantPath(world, seat, "explorer", 2, 10);
        }
        return;
    }
    if (action === Action.BuildTown) {
        const building = TOWN_BUILDINGS[dx!];
        if (building) {
            world.storage(TownState)[building.id].set(plot, 1);
            grantPath(world, seat, "patron", 6, 25);
        }
        return;
    }
    if (action === Action.GiftNpc) {
        const key = NPC_KEYS[dx!];
        if (key && inventory.crops > 0) {
            const bonds = world.get(seat, Bonds)!;
            const gain = world.get(plot, TownState)!.bistro ? 25 : 15;
            world.storage(Inventory).crops.set(seat, inventory.crops - 1);
            world.storage(Bonds)[key].set(seat, Math.min(100, bonds[key] + gain));
            grantPath(world, seat, "patron", 3, 12);
        }
        return;
    }
    if (action === Action.Cook) {
        if (inventory.crops > 0) {
            world.storage(Inventory).crops.set(seat, inventory.crops - 1);
            if (dx === 0) {
                world.storage(Inventory).dishes.set(seat, inventory.dishes + 1);
                grantPath(world, seat, "steward", 4, 20);
            } else if (dx === 1 && training.owned) {
                const xpField = xpFields[training.partner] ?? "mossXp";
                world.storage(CreatureTraining)[xpField].set(seat, training[xpField] + 20);
                grantPath(world, seat, "tactician", 2, 15);
            } else if (dx === 2) {
                const bonds = world.get(seat, Bonds)!;
                const key = NPC_KEYS[Math.max(0, bonds.partner - 1)] ?? "iona";
                world.storage(Bonds)[key].set(seat, Math.min(100, bonds[key] + 15));
                grantPath(world, seat, "patron", 3, 20);
            }
        }
        return;
    }
    if (action === Action.ServeDish) {
        if (inventory.dishes > 0) {
            world.storage(Inventory).dishes.set(seat, inventory.dishes - 1);
            grantPath(world, seat, "patron", 3, 15);
        }
        return;
    }
    if (action === Action.ChoosePartner) {
        const key = NPC_KEYS[dx!];
        const bonds = world.get(seat, Bonds)!;
        if (key && bonds[key] >= 60) {
            world.storage(Bonds).partner.set(seat, dx! + 1);
            grantPath(world, seat, "patron", 5, 20);
        }
        return;
    }
    if (action === Action.FeedCompanion) {
        if (inventory.crops > 0 && training.owned) {
            world.storage(Inventory).crops.set(seat, inventory.crops - 1);
            world.storage(Inventory).fed.set(seat, inventory.fed + 1);
            const xpField = xpFields[training.partner] ?? "mossXp";
            world.storage(CreatureTraining)[xpField].set(seat, training[xpField] + 20);
        }
        return;
    }
    if (action === Action.SellCrop) {
        if (inventory.crops > 0) world.storage(Inventory).crops.set(seat, inventory.crops - 1);
        return;
    }
    if (action === Action.FulfillRequest) {
        const shopIdx = valleyShopNear({ zone, x, z }, world.get(plot, Trail)!.market, valleyAtmosphere(tick).phase);
        if (shopIdx >= 0 && inventory.crops > 0 && !(inventory.requests & (1 << shopIdx))) {
            world.storage(Inventory).crops.set(seat, inventory.crops - 1);
            world.storage(Inventory).requests.set(seat, inventory.requests | (1 << shopIdx));
        }
        return;
    }
    if (action === Action.Move || action === Action.Run) {
        if (tick < world.get(seat, MoveClock)!.nextTick) return;
        const next = valleyStep({ zone, x, z }, dx!, dz!, valleyAccess(story, world.get(plot, Trail)!.market, world.get(plot, Trail)!.ferry,
            world.get(seat, CreatureTraining)?.owned));
        if (!next) return;
        const positions = world.storage(Avatar);
        positions.x.set(seat, next.x);
        positions.z.set(seat, next.z);
        if (next.zone !== zone) positions.zone.set(seat, next.zone);
        const running = action === Action.Run;
        positions.running.set(seat, Number(running));
        world.storage(MoveClock).nextTick.set(seat, tick + (running ? RUN_INTERVAL : MOVE_INTERVAL));
        if (story.stage === Stage.Waiting) {
            const tooClose = Array.from(world.query([Avatar])).some((peer) => {
                const player = world.get(peer, Avatar)!;
                return player.zone === Zone.Farm && distance(player.x, player.z, OFFERING_STONE) <= 1;
            });
            if (!tooClose) world.storage(Story).stage.set(plot, Stage.Sluice);
        }
        return;
    }
    if (zone === Zone.Farm) applyFarmLocalAction(world, seat, plot, tick, action!, dx!, dz!);
}
