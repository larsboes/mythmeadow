import { eulerToQuat, MeshInstance, Transform } from "@dylanebert/shallot";
import { isLegendarySpecies } from "../../domain/legendary";
import { species } from "../../domain/species";
import { gaitFrame, gaitPose } from "../render/avatar/avatar-gait";
import type { RigPose } from "../render/avatar/avatar-rig";
import { avatarHeading, avatarLift, avatarPosition, avatarStrideActive, avatarStridePhase, type AvatarTrack } from "./avatar-motion";
import { LEVEL_HEIGHT } from "./scene-state";
import { avatarGaitFrames, type AvatarLooks, type LookMeshes } from "./avatar-looks";
import type { SkinnedLook } from "./avatar-skinned";
import { creatureMesh } from "./creature-meshes";
import { GARDEN_PLOTS, Zone } from "../../domain/map";
import { BED_TOP, DECK_TOP } from "./detail";
import { districtSampler } from "./district-meshes";
import { districtTile, districts } from "../../domain/valley-map";
import { spanAt } from "../../domain/terrain/spans";
import { Ground } from "../../domain/terrain/ground";
import type { SceneKit } from "./scene-kit";
import { world3dProfile } from "../scene-performance";
import { LEVEL_RISE } from "./terrain-mesh";
import { treadHeight } from "./stair-mesh";

const headingYaw = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;
/** A walker turns toward a new facing with this time constant in milliseconds, instead of snapping. */
const TURN_MS = 60;

/** The yaw a walker should face: along its current leg, or its heading when the step does not move it. */
function facingYaw(track: AvatarTrack, now: number) {
    if (track.corner) return headingYaw[avatarHeading(track, now)];
    const dx = track.x - track.fromX, dz = track.z - track.fromZ;
    return dx || dz ? Math.atan2(dx, dz) : headingYaw[track.direction];
}

/** Turn `from` toward `to` by `share` of the shorter way round. */
function turnToward(from: number, to: number, share: number) {
    const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + delta * share;
}
/** People, creatures and props carry their colors per vertex, so they share one white material. */
export const paintedLook = { color: [1, 1, 1, 1] as const, roughness: 0.7 };

/** How far behind its player a companion walks, and how far to the side, in tiles. */
const COMPANION_TRAIL = 0.55, COMPANION_SIDE = 0.18;
/** World units per creature model unit for a companion. Legendaries stand larger. */
const COMPANION_SCALE = 0.24, LEGENDARY_COMPANION_SCALE = 0.36;
/** The share of the remaining distance a companion closes each frame, so a turn looks soft. */
const COMPANION_EASE = 0.14;

type Companion = { readonly eid: number; readonly model: string; x: number; z: number };

/**
 * Add the height of raised planks or garden soil to the room's lift. Blend across a step
 * so the walker's feet and local marker stay together on the way up and down. On stone steps the
 * feet follow the treads instead of the room's even ramp.
 */
export function standingHeight(track: AvatarTrack, now: number, still: boolean): number {
    if (!track.deck && onStairs(track)) return stairStand(track, ...avatarPosition(track, now, still));
    const level = (avatarLift(track, now, still) / LEVEL_HEIGHT) * LEVEL_RISE;
    const from = surfaceRise(track.fromX, track.fromZ, track.fromLift);
    const to = surfaceRise(track.x, track.z, track.toLift);
    if (from === to) return level + to;
    const [x, z] = avatarPosition(track, now, still);
    const total = Math.abs(track.x - track.fromX) + Math.abs(track.z - track.fromZ);
    const progress = total ? Math.min(1, (Math.abs(x - track.fromX) + Math.abs(z - track.fromZ)) / total) : 1;
    return level + from + (to - from) * progress;
}

/** Half the stretch, in tiles along the step, over which a walker's feet ease up or down a riser. */
const RISER_EASE = 0.12;
/** Samples across that stretch. More samples make the easing smoother. */
const RISER_SAMPLES = 17;

/** True when the step starts or ends on stairs drawn as stone steps. Such a step follows the treads, not the room's ramp, unless it crosses on a rope-bridge deck. */
function onStairs(track: AvatarTrack) {
    return treadHeight(districtSampler, track.fromX + 0.5, track.fromZ + 0.5) !== undefined ||
        treadHeight(districtSampler, track.x + 0.5, track.z + 0.5) !== undefined;
}

