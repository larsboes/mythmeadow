import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { NotShadowCaster } from "@dylanebert/shallot";
import { readWardrobe } from "../../domain/characters";
import { Zone } from "../../domain/map";
import { districts, worldTile } from "../../domain/valley-map";
import type { AvatarTrack } from "../../client/world3d/avatar-motion";
import { syncAvatarTracks } from "../../client/world3d/avatar-tracking";
import { createAvatarActors, standingHeight } from "../../client/world3d/avatar-actors";
import { avatarHeight, type AvatarLooks } from "../../client/world3d/avatar-looks";
import * as detail from "../../client/world3d/detail";
import { districtSampler } from "../../client/world3d/district-meshes";
import { FAR_DISTRICT_BYTES } from "../../client/world3d/far-district";
import { playerOrbit, qualityTiers } from "../../client/world3d/quality";
import { createDistrictResidency, SPAWNS_PER_FRAME } from "../../client/world3d/residency";
import type { SceneKit, ShapeData, Vec3 } from "../../client/world3d/scene-kit";
import { FLOATS_PER_VERTEX, LEVEL_RISE } from "../../client/world3d/terrain-mesh";

/** The orbit's starting yaw in `scene.ts`, and its target's lift above the feet. */
const ORBIT_YAW = Math.PI / 4, ORBIT_LIFT = avatarHeight * 0.43;
const { DetailKind } = detail;
/** Kinds drawn as a tree top or a far canopy mound. */
const tops: ReadonlySet<number> = new Set([DetailKind.TreeCrown, DetailKind.Pine, DetailKind.SnowPine, DetailKind.Willow, DetailKind.Orchard, DetailKind.Canopy]);

type Spawned = { readonly kind?: number; readonly at: Vec3; readonly scale: Vec3; readonly shape: ShapeData; opacity: number };

/**
 * A scene kit that records what it is asked to draw instead of drawing it: each entity's place,
 * size and shape, its material's opacity, and every change of a transform's scale.
 */
function recordingKit() {
    let next = 1;
    const shapes = new Map<number, ShapeData>(), looks = new Map<number, { key: string; opacity: number }>();
    const spawned = new Map<number, Spawned>(), resized: number[] = [], turned = new Map<number, number[]>(), turns: number[] = [];
    const receiversOnly = new Set<number>();
    const ignore = { set() {}, get: () => 0 };
    const transforms = {
        translation: { ...ignore, x: ignore, y: { ...ignore, set(eid: number, y: number) { spawned.get(eid)!.at[1] = y; } }, z: ignore },
        rotation: { set: (eid: number, ...q: number[]) => { turned.set(eid, q); turns.push(eid); } },
        scale: { set: (eid: number) => resized.push(eid) },
        mesh: ignore,
    };
    const empty: ShapeData = { vertices: new Float32Array(), indices: new Uint32Array() };
    const kit = {
        world: {
            storage: () => transforms,
            destroy(eid: number) { spawned.delete(eid); },
            add(eid: number, component: unknown) { if (component === NotShadowCaster) receiversOnly.add(eid); },
        },
        meshes: { add: () => next++ },
        material(key: string, _look: unknown, opacity = 1) {
            const found = [...looks].find(([, look]) => look.key === key);
            if (found) return found[0];
            looks.set(next, { key, opacity });
            return next++;
        },
        restyle(eid: number, material: number) { spawned.get(eid)!.opacity = looks.get(material)!.opacity; },
        shape(_name: string, build: () => ShapeData) { shapes.set(next, build()); return next++; },
        spawn(mesh: number, material: number, at: Vec3, scale: Vec3 = [1, 1, 1]) {
            const kind = /^detail-(\d+)-/.exec(looks.get(material)?.key ?? "")?.[1];
            spawned.set(next, { ...(kind !== undefined && { kind: Number(kind) }), at, scale, shape: shapes.get(mesh) ?? empty, opacity: looks.get(material)?.opacity ?? 1 });
            return next++;
        },
        flow() {},
    } as unknown as SceneKit;
    return { kit, spawned, resized, turned, turns, receiversOnly };
}

