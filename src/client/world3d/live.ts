import { bellSites } from "../../domain/bell";
import { Ferry, ferryCrossings, ferrySites } from "../../domain/ferry-quest";
import { gardenGrowth, gardenSeed, GardenStage } from "../../domain/garden";
import { felledIn } from "../../domain/grove";
import { COTTAGE, CROP_TILE, decodeDecor, FORAGE_SPOTS, GARDEN_PLOTS, homeFarm, regionLandmarks, SEEDS, SPAWN_TILES, TOWN_BUILDINGS, type Tile, Zone } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { activeWildSpawns } from "../../domain/progression";
import { species } from "../../domain/species";
import { Channel, CROSSING, distance, DRY_BED, FARM_CHANNEL, Form, IONA, OFFERING_STONE, REED_BANK, SLUICE, Stage, type StoryState, TRACKS } from "../../domain/story";
import { SupperStep, supperTile } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { trailhead } from "../../domain/valley-gates";
import { districts, shopTile, worldTile } from "../../domain/valley-map";
import { gardenWalls, nightStalls } from "../../domain/willowbank";
import { farmFedBanks, rillkinBank } from "./farm-banks";
import type { SceneState } from "./scene-state";
import { type Villager, villagers } from "./villagers";
import { willowBuildings, willowHouseAtNight } from "./willow-houses";
import type { PropName } from "./prop-shapes";

/** The game state that decides which pieces stand in a district. */
export type LiveView = Pick<SceneState,
    "zone" | "marker" | "garden" | "decor" | "showcaseSlot" | "lessons" | "supper" | "supperSpot" | "supperProposal" | "bellSite" | "homeEcho" | "collectedForage" | "pickups" | "felled" | "town" | "timeMode" | "weatherMode" | "story" | "view" | "market" | "ferry" | "avatars">;

export type LiveMesh = `prop:${PropName}` | `creature:${string}` | `villager:${Villager}`;
/** `bob` floats a find up and down. `wander` walks a creature around its tile with small hops. */
type LiveMotion = "still" | "bob" | "wander";

/** One piece that follows game state: a villager, a creature or an interactive prop. */
export type LivePiece = {
    /** Stable across refreshes, so a piece that stays keeps its entity. */
    readonly key: string;
    readonly mesh: LiveMesh;
    readonly label?: string;
    readonly labelHeight?: number;
    readonly labelOffset?: number;
    /** World position of the foot point. The ground gives the height. */
    readonly x: number;
    readonly z: number;
    readonly yaw: number;
    readonly scale: number;
    readonly motion: LiveMotion;
    /** Offsets the motion, so neighbors do not move in step. */
    readonly phase: number;
};

type Placement = Partial<Pick<LivePiece, "yaw" | "scale" | "motion" | "phase" | "label" | "labelHeight" | "labelOffset">>;
type Add = (key: string, mesh: LiveMesh, tile: Tile, placement?: Placement) => void;

/** The most live pieces one district may show. The unit test checks every district against it. */
export const liveBudget = 96;

/** World units per creature model unit. The first story form is smaller than the rest. */
const CREATURE_SCALE = 0.4, RILLKIN_SCALE = 0.33;
/** A creature, or a villager with heading 0, looks this way: toward the default camera. */
const FACING = Math.PI / 4;
const storyForms = ["rillkin", "reedwake", "rainmantle"] as const;
/** Villagers share the interaction tile but stand off its walking centerline. */
const stageOffset: Partial<Record<Villager, Tile>> = { iona: [-0.35, 0], ellis: [0.24, 0.22], vera: [0.35, -0.07] };

/**
 * Every live piece of one district for the given state. Pure and deterministic, so co-op players see
 * the same valley. Pieces past `liveBudget` are dropped.
 */
