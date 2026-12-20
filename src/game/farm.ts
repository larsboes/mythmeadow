import type { World } from "@dylanebert/shallot/ecs";
import { type Game, IntentSender, Replicate, ReplicationReceiver, type ReplicatedRows } from "@dylanebert/shallot/multiplayer";
import { readWardrobe, lookFields } from "../domain/characters";
import { cleanIonaLine, ionaMemory, type IonaWriter } from "../domain/iona";
import { SPAWN_TILES } from "../domain/map";
import { battleDefaults } from "../domain/progression";
import { Stage } from "../domain/story";
import { TICKS_PER_SECOND } from "../domain/valley-events";
import { hatchEggs } from "./breeding";
import { applyFarmIntent, buildFarmSnapshot, validateFarmIntent } from "./handlers";
import {
    Action, Avatar, Bell, Supper, School, Bonds, CreatureTraining, DecorState, DishBoost, EncounterWins, FarmSession, ForageState,
    GardenPlots, Grove, Incubation, Inventory, IonaAside, LegendaryRecord, MoveClock, MoveIn, PlayerStats, Plot, Restore, Roster,
    schema, Showcase, slots, Story, TownState, Trail, Waypoint, type FarmSnapshot, type PlayerPosition,
} from "./schema";

export { FarmSession, type PlayerPosition };

function sameReplicatedRows(previous: ReplicatedRows | undefined, next: ReplicatedRows) {
    if (previous === next) return true;
    if (previous?.size !== next.size) return false;
    // Shallot shares rows that were untouched by a delta.
    for (const [id, row] of next) if (previous.get(id) !== row) return false;
    return true;
}

// Held seats skip onSend. Resume records the current world before another tick can run.
function updateRoomClock(world: World) {
    const tick = world.time.fixedTick;
    const [plot] = world.query([Trail]);
    if (plot === undefined) return;
    const clock = Math.floor(tick / TICKS_PER_SECOND) * TICKS_PER_SECOND;
    if (world.get(plot, Trail)!.clock !== clock) world.storage(Trail).clock.set(plot, clock);
    const showcase = world.get(plot, Showcase);
    if (showcase && tick >= showcase.until) world.remove(plot, Showcase);

    // Seat deadlines can fall between shared clock updates.
    for (const seat of world.query([Waypoint, DishBoost])) {
        const { until } = world.get(seat, Waypoint)!;
        if (until && tick >= until) world.storage(Waypoint).until.set(seat, 0);
        const boost = world.get(seat, DishBoost)!;
        if (boost.kind && tick >= boost.endTick) world.add(seat, DishBoost, { kind: 0, endTick: 0 });
    }
}