/** A mesh worker stand-in that answers every district at once with no terrain, so only detail is placed. */
class InstantMesher extends EventTarget {
    postMessage({ id, zone }: { id: number; zone: number }) {
        queueMicrotask(() => this.dispatchEvent(Object.assign(new Event("message"), { data: { id, zone, parts: [] } })));
    }
    terminate() {}
}

/** Load one district's detail into a recording kit, as the scene does around the player. */
async function dressed(zone: number) {
    const recording = recordingKit();
    const residency = createDistrictResidency(recording.kit);
    // A reach below zero keeps neighbors out: only the district itself loads.
    residency.follow(zone, -1);
    await Promise.resolve();
    while (residency.dressing()) residency.follow(zone, -1);
    return { ...recording, residency };
}

/** The default camera's eye for a player whose feet stand at `feet`, as the orbit in `scene.ts` places it. */
function defaultEye([x, y, z]: Vec3): Vec3 {
    const { distance, pitch } = playerOrbit;
    return [x + distance * Math.cos(pitch) * Math.sin(ORBIT_YAW), y + ORBIT_LIFT + distance * Math.sin(pitch), z + distance * Math.cos(pitch) * Math.cos(ORBIT_YAW)];
}

/** True when the segment from `a` to `b` passes through the ellipsoid that bounds a placed shape. */
function crosses(a: Vec3, b: Vec3, { at, scale, shape: { vertices } }: Spawned) {
    let radius = 0, low = Infinity, high = -Infinity;
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) {
        radius = Math.max(radius, Math.hypot(vertices[i]!, vertices[i + 2]!));
        low = Math.min(low, vertices[i + 1]!);
        high = Math.max(high, vertices[i + 1]!);
    }
    const center = [at[0], at[1] + scale[1] * (low + high) / 2, at[2]];
    const axes = [radius * Math.max(scale[0], scale[2]), scale[1] * (high - low) / 2, radius * Math.max(scale[0], scale[2])];
    // Solve |(a + t(b - a) - center) / axes| = 1 for t in [0, 1].
    const p = a.map((v, i) => (v - center[i]!) / axes[i]!), d = b.map((v, i) => (v - a[i]!) / axes[i]!);
    const qa = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2, qb = 2 * (p[0]! * d[0]! + p[1]! * d[1]! + p[2]! * d[2]!), qc = p[0]! ** 2 + p[1]! ** 2 + p[2]! ** 2 - 1;
    const root = qb * qb - 4 * qa * qc;
    if (root < 0) return false;
    const [t0, t1] = [(-qb - Math.sqrt(root)) / (2 * qa), (-qb + Math.sqrt(root)) / (2 * qa)];
    return t1 >= 0 && t0 <= 1;
}

/** True when the ground rises above the segment from `a` to `b` anywhere along it, tile by tile. */
function groundBlocks(a: Vec3, b: Vec3) {
    for (let t = 0.02; t < 1; t += 0.01) {
        const [x, y, z] = a.map((v, i) => v + (b[i]! - v) * t) as Vec3;
        const tile = districtSampler(Math.floor(x), Math.floor(z));
        if (tile && tile.level * LEVEL_RISE > y + 0.05) return true;
    }
    return false;
}

const realWorker = globalThis.Worker;
beforeAll(() => { globalThis.Worker = InstantMesher as unknown as typeof Worker; });
afterAll(() => { globalThis.Worker = realWorker; });