export function livePieces(view: LiveView, zone: number): LivePiece[] {
    const out: LivePiece[] = [];
    const add: Add = (key, mesh, [x, z], placement = {}) => {
        if (out.length >= liveBudget) return;
        const [wx, wz] = worldTile(zone, x, z);
        out.push({ key: `${zone}:${key}`, mesh, x: wx + 0.5, z: wz + 0.5, yaw: 0, scale: 1, motion: "still", phase: 0, ...placement });
    };
    const villager = (role: Villager, [x, z]: Tile) => {
        const [dx, dz] = stageOffset[role] ?? [0, 0];
        add(`villager:${role}`, `villager:${role}`, [x + dx, z + dz], { yaw: FACING + villagers[role].heading * (Math.PI / 2) });
    };

    if (zone === Zone.Farm) farmPieces(view, add, villager);
    if (view.marker && zone === view.zone) add("marker", "prop:marker", view.marker, { motion: "bob" });
    for (const building of TOWN_BUILDINGS) {
        if (building.zone === zone && zone !== Zone.Willowbank && view.town[building.id]) add(`town:${building.id}`, `prop:town-${building.id}`, building.tile);
    }
    if (zone === trailhead.zone) {
        const [x, z] = trailhead.tile;
        // Set the post near the grass corner, clear of the walking center of every tile.
        add("trailhead", "prop:trailhead", [x - 0.38, z + 0.38], { yaw: Math.PI / 2, scale: 0.85 });
    }
    regionLandmarks.forEach((landmark, index) => {
        if (landmark.zone === zone) add(`landmark:${index}`, `prop:landmark-${index}`, landmark.tile, { yaw: FACING });
    });
    if (zone === Zone.Willowbank) {
        const phase = willowHouseAtNight(view) ? 2 : 0;
        for (const [index, [parcel, , upgrade, flag]] of willowBuildings.entries()) {
            const [x, z] = parcel.tile, [width, depth] = parcel.size;
            const stage = upgrade && flag && view.town[flag] ? 1 : 0;
            add(`willow:${index}`, `prop:willow-${index}-${stage}`, [x + width / 2 - 0.5, z + depth / 2 - 0.5], { yaw: parcel.face === "court-x" ? Math.PI / 2 : 0 });
        }
        for (const [index, tile] of gardenWalls.entries()) add(`garden-wall:${index}`, "prop:garden-wall", tile, { yaw: Math.PI / 2 });
        // The board stands on the court-facing edge of the first stall's fixed footprint.
        const [boardX, boardZ] = nightStalls[0];
        add("delivery-board", "prop:delivery-board", [boardX, boardZ + 0.42]);
        if (view.supper >= SupperStep.Bowl) {
            add("bowl", "prop:supper-bowl", [boardX - 1.4, boardZ + 0.46], { label: "Iona’s bowl", labelHeight: 0.72 });
        }
        if (phase && view.market === Market.Open) for (const [index, tile] of nightStalls.entries()) add(`stall:${index}`, "prop:stall", tile, { yaw: Math.PI / 2 });
        for (const [index, role] of (["ellis", "vera"] as const).entries()) villager(role, shopTile(index, view.market, phase)!);
        if (view.town.cottage) villager("nessa", [26, 12]);
        if (view.ferry === Ferry.Ridge) add("signal", "prop:signal", ferryCrossings.ridge.from);
    }
    if (zone === Zone.LanternReach) {
        villager("nessa", ferrySites.nessa.tile);
        if (view.ferry === Ferry.Search) add("lens", "prop:lens", ferrySites.lens.tile);
        if (view.ferry === Ferry.Creek) add("signal", "prop:signal", ferryCrossings.creek.from);
    }
    if (zone === Zone.Mistwood) {
        villager("alder", ferrySites.alder.tile);
        if (view.ferry === Ferry.Creek) add("signal", "prop:signal", ferryCrossings.creek.to);
        if (view.ferry === Ferry.Ridge) add("signal", "prop:signal", ferryCrossings.ridge.to);
    }
    FORAGE_SPOTS.forEach((spot, index) => {
        if (spot.zone !== zone || (view.collectedForage & (1 << index)) || ("rainOnly" in spot && view.weatherMode !== "rain")) return;
        add(`forage:${index}`, index % 2 ? "prop:forage-1" : "prop:forage-0", spot.tile, { motion: "bob", phase: index });
    });
    PICKUPS.forEach((pickup, index) => {
        if (pickup.zone !== zone || (view.pickups & (1 << index))) return;
        add(`pickup:${index}`, `prop:pickup-${pickup.reward.kind}`, pickup.tile, { yaw: index, phase: index });
    });
    for (const index of felledIn(view.felled, zone)) {
        const tree = districts[zone]?.trees[index];
        // Tree positions are continuous tile coordinates, so undo the tile-center shift.
        if (tree) add(`stump:${index}`, "prop:stump", [tree[0] - 0.5, tree[1] - 0.5]);
    }
    for (const [spawn, { speciesIndex, tile }] of activeWildSpawns(zone, view.weatherMode, view.timeMode).entries()) {
        const model = species[speciesIndex];
        if (!model) continue;
        add(`wild:${speciesIndex}:${spawn}`, `creature:${model.key}`, tile,
            { yaw: FACING, scale: CREATURE_SCALE, motion: "wander", phase: speciesIndex * 1.9 + spawn * 0.7 });
    }
    return out;
}