export const farm: Game = {
    plugins: [{ name: "Farm", components: [...schema, Restore] }],
    schema,
    maxClients: slots.length,
    reconnectMs: 10_000,
    onCreate(world) {
        world.addSystem({ name: "RoomClock", group: "fixed", update: updateRoomClock });
        world.addSystem({ name: "HatchEggs", group: "fixed", update: hatchEggs });
        const plot = world.create();
        world.add(plot, Plot);
        world.add(plot, Story);
        world.add(plot, Bell);
        world.add(plot, Supper);
        world.add(plot, School);
        world.add(plot, Trail);
        world.add(plot, GardenPlots);
        world.add(plot, ForageState);
        world.add(plot, DecorState);
        world.add(plot, TownState);
        world.add(plot, MoveIn);
        world.add(plot, Grove);
        world.add(plot, Replicate);
    },
    onJoin(world, seat) {
        const occupied = new Set(Array.from(world.query([Avatar]), (eid) => world.get(eid, Avatar)!.slot));
        const slot = slots.find((candidate) => !occupied.has(candidate));
        if (slot === undefined) throw new Error("No farm seat is available.");
        const [x, z] = SPAWN_TILES[slot]!;
        world.add(seat, Avatar, { slot, x, z, appearance: slot });
        world.add(seat, MoveClock);
        world.add(seat, Restore);
        world.add(seat, Waypoint);
        world.add(seat, Inventory);
        world.add(seat, DishBoost);
        world.add(seat, PlayerStats);
        world.add(seat, Bonds);
        world.add(seat, CreatureTraining, battleDefaults);
        world.add(seat, Roster);
        world.add(seat, EncounterWins);
        world.add(seat, LegendaryRecord);
        world.add(seat, Replicate, { rule: slot + 1 });
    },
    rules(world, seat) {
        const slot = world.get(seat, Avatar)!.slot;
        const publicSeat = [Avatar, Waypoint];
        const ownSeat = [...publicSeat, Inventory, CreatureTraining, Roster, EncounterWins, PlayerStats, Bonds, DishBoost, Incubation, LegendaryRecord, MoveClock];
        return [
            new Map([[seat, [Plot, Story, IonaAside, Trail, GardenPlots, ForageState, DecorState, TownState, MoveIn, Grove, Showcase, Bell, Supper, School]]]),
            ...slots.map((owner) => new Map([[seat, owner === slot ? ownSeat : publicSeat]])),
        ];
    },
    validateIntent(_world, _seat, record) {
        return validateFarmIntent(record);
    },
    onLeave(world, seat) {
        const [plot] = world.query([Plot, Story]);
        if (plot === undefined) return;
        const leaving = world.get(seat, Avatar)!.slot + 1;
        if (world.get(plot, Bell)!.bellSender === leaving) world.storage(Bell).bellSender.set(plot, 0);
        if (world.get(plot, Trail)!.cropVolunteer === leaving) {
            world.storage(Trail).cropVolunteer.set(plot, 0);
        }
        const inventory = world.get(seat, Inventory);
        if (inventory?.selected && inventory.crops && world.get(plot, Story)!.stage < Stage.Waiting) {
            world.storage(Plot).harvested.set(plot, 0);
        }
    },
    applyIntent(world, seat, tick, operations) {
        applyFarmIntent(world, seat, tick, operations);
    },
    onClient(world, connection) {
        let appliedRows: ReplicatedRows | undefined;
        let appliedGeneration: number | undefined;
        let snapshotRows: ReplicatedRows | undefined;
        let snapshot: FarmSnapshot | undefined;
        const receiver = new ReplicationReceiver(world, schema, connection, (_tick, rows) => {
            appliedRows = rows;
            appliedGeneration = connection.generation;
        });
        const sender = new IntentSender(connection);
        const moveClock = () => {
            const [seat] = world.query([MoveClock]);
            return seat === undefined ? undefined : world.get(seat, MoveClock);
        };
        let futureMove: { tick: number; generation: typeof connection.generation } | undefined;
        const send = (values: number[], tick = receiver.confirmed + 2) => {
            if (receiver.confirmed < 0 || connection.closed || appliedGeneration !== connection.generation) return;
            const op = sender.record(tick, "operation", values);
            sender.flush();
            return op.id;
        };
        world.resource(FarmSession).client = {
            update() { sender.flush(receiver.flush()); },
            move(dx, dz, running = false) {
                const generation = connection.generation;
                // Slow solo frames and packet bunching can make wall-clock pacing run ahead of the room.
                // Target the first legal tick, but don't pile requests behind a future step.
                if (futureMove && futureMove.generation === generation && receiver.confirmed < futureMove.tick) return;
                const earliest = receiver.confirmed + 2;
                const tick = Math.max(earliest, moveClock()?.nextTick ?? 0);
                const id = send([running ? Action.Run : Action.Move, dx, dz], tick);
                if (id === undefined) return;
                if (tick > earliest) futureMove = { tick, generation };
                const connectionCurrent = () => !connection.closed && connection.generation === generation && receiver.confirmed >= 0;
                return { connectionCurrent, cooldownRejected: () => connectionCurrent() && moveClock()?.cooldownRejectedId === id };
            },
            harvest() { send([Action.Harvest]); },
            chooseAppearance(appearance, selection = {}) {
                const style = readWardrobe(selection);
                send([Action.Appearance, appearance, ...lookFields.map((field) => style[field])]);
            },
            restyle(shop, style) { send([Action.Restyle, shop, ...lookFields.map((field) => style[field])]); },
            train(action, target) { send(target === undefined ? [action] : [action, target]); },
            breed(first, second) { send([Action.Breed, first, second]); },
            explore() { send([Action.Explore]); },
            storyAction(id) { send([id]); },
            plant(plotIdx, seedType) { send([Action.Plant, plotIdx, seedType]); },
            water(plotIdx) { send([Action.Water, plotIdx]); },
            harvestPlot(plotIdx) { send([Action.HarvestPlot, plotIdx]); },
            forage() { send([Action.Forage]); },
            fish() { send([Action.Fish]); },
            chopTree() { send([Action.ChopTree]); },
            openPickup() { send([Action.OpenPickup]); },
            craftCharm(tier) { send([Action.CraftCharm, tier]); },
            placeDecor(decorType) { send([Action.PlaceDecor, decorType]); },
            showDecor(slot, word) { send([Action.ShowDecor, slot, word]); },
            feedCompanion() { send([Action.FeedCompanion]); },
            sellCrop() { send([Action.SellCrop]); },
            fulfillRequest() { send([Action.FulfillRequest]); },
            buildTown(idx) { send([Action.BuildTown, idx]); },
            declineMoveIn() { send([Action.DeclineMoveIn]); },
            giftNpc(npcIdx) { send([Action.GiftNpc, npcIdx]); },
            choosePartner(npcIdx) { send([Action.ChoosePartner, npcIdx]); },
            bondMoment(id) { send([Action.BondMoment, id]); },
            startBook() { send([Action.StartBook]); },
            proposeLesson(id) { send([Action.ProposeLesson, id]); },
            pinLesson(id) { send([Action.PinLesson, id]); },
            supperAction(action, spot) { send(spot === undefined ? [Action.Supper, action] : [Action.Supper, action, spot]); },
            bellAction(action) { send([Action.Bell, action]); },
            ferryAction(action) { send([Action.Ferry, action]); },
            donate() { send([Action.Donate]); },
            volunteerCrops(volunteer) { send([Action.VolunteerCrops, Number(volunteer)]); },
            travel(zone) { send([Action.Travel, zone]); },
            ping(zone) { send([Action.Ping, zone]); },
            battleSnack() { send([Action.BattleSnack]); },
            cook(recipeIdx) { send([Action.Cook, recipeIdx]); },
            serveDish(index) { send([Action.ServeDish, index]); },
            loadProfile(values) { send([Action.LoadProfile, ...values]); },
            loadHomestead(values) { send([Action.LoadHomestead, ...values]); },
            snapshot() {
                if (!appliedRows) return;
                if (!sameReplicatedRows(snapshotRows, appliedRows)) snapshot = buildFarmSnapshot(world, receiver.confirmed);
                snapshotRows = appliedRows;
                return snapshot;
            },
        };
    },
};

const DialogueAttempt = { create: () => ({ stage: -1 }) };

export function withIonaDialogue(write: IonaWriter): Game {
    return {
        ...farm,
        onSend(world) {
            const [plot] = world.query([Plot, Story]);
            if (plot === undefined) return;
            const story = world.get(plot, Story)!;
            const attempted = world.resource(DialogueAttempt);
            if (attempted.stage === story.stage) return;
            attempted.stage = story.stage;
            const memory = ionaMemory(story);
            if (!memory) return;

            const expectedStage = story.stage;
            const signal = AbortSignal.any([world.signal, AbortSignal.timeout(4500)]);
            void Promise.resolve().then(() => write(memory, signal)).then((value) => {
                if (signal.aborted || world.get(plot, Story)?.stage !== expectedStage) return;
                const line = cleanIonaLine(value);
                if (line) world.add(plot, IonaAside, { stage: expectedStage, line });
            }).catch(() => {});
        },
    };
}