test("a cached crossing defers scenery and plans at most one district per frame", async () => {
    const residency = createDistrictResidency(recordingKit().kit);
    // Even an empty district leaves the entire spawn budget for its neighbors.
    const plan = spyOn(detail, "districtDetail").mockReturnValue([]);
    try {
        residency.follow(Zone.Farm, 2);
        await Promise.resolve();
        const count = residency.residentCount();
        expect(count).toBeGreaterThan(1);
        expect(plan).not.toHaveBeenCalled();
        residency.follow(Zone.Farm, 2);
        expect(plan).toHaveBeenCalledTimes(1);
        expect(plan.mock.calls[0]![0]).toBe(districts[Zone.Farm]);

        // Cancel the other jobs, then request the cached terrain again.
        residency.follow(Zone.Farm, -1);
        expect(residency.dressing()).toBe(false);
        residency.follow(Zone.Farm, 2);
        expect(plan).toHaveBeenCalledTimes(1);
        for (let frame = 2; frame <= count; frame++) {
            residency.follow(Zone.Farm, 2);
            expect(plan).toHaveBeenCalledTimes(frame);
        }
        expect(residency.dressing()).toBe(false);

        // Re-enter before the neighbors finish. The destination jumps to the front.
        residency.follow(Zone.Willowbank, -1);
        residency.follow(Zone.Farm, 2);
        const last = [...residency.zones()].at(-1)!;
        residency.follow(last, 2);
        residency.follow(last, 2);
        expect(plan.mock.calls.at(-1)![0]).toBe(districts[last]);
    } finally {
        plan.mockRestore();
        residency.dispose();
    }
});

test("walking back and forth meshes each district once", async () => {
    const requests = spyOn(InstantMesher.prototype, "postMessage");
    const residency = createDistrictResidency(recordingKit().kit);
    try {
        // Each crossing releases the district behind it, so every return needs its terrain again.
        for (const zone of [Zone.Farm, Zone.Willowbank, Zone.Farm, Zone.Willowbank, Zone.Farm]) {
            residency.follow(zone, -1);
            await Promise.resolve();
            expect([...residency.zones()]).toEqual([zone]);
        }
        expect(requests.mock.calls.map(([job]) => job.zone)).toEqual([Zone.Farm, Zone.Willowbank]);
    } finally {
        requests.mockRestore();
        residency.dispose();
    }
});

test("only the floor below the valley skips the sun shadow pass", async () => {
    const { spawned, receiversOnly, residency } = await dressed(Zone.Farm);
    expect(receiversOnly.size).toBe(1);
    const floor = spawned.get([...receiversOnly][0]!)!;
    expect(floor.at[1] + floor.scale[1] / 2).toBeLessThan(0);
    expect(floor.scale[0]).toBeGreaterThan(districts[Zone.Farm]!.size);
    residency.dispose();
});

test("phone silhouettes cover unloaded districts, yield to terrain and return on release", async () => {
    const { kit, spawned, receiversOnly } = recordingKit();
    const tier = qualityTiers.phone;
    const residency = createDistrictResidency(kit, tier);
    const silhouettes = districts.map(({ origin: [x, z] }) => [...spawned].find(([eid, piece]) =>
        receiversOnly.has(eid) && piece.at[0] === x && piece.at[1] === 0 && piece.at[2] === z)![1]);
    for (const { shape: { vertices, color, indices } } of silhouettes) {
        expect(indices.length).toBeGreaterThan(36);
        expect(vertices.byteLength + color!.byteLength + indices.byteLength).toBeLessThanOrEqual(FAR_DISTRICT_BYTES);
    }
    const visible = () => silhouettes.map(({ at }) => at[1] === 0);
    residency.follow(Zone.Willowbank, tier.districtReach);
    expect(visible().every(Boolean)).toBe(true);
    await Promise.resolve();
    expect(visible()).toEqual(districts.map((_, zone) => !residency.zones().has(zone)));
    expect(visible()[Zone.CloverHollow]).toBe(true);
    residency.follow(Zone.CloverHollow, tier.districtReach);
    await Promise.resolve();
    expect(visible()[Zone.Willowbank]).toBe(true);
    expect(visible()[Zone.CloverHollow]).toBe(false);
    residency.follow(Zone.Willowbank, tier.districtReach);
    expect(visible()[Zone.Willowbank]).toBe(false);
    expect(visible()[Zone.CloverHollow]).toBe(true);
    residency.dispose();
});