function farmPieces(view: LiveView, add: Add, villager: (role: Villager, tile: Tile) => void) {
    add("cottage", "prop:cottage", [COTTAGE.x + COTTAGE.width / 2 - 0.5, COTTAGE.z + COTTAGE.depth / 2 - 0.5]);
    view.garden.forEach((value, index) => {
        const tile = GARDEN_PLOTS[index];
        if (!tile) return;
        const seed = gardenSeed(value);
        const mesh = !value || !SEEDS[seed] ? "plot" : gardenGrowth(value) >= GardenStage.Ripe ? `crop-${seed}` as const : gardenGrowth(value) > GardenStage.Planted ? "young" : "sprout";
        add(`plot:${index}`, `prop:${mesh}`, tile);
    });
    view.decor.forEach((encoded, index) => {
        const item = decodeDecor(encoded);
        if (!item) return;
        add(`decor:${index}`, `prop:decor-${item.kind as 0 | 1 | 2 | 3}`, item.tile);
        if (view.showcaseSlot === index) {
            add(`showcase:${encoded}`, "prop:showcase", item.tile, { motion: "bob", yaw: FACING, label: item.name, labelOffset: 26 });
        }
    });
    if (view.lessons) {
        const [x, z] = SPAWN_TILES[0];
        add("lesson-book", "prop:lesson-book", [x + 0.44, z - 0.43], { yaw: FACING, label: "Lesson book", labelHeight: 0.9 });
    }
    const spot = view.supperSpot || view.supperProposal;
    if (spot) {
        const [x, z] = supperTile(spot);
        const label = !view.supperSpot ? "Proposed supper" : view.supper === SupperStep.Tart ? "Supper · Moonberry Tart" : "Supper invitation";
        add("supper", "prop:invitation", [x + 0.35, z + 0.32], { yaw: FACING, label, labelHeight: 0.78 });
    }
    if (view.view !== "harvested") add("golden-crop", "prop:golden-crop", CROP_TILE);
    const { story } = view;
    if (!story) return;
    villager("iona", IONA);
    add("offering-stone", story.stage === Stage.Waiting ? "prop:offering-stone-fed" : "prop:offering-stone", OFFERING_STONE);
    add("sluice", "prop:sluice", SLUICE);
    storyMarks(story, add);
    const bell = bellSites.find(site => site.id === view.bellSite);
    if (bell) {
        const [x, z] = bell.tile;
        add("bell", "prop:bell-post", [x - 0.39, z + 0.25], { yaw: FACING, label: "Answering bell", labelHeight: 1.25 });
    }
    if (story.stage < Stage.Offering) return;
    const skittish = story.stage < Stage.Sluice && [...view.avatars.values()].some((track) => distance(track.x, track.z, OFFERING_STONE) <= 1);
    const home = story.stage < Stage.Sluice ? (skittish ? SLUICE : OFFERING_STONE)
        : story.stage < Stage.Dusk ? SLUICE
        : story.form === Form.Reedwake ? REED_BANK
        : story.stage === Stage.Complete ? DRY_BED : rillkinBank(story) ?? FARM_CHANNEL;
    // The creature stands beside its tile's prop, not inside it.
    add("story-creature", `creature:${storyForms[story.form] ?? "rillkin"}`, [home[0] + 0.32, home[1] + 0.18],
        { yaw: FACING, scale: story.form === Form.Rillkin ? RILLKIN_SCALE : CREATURE_SCALE, motion: "bob",
            label: view.homeEcho, labelHeight: 0.9 });
}

/**
 * The chapter's marks on the farm ground: the fed channel with Iona's delivery sign, the creature's tracks,
 * Reedwake's crossing and the watered dry bed.
 */
function storyMarks(story: StoryState, add: Add) {
    const morning = story.stage >= Stage.Morning;
    for (const { tile: [x, z], alongX } of farmFedBanks(story)) {
        // The creek already draws the water of a fed tile inside it. On a garden bed the water lies over the furrows.
        if (homeFarm.terrain.is(x, z, "water")) continue;
        const bed = GARDEN_PLOTS.some(([px, pz]) => px === x && pz === z);
        add(`fed:${x},${z}`, bed ? "prop:fed-bed" : "prop:fed-channel", [x, z], { yaw: alongX ? 0 : Math.PI / 2 });
    }
    if (morning && story.channel === Channel.Farm) add("delivery", "prop:delivery-sign", [FARM_CHANNEL[0] - 0.36, FARM_CHANNEL[1] - 0.4]);
    if (story.stage === Stage.Tracks) add("tracks", "prop:tracks", TRACKS, { yaw: -Math.PI / 6 });
    // Fresh tracks on the reed bank run beside the fed channel, toward the far bank.
    else if (morning && story.channel === Channel.Clearing) add("tracks", "prop:tracks", [REED_BANK[0] - 0.3, REED_BANK[1]], { yaw: -Math.PI / 2 });
    if (story.stage !== Stage.Complete) return;
    if (story.form === Form.Reedwake) {
        add("crossing-bank", "prop:crossing-bank", REED_BANK);
        add("crossing", "prop:crossing-stones", CROSSING);
    }
    if (story.form === Form.Rainmantle) add("watered-bed", "prop:watered-bed", DRY_BED);
}

const emptyView: LiveView = {
    zone: -1, garden: GARDEN_PLOTS.map(() => 0), decor: [], collectedForage: 0, pickups: 0, felled: [], town: { bistro: 1, atelier: 1, greenhouse: 1, pavilion: 1, cottage: 1 },
    timeMode: "day", weatherMode: "rain", story: { stage: 0, channel: 0, form: 0, experience: 0, proposal: 0 }, view: "ready", market: 0, ferry: 0, lessons: 0, supper: 0, supperSpot: 0, supperProposal: 0, bellSite: 0, avatars: new Map(),
};

/**
 * World tiles of a district where a prop can stand, whatever the state: plots, finds, landmarks, story
 * props and buildings. The detail generators keep grass off them.
 */
export function propTiles(zone: number): ReadonlySet<string> {
    return new Set(livePieces(emptyView, zone).filter(({ mesh }) => mesh.startsWith("prop:")).map(({ x, z }) => `${Math.floor(x)},${Math.floor(z)}`));
}
