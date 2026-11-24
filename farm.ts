import { component, u32 } from "@dylanebert/shallot/ecs";
import {
    type Game,
    IntentSender,
    Replicate,
    ReplicationReceiver,
} from "@dylanebert/shallot/multiplayer";
import { isNearCrop, isWalkable, SPAWN_TILES } from "./map";

const Plot = component("FarmPlot", { harvested: u32 });
const Avatar = component("FarmAvatar", { slot: u32, x: u32, z: u32 });
const Inventory = component("FarmInventory", { crops: u32 });
const MoveClock = component("FarmMoveClock", { nextTick: u32 });
const slots = SPAWN_TILES.map((_, slot) => slot);
const schema = [Plot, Avatar, Inventory];
const Action = { Harvest: 0, Move: 1 } as const;
const MOVE_INTERVAL = 9;

export type PlayerPosition = { slot: number; x: number; z: number };
type FarmSnapshot = {
    harvested: boolean;
    crops: number;
    ownSlot: number;
    canReachCrop: boolean;
    players: PlayerPosition[];
};

type FarmClient = {
    update(): void;
    move(dx: number, dz: number): void;
    harvest(): void;
    snapshot(): FarmSnapshot | undefined;
};

export const FarmSession = { create: (): { client?: FarmClient } => ({}) };

export const farm: Game = {
    plugins: [{ name: "Farm", components: [...schema, MoveClock] }],
    schema,
    maxClients: slots.length,
    reconnectMs: 10_000,
    onCreate(world) {
        const plot = world.create();
        world.add(plot, Plot);
        world.add(plot, Replicate);
    },
    onJoin(world, seat) {
        const occupied = new Set(
            Array.from(world.query([Avatar]), (eid) => world.get(eid, Avatar)!.slot),
        );
        const slot = slots.find((candidate) => !occupied.has(candidate));
        if (slot === undefined) throw new Error("No farm seat is available.");
        const [x, z] = SPAWN_TILES[slot]!;
        world.add(seat, Avatar, { slot, x, z });
        world.add(seat, MoveClock);
        world.add(seat, Inventory);
        world.add(seat, Replicate, { rule: slot + 1 });
    },
    rules(world, seat) {
        const slot = world.get(seat, Avatar)!.slot;
        return [
            new Map([[seat, [Plot]]]),
            ...slots.map((owner) => new Map([[seat, owner === slot ? [Avatar, Inventory] : [Avatar]]])),
        ];
    },
    validateIntent(_world, _seat, record) {
        if (record.kind !== "operation" || record.text !== undefined) return false;
        const [action, dx, dz] = record.values;
        if (action === Action.Harvest) return record.values.length === 1;
        return action === Action.Move && record.values.length === 3 &&
            Number.isInteger(dx) && Number.isInteger(dz) &&
            Math.abs(dx!) + Math.abs(dz!) === 1;
    },
    applyIntent(world, seat, tick, operations) {
        for (const operation of operations) {
            if (operation.tick !== tick) continue;
            const [action, dx, dz] = operation.values;
            const { x, z } = world.get(seat, Avatar)!;
            if (action === Action.Move) {
                if (tick < world.get(seat, MoveClock)!.nextTick) continue;
                const nextX = x + dx!;
                const nextZ = z + dz!;
                if (!isWalkable(nextX, nextZ)) continue;
                const positions = world.storage(Avatar);
                positions.x.set(seat, nextX);
                positions.z.set(seat, nextZ);
                world.storage(MoveClock).nextTick.set(seat, tick + MOVE_INTERVAL);
            } else if (isNearCrop(x, z)) {
                const [plot] = world.query([Plot]);
                if (plot === undefined || world.get(plot, Plot)!.harvested) continue;
                world.storage(Plot).harvested.set(plot, 1);
                world.storage(Inventory).crops.set(seat, 1);
            }
        }
    },
    onClient(world, connection) {
        const receiver = new ReplicationReceiver(world, schema, connection);
        const sender = new IntentSender(connection);
        const send = (values: number[]) => {
            if (receiver.confirmed < 0) return;
            sender.record(receiver.confirmed + 2, "operation", values);
            sender.flush();
        };
        world.resource(FarmSession).client = {
            update() {
                sender.flush(receiver.flush());
            },
            move(dx, dz) {
                send([Action.Move, dx, dz]);
            },
            harvest() {
                send([Action.Harvest]);
            },
            snapshot() {
                const [plot] = world.query([Plot]);
                const [seat] = world.query([Inventory, Avatar]);
                if (plot === undefined || seat === undefined) return;
                const own = world.get(seat, Avatar)!;
                return {
                    harvested: world.get(plot, Plot)!.harvested !== 0,
                    crops: world.get(seat, Inventory)!.crops,
                    ownSlot: own.slot,
                    canReachCrop: isNearCrop(own.x, own.z),
                    players: Array.from(world.query([Avatar]), (eid) => world.get(eid, Avatar)!),
                };
            },
        };
    },
};