test("leaving hides old scenery immediately and frees it in batches even on a quick return", async () => {
    const { spawned, residency } = await dressed(Zone.Farm);
    const farm = [...spawned].filter(([, piece]) => piece.kind !== undefined && piece.opacity === 1);
    expect(farm.length).toBeGreaterThan(SPAWNS_PER_FRAME);
    residency.follow(Zone.Willowbank, -1);
    const hidden = farm.filter(([eid]) => spawned.has(eid));
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every(([, piece]) => piece.at[1] < -100)).toBe(true);
    await Promise.resolve();
    residency.follow(Zone.Farm, -1);
    for (let frame = 0; frame < farm.length && residency.dressing(); frame++) residency.follow(Zone.Farm, -1);
    expect(residency.dressing()).toBe(false);
    expect(farm.some(([eid]) => spawned.has(eid))).toBe(false);
    expect([...spawned.values()].filter(piece => piece.kind !== undefined && piece.opacity === 1)).toHaveLength(farm.length);
    residency.dispose();
});

describe("a crown that hides the player", () => {
    test("fades and keeps its full size, then returns when the player leaves", async () => {
        const { residency, spawned, resized } = await dressed(Zone.Farm);
        // The district's crowns, not the faded one that warms the blended pipeline at startup.
        const crowns = [...spawned].filter(([, piece]) => piece.kind === DetailKind.TreeCrown && piece.opacity === 1);
        const [eid, crown] = crowns[0]!;
        const full: Vec3 = [...crown.scale];
        // The player stands just behind the crown, so the line to the camera runs through its middle.
        const head: Vec3 = [crown.at[0] - 1, crown.at[1] - 1, crown.at[2] - 1], eye: Vec3 = [crown.at[0] + 4, crown.at[1] + 4, crown.at[2] + 4];
        for (let frame = 0; frame < 40; frame++) residency.reveal(head, eye);
        expect(crown.opacity).toBeGreaterThan(0);
        expect(crown.opacity).toBeLessThan(0.5);
        expect(crown.scale).toEqual(full);
        expect(resized).not.toContain(eid);
        // A crown off the line of sight stays opaque.
        const aside = crowns.filter(([, piece]) => Math.hypot(piece.at[0] - crown.at[0], piece.at[2] - crown.at[2]) > 6);
        expect(aside.length).toBeGreaterThan(0);
        for (const [, piece] of aside) expect(piece.opacity).toBe(1);
        const watch = (from: Vec3) => {
            for (let frame = 0; frame < 40; frame++) residency.reveal(from, [from[0] + 5, from[1] + 5, from[2] + 5]);
        };
        // A settled camera skips the distance tests until the view changes.
        const distance = spyOn(Math, "hypot");
        try {
            residency.reveal([...head], [...eye]);
            expect(distance).not.toHaveBeenCalled();
            residency.reveal(head, [eye[0] + 1, eye[1], eye[2]]);
            expect(distance).toHaveBeenCalled();
        } finally {
            distance.mockRestore();
        }
        // A step aside clears the line of sight.
        watch([head[0] + 3, head[1], head[2] - 3]);
        expect(crown.opacity).toBe(1);
        // A fast travel far across the district leaves no crown faded behind.
        watch(head);
        expect(crown.opacity).toBeLessThan(0.5);
        watch([head[0] + 30, head[1], head[2] + 30]);
        expect(crown.opacity).toBe(1);
        expect(resized).toEqual([]);
    });

    for (const [zone, region] of districts.entries()) {
        test(`the default camera sees the player at ${region.name}'s arrival`, async () => {
            const { residency, spawned } = await dressed(zone);
            const [x, z] = worldTile(zone, ...region.arrival);
            const rest = { zone, fromX: x, fromZ: z, x, z, fromLift: 0, toLift: 0, startedAt: 0, durationMs: 100 } as AvatarTrack;
            const feet: Vec3 = [x + 0.5, standingHeight(rest, 1000, true), z + 0.5];
            const eye = defaultEye(feet);
            for (let frame = 0; frame < 40; frame++) residency.reveal([feet[0], feet[1] + avatarHeight / 2, feet[2]], eye);
            const opaque = [...spawned.values()].filter((piece) => piece.opacity === 1 && piece.kind !== undefined && (tops.has(piece.kind) || piece.kind === DetailKind.TreeTrunk));
            // Feet, middle and head: the player is in view when any of them has a clear line to the eye.
            const body = [0.1, 0.5, 0.95].map((share): Vec3 => [feet[0], feet[1] + avatarHeight * share, feet[2]]);
            const seen = body.filter((point) => !groundBlocks(point, eye) && !opaque.some((piece) => crosses(point, eye, piece)));
            expect(seen.length, region.name).toBeGreaterThan(0);
        });
    }
});

