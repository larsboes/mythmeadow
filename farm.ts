import { component, text, u32 } from "@dylanebert/shallot/ecs";
import {
    type Game,
    IntentSender,
    Replicate,
    ReplicationReceiver,
} from "@dylanebert/shallot/multiplayer";
import { isCharacter, isWardrobe, readWardrobe, shopFields, wardrobeFields, type Wardrobe, type WardrobeField } from "./characters";
import { cleanIonaLine, IONA_LINE_BYTES, ionaMemory, type IonaWriter } from "./iona";
import {
    FARM_GATE, isNearCrop, isReachWalkable, isTrailWalkable, isWalkable, landmarkNear,
    REACH_ENTRY, SPAWN_TILES, TRAIL_CROSSING, TRAIL_GATE, WILLOW_EXIT, styleShopNear, styleShops, Zone,
} from "./map";
import { applyTraining, Result, species, TrainingAction, trainingDefaults, wildNear, type Training } from "./progression";
import {
    Channel, CROSSING, distance, Form, IONA, OFFERING_STONE, SLUICE, Stage,
    StoryAction, storyChoices, type StoryState,
} from "./story";

const Plot = component("FarmPlot", { harvested: u32 });
const Story = component("ValleyStory", { stage: u32, channel: u32, form: u32, experience: u32, proposal: u32 });
const IonaAside = component("IonaAside", { stage: u32, line: text(IONA_LINE_BYTES) });
const wardrobeComponents = Object.fromEntries(
    wardrobeFields.map((field) => [field, u32]),
) as Record<WardrobeField, typeof u32>;
const Avatar = component("FarmAvatar", {
    slot: u32, x: u32, z: u32, zone: u32, appearance: u32, activeCompanion: u32, ...wardrobeComponents,
});
const Trail = component("WillowbankTrail", { discovered: u32 });
const Inventory = component("FarmInventory", { crops: u32, selected: u32 });
const CreatureTraining = component("CreatureTraining", {
    owned: u32, earned: u32, partner: u32, mossXp: u32, glowXp: u32, cinderXp: u32,
    opponent: u32, result: u32, stamina: u32, rivalStamina: u32, turn: u32, focus: u32,
    signatureUsed: u32, lastDamage: u32, lastReply: u32, rewardXp: u32,
});
const MoveClock = component("FarmMoveClock", { nextTick: u32 });
const slots = SPAWN_TILES.map((_, slot) => slot);
const schema = [Plot, Avatar, Inventory, Story, IonaAside, Trail, CreatureTraining];
const Action = { Harvest: 0, Move: 1, Explore: 15, Appearance: 16, Restyle: 24 } as const;
const MOVE_INTERVAL = 9;

export type PlayerPosition = { slot: number; x: number; z: number; zone: number; appearance: number; activeCompanion: number } & Wardrobe;
type FarmSnapshot = {
    harvested: boolean;
    crops: number;
    ownSlot: number;
    selected: boolean;
    zone: number;
    discovered: number;
    canReachCrop: boolean;
    players: PlayerPosition[];
    story: StoryState;
    ionaAside?: string;
    training: Training;
};

