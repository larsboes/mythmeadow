import { component, text, u32 } from "@dylanebert/shallot/ecs";
import {
    type Game,
    IntentSender,
    Replicate,
    ReplicationReceiver,
} from "@dylanebert/shallot/multiplayer";
import { cleanIonaLine, IONA_LINE_BYTES, ionaMemory, type IonaWriter } from "./iona";
import { isNearCrop, isWalkable, SPAWN_TILES } from "./map";
import {
    Channel, CROSSING, distance, Form, IONA, OFFERING_STONE, SLUICE, Stage,
    StoryAction, storyChoices, type StoryState,
} from "./story";

const Plot = component("FarmPlot", { harvested: u32 });
const Story = component("ValleyStory", { stage: u32, channel: u32, form: u32, experience: u32, proposal: u32 });
const IonaAside = component("IonaAside", { stage: u32, line: text(IONA_LINE_BYTES) });
const Avatar = component("FarmAvatar", { slot: u32, x: u32, z: u32 });
const Inventory = component("FarmInventory", { crops: u32 });
const MoveClock = component("FarmMoveClock", { nextTick: u32 });
const slots = SPAWN_TILES.map((_, slot) => slot);
const schema = [Plot, Avatar, Inventory, Story, IonaAside];
const Action = { Harvest: 0, Move: 1 } as const;
const MOVE_INTERVAL = 9;

export type PlayerPosition = { slot: number; x: number; z: number };
type FarmSnapshot = {
    harvested: boolean;
    crops: number;
    ownSlot: number;
    canReachCrop: boolean;
    players: PlayerPosition[];
    story: StoryState;
    ionaAside?: string;
};

type FarmClient = {
    update(): void;
    move(dx: number, dz: number): void;
    harvest(): void;
    storyAction(id: number): void;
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
        world.add(plot, Story);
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
            new Map([[seat, [Plot, Story, IonaAside]]]),
            ...slots.map((owner) => new Map([[seat, owner === slot ? [Avatar, Inventory] : [Avatar]]])),
        ];
    },
    validateIntent(_world, _seat, record) {
        if (record.kind !== "operation" || record.text !== undefined) return false;
        const [action, dx, dz] = record.values;
        if (action === Action.Harvest || Object.values(StoryAction).some((id) => id === action))
            return record.values.length === 1;
        return action === Action.Move && record.values.length === 3 &&
            Number.isInteger(dx) && Number.isInteger(dz) &&
            Math.abs(dx!) + Math.abs(dz!) === 1;
    },
    onLeave(world, seat) {
        const [plot] = world.query([Plot, Story]);
        if (plot !== undefined && world.get(plot, Story)!.stage < Stage.Waiting &&
                world.get(seat, Inventory)?.crops) {
            world.storage(Plot).harvested.set(plot, 0);
        }
    },
    applyIntent(world, seat, tick, operations) {
        const [plot] = world.query([Plot, Story]);
        if (plot === undefined) return;
        for (const operation of operations) {
            if (operation.tick !== tick) continue;
            const [action, dx, dz] = operation.values;
            const { x, z } = world.get(seat, Avatar)!;
            const story = world.get(plot, Story)!;
            const inventory = world.get(seat, Inventory)!;
            const state = world.storage(Story);
            if (action === Action.Move) {
                if (tick < world.get(seat, MoveClock)!.nextTick) continue;
                const nextX = x + dx!;
                const nextZ = z + dz!;
                const crossing = story.stage === Stage.Complete && story.form === Form.Reedwake &&
                    nextX === CROSSING[0] && nextZ === CROSSING[1];
                const landmark = [IONA, OFFERING_STONE, SLUICE].some(
                    ([tx, tz]) => tx === nextX && tz === nextZ,
                );
                if (!crossing && (!isWalkable(nextX, nextZ) || landmark)) continue;
                const positions = world.storage(Avatar);
                positions.x.set(seat, nextX);
                positions.z.set(seat, nextZ);
                world.storage(MoveClock).nextTick.set(seat, tick + MOVE_INTERVAL);
                if (story.stage === Stage.Waiting) {
                    const tooClose = Array.from(world.query([Avatar])).some((peer) => {
                        const player = world.get(peer, Avatar)!;
                        return distance(player.x, player.z, OFFERING_STONE) <= 1;
                    });
                    if (!tooClose) state.stage.set(plot, Stage.Sluice);
                }
                continue;
            }
            if (action === Action.Harvest) {
                if (!isNearCrop(x, z) || world.get(plot, Plot)!.harvested) continue;
                world.storage(Plot).harvested.set(plot, 1);
                world.storage(Inventory).crops.set(seat, 1);
                continue;
            }
            if (!storyChoices(story, x, z, inventory.crops).some((entry) => entry.id === action && entry.enabled))
                continue;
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
            storyAction(id) {
                send([id]);
            },
            snapshot() {
                const [plot] = world.query([Plot, Story]);
                const [seat] = world.query([Inventory, Avatar]);
                if (plot === undefined || seat === undefined) return;
                const own = world.get(seat, Avatar)!;
                const story = world.get(plot, Story)!;
                const aside = world.get(plot, IonaAside);
                return {
                    harvested: world.get(plot, Plot)!.harvested !== 0,
                    crops: world.get(seat, Inventory)!.crops,
                    ownSlot: own.slot,
                    canReachCrop: isNearCrop(own.x, own.z),
                    story,
                    ionaAside: aside?.stage === story.stage ? aside.line : undefined,
                    players: Array.from(world.query([Avatar]), (eid) => world.get(eid, Avatar)!),
                };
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