/**
 * The height of the stone or ground under tile position (x, z), averaged over `RISER_EASE` on both
 * sides along the step. The feet stand on each tread and ease over a riser instead of snapping up.
 */
function stairStand(track: AvatarTrack, x: number, z: number) {
    const dx = Math.sign(track.x - track.fromX), dz = Math.sign(track.z - track.fromZ);
    const under = (px: number, pz: number) => treadHeight(districtSampler, px, pz) ?? (districtSampler(Math.floor(px), Math.floor(pz))?.level ?? 0) * LEVEL_RISE;
    if (!dx && !dz) return under(x + 0.5, z + 0.5);
    let sum = 0;
    for (let i = 0; i < RISER_SAMPLES; i++) {
        const along = RISER_EASE * ((2 * i) / (RISER_SAMPLES - 1) - 1);
        sum += under(x + 0.5 + dx * along, z + 0.5 + dz * along);
    }
    return sum / RISER_SAMPLES;
}

function surfaceRise(wx: number, wz: number, lift: number) {
    const tile = districtTile(wx, wz);
    if (tile?.zone === Zone.Farm && GARDEN_PLOTS.some(([x, z]) => tile.x === x && tile.z === z)) return BED_TOP;
    const span = tile && spanAt(districts[tile.zone]!.spans, tile.x, tile.z);
    if (span && span.level * LEVEL_HEIGHT === lift) return DECK_TOP;
    const kind = districtSampler(wx, wz)?.kind;
    return kind === Ground.Bridge || kind === Ground.Deck ? DECK_TOP : 0;
}

