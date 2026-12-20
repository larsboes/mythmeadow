import type { World } from "@dylanebert/shallot/ecs";
import { canStartBook, chooseLesson, firstPage } from "../domain/school";
import { takeSupperAction } from "../domain/supper";
import { atBellSite, bellLead } from "../domain/bell";
import { HOME_WARDROBE, shopFields, lookFields } from "../domain/characters";
import { advanceFerry, Ferry, ferryOptions } from "../domain/ferry-quest";
import { landmarkNear, regionLandmarks, RIVER_DYE_TERRACES, styleShops, Zone } from "../domain/map";
import { distance, OFFERING_STONE, Stage } from "../domain/story";
import { Market, valleyAtmosphere } from "../domain/valley-events";
import { canTravel, districts, stepLength, valleyAccess, valleyShopNear, valleyStep } from "../domain/valley-map";
import { applyStoryAction, farmHandlers } from "./farm-handlers";
import { gatherHandlers } from "./gather-handlers";
import { Action, Avatar, Bell, DECOR_KEYS, DecorState, Inventory, Showcase, Supper, School, MOVE_INTERVAL, MoveClock, RUN_INTERVAL, Story, Trail, Waypoint } from "./schema";
import { townHandlers } from "./town-handlers";
import { grantPath, valleyContext, type ValleyHandler } from "./valley-context";

const move: ValleyHandler = ({ world, seat, plot, tick, requestId, action, x, z, zone, deck, dx, dz, story, roster }) => {
    const clock = world.storage(MoveClock);
    if (tick < clock.nextTick.get(seat)) {
        clock.cooldownRejectedId.set(seat, requestId);
        return;
    }
    const { market, ferry } = world.get(plot, Trail)!;
    const next = valleyStep({ zone, x, z, deck }, dx, dz, valleyAccess(story, market, ferry, roster));
    if (!next) return;
    const positions = world.storage(Avatar);
    positions.x.set(seat, next.x);
    positions.z.set(seat, next.z);
    positions.deck.set(seat, next.deck ?? 0);
    if (next.zone !== zone) positions.zone.set(seat, next.zone);
    const running = action === Action.Run;
    positions.running.set(seat, Number(running));
    clock.nextTick.set(seat, tick + Math.round((running ? RUN_INTERVAL : MOVE_INTERVAL) * stepLength(dx, dz)));
    if (story.stage !== Stage.Waiting) return;
    const tooClose = Array.from(world.query([Avatar])).some((peer) => {
        const player = world.get(peer, Avatar)!;
        return player.zone === Zone.Farm && distance(player.x, player.z, OFFERING_STONE) <= 1;
    });
    if (!tooClose) world.storage(Story).stage.set(plot, Stage.Sluice);
};

const handleLesson: ValleyHandler = (ctx) => {
    const { world, plot, action, dx } = ctx;
    const next = chooseLesson(world.get(plot, School)!, ctx, dx, action === Action.PinLesson);
    if (next) world.add(plot, School, next);
};