type FarmClient = {
    update(): void;
    move(dx: number, dz: number): void;
    harvest(): void;
    chooseAppearance(appearance: number, style?: Partial<Wardrobe>): void;
    restyle(shop: number, style: Wardrobe): void;
    train(action: number, target?: number): void;
    explore(): void;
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
        world.add(plot, Trail);
        world.add(plot, Replicate);
    },
    onJoin(world, seat) {
        const occupied = new Set(
            Array.from(world.query([Avatar]), (eid) => world.get(eid, Avatar)!.slot),
        );
        const slot = slots.find((candidate) => !occupied.has(candidate));
        if (slot === undefined) throw new Error("No farm seat is available.");
        const [x, z] = SPAWN_TILES[slot]!;
        world.add(seat, Avatar, { slot, x, z, appearance: slot });
        world.add(seat, MoveClock);
        world.add(seat, Inventory);
        world.add(seat, CreatureTraining, trainingDefaults);
        world.add(seat, Replicate, { rule: slot + 1 });
    },
    rules(world, seat) {
        const slot = world.get(seat, Avatar)!.slot;
        return [
            new Map([[seat, [Plot, Story, IonaAside, Trail]]]),
            ...slots.map((owner) => new Map([[seat, owner === slot ? [Avatar, Inventory, CreatureTraining] : [Avatar]]])),
        ];
    },
    validateIntent(_world, _seat, record) {
        if (record.kind !== "operation" || record.text !== undefined) return false;
        const [action, dx, dz] = record.values;
        if (action === Action.Appearance) {
            const [, appearance, ...style] = record.values;
            return isCharacter(appearance) && isWardrobe(style);
        }
        if (action === Action.Restyle) {
            return Number.isInteger(dx) && dx! >= 0 && dx! < styleShops.length && isWardrobe(record.values.slice(2));
        }
        if (action === TrainingAction.Switch) return record.values.length === 2 &&
            Number.isInteger(dx) && dx! >= 0 && dx! < species.length;
        if (Object.values(TrainingAction).some((id) => id === action)) return record.values.length === 1;
        if (action === Action.Harvest || action === Action.Explore || Object.values(StoryAction).some((id) => id === action))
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
            const { x, z, zone } = world.get(seat, Avatar)!;
            const story = world.get(plot, Story)!;
            const inventory = world.get(seat, Inventory)!;
            const state = world.storage(Story);
            if (action === Action.Appearance) {
                if (!inventory.selected) {
                    const [, appearance, ...style] = operation.values;
                    const avatar = world.storage(Avatar);
                    avatar.appearance.set(seat, appearance!);
                    wardrobeFields.forEach((field, index) => avatar[field].set(seat, style[index]!));
                    world.storage(Inventory).selected.set(seat, 1);
                }
                continue;
            }
            const training = world.get(seat, CreatureTraining)!;
            if (Object.values(TrainingAction).some((id) => id === action)) {
                const next = applyTraining(training, action!, wildNear(zone, x, z), dx);
                if (next) {
                    world.add(seat, CreatureTraining, next);
                    if (next.owned && (!training.owned || next.partner !== training.partner))
                        world.storage(Avatar).activeCompanion.set(seat, next.partner + 1);
                }
                continue;
            }
            if (training.result === Result.Active) continue;
            if (action === Action.Restyle) {
                const shop = styleShops[dx!];
                if (inventory.selected && shop && dx === styleShopNear(zone, x, z)) {
                    const avatar = world.storage(Avatar);
                    const selection = operation.values.slice(2);
                    for (const field of shopFields[shop.kind]) avatar[field].set(seat, selection[wardrobeFields.indexOf(field)]!);
                }
                continue;
            }
            if (action === Action.Explore) {
                const discovered = world.get(plot, Trail)!.discovered;
                const found = landmarkNear(zone, x, z, discovered);
                if (found >= 0) world.storage(Trail).discovered.set(plot, discovered | (1 << found));
                continue;
            }
            if (action === Action.Move) {
                if (tick < world.get(seat, MoveClock)!.nextTick) continue;
                let nextX = x + dx!;
                let nextZ = z + dz!;
                let nextZone = zone;
                const hasCrossing = story.stage === Stage.Complete && story.form === Form.Reedwake;
                const at = (tile: readonly [number, number]) => x === tile[0] && z === tile[1];
                if (zone === Zone.Farm && at(FARM_GATE) && dz === 1) {
                    [nextX, nextZ] = TRAIL_GATE;
                    nextZone = Zone.Willowbank;
                } else if (zone === Zone.Willowbank && at(TRAIL_GATE) && dz === -1) {
                    [nextX, nextZ] = FARM_GATE;
                    nextZone = Zone.Farm;
                } else if (zone === Zone.Willowbank && at(WILLOW_EXIT) && dz === 1) {
                    [nextX, nextZ] = REACH_ENTRY;
                    nextZone = Zone.LanternReach;
                } else if (zone === Zone.LanternReach && at(REACH_ENTRY) && dz === -1) {
                    [nextX, nextZ] = WILLOW_EXIT;
                    nextZone = Zone.Willowbank;
                } else if (hasCrossing && zone === Zone.Farm && at(CROSSING) && dx === 1) {
                    [nextX, nextZ] = TRAIL_CROSSING;
                    nextZone = Zone.Willowbank;
                } else if (hasCrossing && zone === Zone.Willowbank && at(TRAIL_CROSSING) && dx === 1) {
                    [nextX, nextZ] = CROSSING;
                    nextZone = Zone.Farm;
                }
                if (nextZone === Zone.Farm) {
                    const crossing = hasCrossing && nextX === CROSSING[0] && nextZ === CROSSING[1];
                    const landmark = [IONA, OFFERING_STONE, SLUICE].some(
                        ([tx, tz]) => tx === nextX && tz === nextZ,
                    );
                    if (!crossing && (!isWalkable(nextX, nextZ) || landmark)) continue;
                } else if (!(nextZone === Zone.Willowbank ? isTrailWalkable(nextX, nextZ) :
                    isReachWalkable(nextX, nextZ))) continue;
                const positions = world.storage(Avatar);
                positions.x.set(seat, nextX);
                positions.z.set(seat, nextZ);
                if (nextZone !== zone) positions.zone.set(seat, nextZone);
                world.storage(MoveClock).nextTick.set(seat, tick + MOVE_INTERVAL);
                if (story.stage === Stage.Waiting) {
                    const tooClose = Array.from(world.query([Avatar])).some((peer) => {
                        const player = world.get(peer, Avatar)!;
                        return player.zone === Zone.Farm && distance(player.x, player.z, OFFERING_STONE) <= 1;
                    });
                    if (!tooClose) state.stage.set(plot, Stage.Sluice);
                }
                continue;
            }
            if (zone !== Zone.Farm) continue;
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
            chooseAppearance(appearance, selection = {}) {
                const style = readWardrobe(selection);
                send([Action.Appearance, appearance, ...wardrobeFields.map((field) => style[field])]);
            },
            restyle(shop, style) {
                send([Action.Restyle, shop, ...wardrobeFields.map((field) => style[field])]);
            },
            train(action, target) {
                send(target === undefined ? [action] : [action, target]);
            },
            explore() {
                send([Action.Explore]);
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
                    selected: world.get(seat, Inventory)!.selected !== 0,
                    zone: own.zone,
                    discovered: world.get(plot, Trail)!.discovered,
                    canReachCrop: own.zone === Zone.Farm && isNearCrop(own.x, own.z),
                    story,
                    training: world.get(seat, CreatureTraining)!,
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