describe("a walker on a diagonal", () => {
    const yawOf = ([, y, , w]: number[]) => 2 * Math.atan2(y!, w!);

    test("faces along its diagonal leg, not one of the four headings", () => {
        const { kit, turned } = recordingKit();
        const looks = { lookFor: () => ({ poses: new Map([["rest", 1]]) }) } as unknown as AvatarLooks;
        const actors = createAvatarActors(kit, looks);
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
            const from = { zone: Zone.Farm, x: 12, z: 12 };
            const player = { ...from, ...readWardrobe({}), slot: 2, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
            const state: Parameters<typeof syncAvatarTracks>[0] = { avatars: new Map(), motion: { matches: false } };
            syncAvatarTracks(state, [player], 0);
            syncAvatarTracks(state, [{ ...player, x: from.x + dx, z: from.z + dz }], 100);
            const track = state.avatars.get(player.slot)!;
            expect(track.corner).toBeUndefined();
            // A fresh seat takes its facing at once: the first frame shows where it faces.
            actors.finish(new Set());
            actors.place(player.slot, track, 150, false);
            const yaw = yawOf([...turned.values()].at(-1)!);
            expect(Math.cos(yaw - Math.atan2(dx, dz)), `${dx},${dz}`).toBeCloseTo(1, 6);
        }
    });
});

describe("still scenery", () => {
    test("a seat at rest is written once, not every frame", () => {
        const { kit, turns } = recordingKit();
        const looks = { lookFor: () => ({ poses: new Map([["rest", 1]]) }) } as unknown as AvatarLooks;
        const actors = createAvatarActors(kit, looks);
        const player = { zone: Zone.Farm, x: 12, z: 12, ...readWardrobe({}), slot: 2, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
        const state: Parameters<typeof syncAvatarTracks>[0] = { avatars: new Map(), motion: { matches: false } };
        syncAvatarTracks(state, [player], 0);
        const track = state.avatars.get(player.slot)!;
        for (const now of [1000, 1033, 1066]) actors.place(player.slot, track, now, false);
        expect(turns).toHaveLength(1);
        syncAvatarTracks(state, [{ ...player, x: 13 }], 1100);
        actors.place(player.slot, state.avatars.get(player.slot)!, 1150, false);
        expect(turns).toHaveLength(2);
    });

    test("crowns sway near the player and a grove beyond the wind's reach is skipped", async () => {
        const { residency, turns } = await dressed(Zone.Farm);
        const [x, z] = worldTile(Zone.Farm, ...districts[Zone.Farm]!.arrival);
        residency.sway(1000, x, z);
        expect(turns.length).toBeGreaterThan(0);
        turns.length = 0;
        residency.sway(1000, x + 500, z + 500);
        expect(turns).toEqual([]);
    });
});