const worldHandlers: Partial<Record<number, ValleyHandler>> = {
    [Action.ProposeLesson]: handleLesson,
    [Action.PinLesson]: handleLesson,
    [Action.StartBook]: (ctx) => {
        const { world, plot, story } = ctx;
        if (canStartBook(story.stage, world.get(plot, School)!.lessons, ctx)) world.storage(School).lessons.set(plot, firstPage);
    },
    [Action.Supper]: (ctx) => {
        const { world, seat, plot, story, inventory, dx } = ctx;
        const { market, ferry } = world.get(plot, Trail)!;
        const state = { ...world.get(plot, Supper)!, story, market, ferry };
        const mark = world.get(plot, Showcase);
        const word = mark && world.get(plot, DecorState)![DECOR_KEYS[mark.slot]!];
        const next = takeSupperAction(state, ctx, inventory.dishBag, dx, ctx.dz, word);
        if (!next) return;
        const { dishBag, ...supper } = next;
        world.add(plot, Supper, supper);
        if (dishBag !== inventory.dishBag) world.storage(Inventory).dishBag.set(seat, dishBag);
    },
    [Action.Bell]: ({ world, seat, plot, story, dx }) => {
        const player = world.get(seat, Avatar)!;
        const bell = world.get(plot, Bell)!;
        const offer = bellLead(story, bell, player.slot)?.options.find(option => option.id === dx);
        if (offer && (!offer.site || atBellSite(player, offer.site))) world.add(plot, Bell, { ...bell, ...offer.next });
    },
    [Action.Ferry]: ({ world, seat, plot, x, z, zone, dx, inventory }) => {
        const stage = world.get(plot, Trail)!.ferry;
        if (!inventory.selected || !ferryOptions(stage, { zone, x, z }).some((option) => option.action === dx)) return;
        const next = advanceFerry(stage, dx);
        world.storage(Trail).ferry.set(plot, next);
        if (next >= Ferry.Creek) grantPath(world, seat, "patron", 8, 30);
    },
    [Action.Ping]: ({ world, seat, tick, dx, inventory }) => {
        if (!inventory.selected) return;
        const waypoint = world.storage(Waypoint);
        waypoint.district.set(seat, dx);
        waypoint.until.set(seat, tick + 900);
    },
    [Action.Travel]: ({ world, seat, plot, tick, zone, dx, inventory }) => {
        if (!inventory.selected || dx === zone || !canTravel(dx, world.get(plot, Trail)!.discovered)) return;
        const [arrivalX, arrivalZ] = districts[dx]!.arrival;
        const avatar = world.storage(Avatar);
        avatar.x.set(seat, arrivalX);
        avatar.z.set(seat, arrivalZ);
        avatar.zone.set(seat, dx);
        avatar.deck.set(seat, 0);
        avatar.running.set(seat, 0);
        world.storage(MoveClock).nextTick.set(seat, tick + MOVE_INTERVAL);
    },
    [Action.Restyle]: ({ world, seat, plot, tick, x, z, zone, dx, inventory, values }) => {
        if (!inventory.selected) return;
        const shop = styleShops[dx];
        const home = dx === HOME_WARDROBE && zone === Zone.Farm;
        if (!home && (!shop || dx !== valleyShopNear({ zone, x, z }, world.get(plot, Trail)!.market, valleyAtmosphere(tick).phase))) return;
        const avatar = world.storage(Avatar);
        const selection = values.slice(2);
        const fields = home ? lookFields : shop!.kind === "salon"
            ? [...shopFields.salon, "independentHair" as const] : [...shopFields.tailor, "independentShoes" as const];
        for (const field of fields) avatar[field].set(seat, selection[lookFields.indexOf(field)]!);
    },
    [Action.Explore]: ({ world, seat, plot, x, z, zone }) => {
        const { discovered, market } = world.get(plot, Trail)!;
        const found = landmarkNear(zone, x, z, discovered);
        if (found < 0) return;
        world.storage(Trail).discovered.set(plot, discovered | (1 << found));
        if (regionLandmarks[found] === RIVER_DYE_TERRACES) world.storage(Trail).market.set(plot, market | Market.Dye);
        grantPath(world, seat, "explorer", 4, 15);
    },
    [Action.Move]: move,
    [Action.Run]: move,
};

/** Dispatch a validated valley action outside active creature battles. */
export function applyValleyAction(world: World, seat: number, plot: number, tick: number, values: readonly number[], requestId = 0) {
    const ctx = valleyContext(world, seat, plot, tick, values, requestId);
    const handler = worldHandlers[ctx.action] ?? gatherHandlers[ctx.action] ?? townHandlers[ctx.action];
    if (handler) return handler(ctx);
    if (ctx.zone !== Zone.Farm) return;
    (farmHandlers[ctx.action] ?? applyStoryAction)(ctx);
}