/** Draw every seat with its fitted look and its active companion. A seat faces its heading and steps through the walk frames. */
export function createAvatarActors(kit: SceneKit, looks: AvatarLooks) {
    const actors = new Map<number, number>();
    const outfits = new Map<number, Pick<AvatarTrack, "appearance" | "style"> & { look: LookMeshes }>();
    const companions = new Map<number, Companion>();
    /** Per seat: the yaw drawn last and when. */
    const facings = new Map<number, { yaw: number; at: number }>();
    /** Per seat: the feet and yaw last written to its entity. A seat at rest needs no new write. */
    const drawn = new Map<number, readonly [number, number, number, number]>();
    const seats = new Map<number, ReturnType<SkinnedLook["spawn"]>>();
    const transforms = kit.world.storage(Transform);
    const instances = kit.world.storage(MeshInstance);

    function poseFor(look: LookMeshes, track: AvatarTrack, x: number, z: number, now: number, still: boolean): RigPose {
        if (still || !avatarStrideActive(track, now)) return "rest";
        const frame = gaitFrame(avatarStridePhase(track, x, z, now));
        const nearest = avatarGaitFrames.reduce((best, f) => Math.abs(f - frame) < Math.abs(best - frame) ? f : best);
        const pose = gaitPose("walk", nearest);
        return (look.skinned ? look.skinned.frames.includes(pose) : look.poses.has(pose)) ? pose : "rest";
    }

    /** Place one seat. Returns the world position of its feet. */
    function place(slot: number, track: AvatarTrack, now: number, still: boolean): [number, number, number] {
        const [x, z] = avatarPosition(track, now, still);
        const feet: [number, number, number] = [x + 0.5, standingHeight(track, now, still), z + 0.5];
        const yaw = face(slot, track, now, still);
        follow(slot, track, feet, yaw, now, still);
        // Avatar tracking replaces the style object on a wardrobe change.
        const { appearance, style } = track;
        let outfit = outfits.get(slot);
        if (!outfit || outfit.appearance !== appearance || outfit.style !== style) {
            outfit = { appearance, style, look: looks.lookFor(appearance, style, true) };
            outfits.set(slot, outfit);
        }
        const { look } = outfit;
        if (look.skinned) {
            placeSkinned(slot, look.skinned, feet, yaw, poseFor(look, track, x, z, now, still));
            return feet;
        }
        const mesh = look.poses.get(poseFor(look, track, x, z, now, still));
        let eid = actors.get(slot);
        if (mesh === undefined) return feet;
        // The seat changed from a skinned look to one that is not skinned, or not yet.
        unseat(slot);
        if (eid === undefined) {
            eid = kit.spawn(mesh, kit.material("painted", paintedLook), feet);
            actors.set(slot, eid);
            drawn.delete(slot);
        }
        if (instances.mesh.get(eid) !== mesh) instances.mesh.set(eid, mesh);
        const last = drawn.get(slot);
        if (last && last[0] === feet[0] && last[1] === feet[1] && last[2] === feet[2] && last[3] === yaw) {
            if (world3dProfile) world3dProfile.skippedWrites++;
            return feet;
        }
        drawn.set(slot, [...feet, yaw]);
        transforms.translation.set(eid, ...feet);
        transforms.rotation.set(eid, ...eulerToQuat(0, yaw, 0));
        return feet;
    }

    function unseat(slot: number) {
        seats.get(slot)?.destroy();
        seats.delete(slot);
    }

    /** A seat with a skinned look draws its own posed instance instead of a prebuilt mesh. */
    function placeSkinned(slot: number, look: SkinnedLook, feet: readonly [number, number, number], yaw: number, pose: RigPose) {
        const eid = actors.get(slot);
        if (eid !== undefined) {
            kit.world.destroy(eid);
            actors.delete(slot);
        }
        let seat = seats.get(slot);
        if (seat?.look !== look) {
            seat?.destroy();
            seat = look.spawn();
            seats.set(slot, seat);
        }
        seat.place(feet, yaw, pose);
    }

    /** Ease the seat's facing toward its walking direction, so turns and diagonals read smoothly. */
    function face(slot: number, track: AvatarTrack, now: number, still: boolean) {
        const target = facingYaw(track, now);
        const last = facings.get(slot);
        const share = still || !last ? 1 : 1 - Math.exp(-Math.max(0, now - last.at) / TURN_MS);
        const yaw = last ? turnToward(last.yaw, target, share) : target;
        facings.set(slot, { yaw, at: now });
        return yaw;
    }

    function dismiss(slot: number) {
        const companion = companions.get(slot);
        if (!companion) return;
        kit.world.destroy(companion.eid);
        companions.delete(slot);
    }

    /** Keep the seat's active companion a step behind it. Riding a companion across water is not drawn. */
    function follow(slot: number, track: AvatarTrack, feet: readonly [number, number, number], yaw: number, now: number, still: boolean) {
        const index = track.activeCompanion - 1;
        const model = species[index]?.key;
        if (companions.get(slot)?.model !== model) dismiss(slot);
        const mesh = model === undefined ? undefined : creatureMesh(kit, model);
        if (model === undefined || mesh === undefined) return;
        const x = feet[0] - Math.sin(yaw) * COMPANION_TRAIL + Math.cos(yaw) * COMPANION_SIDE;
        const z = feet[2] - Math.cos(yaw) * COMPANION_TRAIL - Math.sin(yaw) * COMPANION_SIDE;
        let companion = companions.get(slot);
        if (!companion) {
            const size = isLegendarySpecies(index) ? LEGENDARY_COMPANION_SCALE : COMPANION_SCALE;
            companion = { eid: kit.spawn(mesh, kit.material("painted", paintedLook), [x, feet[1], z], [size, size, size]), model, x, z };
            companions.set(slot, companion);
        }
        companion.x += (x - companion.x) * COMPANION_EASE;
        companion.z += (z - companion.z) * COMPANION_EASE;
        const hop = still ? 0 : Math.abs(Math.sin(now / 360 + slot)) * 0.04;
        transforms.translation.set(companion.eid, companion.x, feet[1] + hop, companion.z);
        transforms.rotation.set(companion.eid, ...eulerToQuat(0, yaw, 0));
    }

    /** Remove seats that left, with their companions. */
    function finish(present: Pick<ReadonlySet<number>, "has">) {
        for (const slot of outfits.keys()) if (!present.has(slot)) outfits.delete(slot);
        for (const slot of facings.keys()) if (!present.has(slot)) facings.delete(slot);
        for (const slot of drawn.keys()) if (!present.has(slot)) drawn.delete(slot);
        for (const [slot, eid] of actors) {
            if (present.has(slot)) continue;
            kit.world.destroy(eid);
            actors.delete(slot);
        }
        for (const slot of companions.keys()) if (!present.has(slot)) dismiss(slot);
        for (const slot of seats.keys()) if (!present.has(slot)) unseat(slot);
    }

    /** Whether the seat's look is built and drawn. */
    const shows = (slot: number) => actors.has(slot) || seats.has(slot);
    return { place, finish, shows };
}
