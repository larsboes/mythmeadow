import { eulerToQuat, type MeshHandle, NotShadowCaster, Transform } from "@dylanebert/shallot";
import { type FelledTree, felledIn } from "../../domain/grove";
import { districts, surroundingDistricts } from "../../domain/valley-map";
import { type DetailInstance, DetailKind, districtDetail } from "./detail";
import { treeTops } from "./clear-view";
import { detailShapes, shapeVariant } from "./detail-shapes";
import { createDistrictMesher, districtSampler } from "./district-meshes";
import { propTiles } from "./live";
import { linearColor } from "./color";
import { type Look, surfaceLook } from "./palette";
import { beam } from "./soft-shapes";
import { farDistrict } from "./far-district";
import { qualityTiers } from "./quality";
import { SKIRT_BASE, Surface } from "./terrain-mesh";
import type { SceneKit } from "./scene-kit";
import type { DistrictPart } from "./district-parts";
import { sceneMeasure, traceScene, world3dProfile } from "../scene-performance";

/** Crowns within this many tiles of the player sway, by up to `WIND_TILT` radians, in a gust `WIND_PERIOD_MS` long. */
const WIND_REACH = 16, WIND_TILT = 0.045, WIND_PERIOD_MS = 1300;

/**
 * A crown that hides the player fades to `REVEAL_OPACITY`, by `REVEAL_EASE` of the way per frame. It keeps
 * its size, so the tree stays whole. Materials are shared, so the fade steps through `REVEAL_STEPS` blended looks.
 */
const REVEAL_OPACITY = 0.28, REVEAL_EASE = 0.18, REVEAL_MARGIN = 0.25, REVEAL_STEPS = 4;

/** The blended look, in steps of `1 / REVEAL_STEPS` opacity, that draws a crown shown at `opacity`. */
const revealStep = (opacity: number) => Math.max(1, Math.round(opacity * REVEAL_STEPS));
/** The material name of a crown look at a blended step. */
const fadeName = (lookName: string, step: number) => `${lookName}-fade-${step}`;

type Point = readonly [number, number, number];
const samePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** A crown in the scene: where it stands, its size, its look, and its opacity now and as last drawn. */
type Crown = {
    readonly eid: number; readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly scale: Point;
    readonly lookName: string; readonly look: Look; shown: number; step: number;
};
/** The crowns of one district, the box they stand in, and how many of them are faded now. */
type Grove = { readonly crowns: Crown[]; minX: number; maxX: number; minZ: number; maxZ: number; faded: number };

/** True when every crown of `grove` stands more than `WIND_REACH` tiles from (x, z) along an axis. */
const beyondReach = (grove: Grove, x: number, z: number) =>
    x < grove.minX - WIND_REACH || x > grove.maxX + WIND_REACH || z < grove.minZ - WIND_REACH || z > grove.maxZ + WIND_REACH;

/** The most detail pieces spawned in one frame. A district takes a few frames to dress. */
export const SPAWNS_PER_FRAME = 400;

/** Edge length of the lowland block under the valley, in tiles. It reaches past the far clip plane. */
const LOWLAND_SIZE = 1200;
const lowlandLook = { color: linearColor("#4f7148"), roughness: 1 };

/** Hide felled trees and outgoing scenery far below the lowest skirt. */
const HIDDEN_DEPTH = -500;
// Drain faster than we spawn, including terrain parts added outside the detail budget.
const REMOVALS_PER_FRAME = SPAWNS_PER_FRAME * 2;

type CachedPart = { readonly mesh: MeshHandle; readonly surface: DistrictPart["surface"] };

/**
 * Keep the districts within the requested radius of the player's district in the scene. Terrain arrives from
 * the mesh worker; detail is placed over the next frames. A district that leaves the reach destroys its entities. Its terrain meshes stay
 * cached: the whole valley's terrain is small (`bun scripts/world3d-report.ts` prints it), and Shallot's
 * `Meshes.remove` does not free buffer slices, so re-adding on every return would only grow them.
 */
export function createDistrictResidency(kit: SceneKit, tier = qualityTiers.desktop) {
    const residents = new Map<number, number[]>();
    const retiring: number[] = [];
    /** Per district and tree index: the trunk and crown entities with their standing heights. */
    const trees = new Map<number, Map<number, [eid: number, y: number][]>>();
    const transforms = kit.world.storage(Transform);
    let felledKey = "";
    let felledList: readonly FelledTree[] | undefined;
    const cache = new Map<number, CachedPart[]>();
    const mesher = createDistrictMesher(addParts, tier.groundShade);
    let wanted = new Set<number>();
    let active = -1;
    let reachInUse = -1;
    const swaying = new Map<number, Grove>();
    let settled: { head: Point; eye: Point } | undefined;
    const pending: { readonly zone: number; readonly startedAt: number; pieces?: readonly DetailInstance[]; next: number }[] = [];
    /** When each district's terrain mesh was requested, for the `district-mesh` trace measure. */
    const requested = new Map<number, number>();
    // Far lowland under the whole valley, so the view past the last verge is dim forest, not sky.
    const floor = kit.spawn(kit.shape("beam-0", beam), kit.material("lowland", lowlandLook), [0, SKIRT_BASE - LOWLAND_SIZE / 2, 0], [LOWLAND_SIZE, LOWLAND_SIZE, LOWLAND_SIZE]);
    // The sun always points down. The floor can receive shadows but casts none onto the valley.
    kit.world.add(floor, NotShadowCaster);
    // Keep silhouettes until the real terrain arrives, including during fast travel.
    const silhouettes = tier.farCanopy ? districts.map(({ origin: [x, z] }, zone) => {
        const mesh = kit.shape(`canopy-${zone}`, () => farDistrict(zone));
        const eid = kit.spawn(mesh, kit.material(`surface-${Surface.Ground}`, surfaceLook[Surface.Ground]), [x, 0, z]);
        kit.world.add(eid, NotShadowCaster);
        return eid;
    }) : undefined;
    // A faded crown inside the lowland block compiles the blended pipeline at startup, not on the first walk under a tree.
    const crownShape = detailShapes[DetailKind.TreeCrown];
    kit.spawn(
        kit.shape(`${crownShape.mesh}-0`, () => crownShape.build(0)),
        kit.material(fadeName(`detail-${DetailKind.TreeCrown}-0`, 1), crownShape.looks[0]!, 1 / REVEAL_STEPS), [8, SKIRT_BASE - 4, 8],
    );

    function addParts(zone: number, parts: readonly DistrictPart[]) {
        const name = districts[zone]!.name;
        const requestedAt = requested.get(zone);
        requested.delete(zone);
        if (traceScene && requestedAt !== undefined) sceneMeasure("district-mesh", requestedAt, { district: zone });
        cache.set(zone, parts.map((part) => ({
            surface: part.surface,
            mesh: kit.meshes.add({
                name: `${name} ${part.chunk} ${part.surface}`, vertices: part.vertices, indices: part.indices,
                ...(part.color ? { color: part.color } : {}),
            }),
        })));
        if (residents.has(zone) && wanted.has(zone)) populate(zone);
    }

    function populate(zone: number) {
        if (silhouettes) transforms.translation.y.set(silhouettes[zone]!, HIDDEN_DEPTH);
        const entities = residents.get(zone)!;
        for (const { mesh, surface } of cache.get(zone)!) {
            entities.push(kit.spawn(mesh, kit.material(`surface-${surface}`, surfaceLook[surface]), [0, 0, 0]));
        }
        const job = { zone, startedAt: performance.now(), next: 0 };
        if (zone === active) pending.unshift(job);
        else pending.push(job);
    }

    /** Plan only the front district. Cached neighbors can all arrive in the same frame. */
    function dress() {
        const job = pending[0];
        if (!job) return;
        const { zone } = job;
        if (!job.pieces) {
            const region = districts[zone]!, [ox, oz] = region.origin, props = propTiles(zone);
            job.pieces = districtDetail(region, districtSampler, (x, z) => props.has(`${ox + x},${oz + z}`));
        }
        const entities = residents.get(zone)!;
        const end = Math.min(job.next + SPAWNS_PER_FRAME, job.pieces.length);
        while (job.next < end) place(zone, entities, job.pieces[job.next++]!);
        if (job.next < job.pieces.length) return;
        pending.shift();
        if (traceScene) sceneMeasure("district-dress", job.startedAt, { district: zone, pieces: job.pieces.length });
        felledKey = "";
        felledList = undefined;
    }

    function place(zone: number, entities: number[], piece: DetailInstance) {
        const shape = detailShapes[piece.kind];
        const variant = piece.variant % shape.looks.length;
        const lookName = `detail-${piece.kind}-${variant}`, look = shape.looks[variant]!;
        const material = kit.material(lookName, look);
        const form = shapeVariant(piece, shape.variants ?? 1, shape.formByVariant);
        const mesh = kit.shape(`${shape.mesh}-${form}`, () => shape.build(form));
        const eid = kit.spawn(mesh, material, [piece.x, piece.y, piece.z], [...piece.scale], piece.yaw);
        entities.push(eid);
        // Tree tops lean in the wind.
        if (treeTops.has(piece.kind)) {
            settled = undefined;
            const grove = swaying.get(zone) ?? { crowns: [], minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, faded: 0 };
            swaying.set(zone, grove);
            grove.minX = Math.min(grove.minX, piece.x);
            grove.maxX = Math.max(grove.maxX, piece.x);
            grove.minZ = Math.min(grove.minZ, piece.z);
            grove.maxZ = Math.max(grove.maxZ, piece.z);
            grove.crowns.push({ eid, x: piece.x, y: piece.y, z: piece.z, yaw: piece.yaw, scale: piece.scale, lookName, look, shown: 1, step: REVEAL_STEPS });
        }
        if (piece.tree === undefined) return;
        const standing = trees.get(zone) ?? new Map<number, [number, number][]>();
        trees.set(zone, standing);
        standing.set(piece.tree, [...(standing.get(piece.tree) ?? []), [eid, piece.y]]);
    }

    /**
     * Take felled trees out of sight and stand regrown ones up again. Cheap when the list is unchanged.
     * A felled tree sinks below the world: Shallot has no per-entity visibility.
     */
    function fell(felled: readonly FelledTree[]) {
        // The room replaces the list when it changes, so the same list needs no key.
        if (felled === felledList) return;
        felledList = felled;
        const key = felled.map((tree) => `${tree.zone}:${tree.index}`).join();
        if (key === felledKey) return;
        felledKey = key;
        for (const [zone, standing] of trees) {
            const down = felledIn(felled, zone);
            for (const [index, parts] of standing) {
                for (const [eid, y] of parts) transforms.translation.y.set(eid, down.has(index) ? HIDDEN_DEPTH : y);
            }
        }
    }

    /**
     * Lean the crowns near (x, z) in the wind. A crown turns about its own middle, so it stays on its
     * trunk. The gust runs across the valley: a crown's place sets where in the gust it is.
     */
    function sway(now: number, x: number, z: number) {
        for (const grove of swaying.values()) {
            if (beyondReach(grove, x, z)) {
                if (world3dProfile) world3dProfile.skippedCrownGroups++;
                continue;
            }
            for (const crown of grove.crowns) {
                if (Math.abs(crown.x - x) > WIND_REACH || Math.abs(crown.z - z) > WIND_REACH) continue;
                const gust = now / WIND_PERIOD_MS + crown.x * 0.35 + crown.z * 0.27;
                transforms.rotation.set(crown.eid, ...eulerToQuat(Math.sin(gust) * WIND_TILT, crown.yaw, Math.sin(gust * 0.7 + 1.3) * WIND_TILT));
            }
        }
    }

    /**
     * Fade the crowns that stand between the camera at `eye` and the player at `head`, so the player
     * stays in view under a tree. A crown eases back when it no longer hides the player.
     */
    function reveal(head: Point, eye: Point) {
        // Wind rotates crowns, but the sight test depends only on their fixed centers and sizes.
        if (settled && samePoint(head, settled.head) && samePoint(eye, settled.eye)) return;
        let easing = false;
        const sight = [eye[0] - head[0], eye[1] - head[1], eye[2] - head[2]] as const;
        const length = sight[0] ** 2 + sight[1] ** 2 + sight[2] ** 2 || 1;
        for (const grove of swaying.values()) {
            // A far grove cannot hide the player. One with a crown still faded from before a fast travel eases back.
            if (!grove.faded && beyondReach(grove, head[0], head[2])) {
                if (world3dProfile) world3dProfile.skippedCrownGroups++;
                continue;
            }
            for (const crown of grove.crowns) {
                // A far crown cannot hide the player. One still faded from before a fast travel eases back.
                const far = Math.abs(crown.x - head[0]) > WIND_REACH || Math.abs(crown.z - head[2]) > WIND_REACH;
                if (far && crown.step === REVEAL_STEPS) continue;
                const to = [crown.x - head[0], crown.y - head[1], crown.z - head[2]] as const;
                const along = (to[0] * sight[0] + to[1] * sight[1] + to[2] * sight[2]) / length;
                const off = Math.hypot(to[0] - sight[0] * along, to[1] - sight[1] * along, to[2] - sight[2] * along);
                const hides = !far && along > 0 && along < 1 && off < Math.max(crown.scale[0], crown.scale[2]) * 0.5 + REVEAL_MARGIN;
                const shown = crown.shown + ((hides ? REVEAL_OPACITY : 1) - crown.shown) * REVEAL_EASE;
                if (Math.abs(shown - crown.shown) < 0.001) continue;
                easing = true;
                crown.shown = shown;
                const step = revealStep(shown);
                if (step === crown.step) continue;
                grove.faded += (step < REVEAL_STEPS ? 1 : 0) - (crown.step < REVEAL_STEPS ? 1 : 0);
                crown.step = step;
                const name = step === REVEAL_STEPS ? crown.lookName : fadeName(crown.lookName, step);
                kit.restyle(crown.eid, kit.material(name, crown.look, step / REVEAL_STEPS));
            }
        }
        settled = easing ? undefined : { head, eye };
    }

    function release(zone: number) {
        if (silhouettes) transforms.translation.y.set(silhouettes[zone]!, 0);
        swaying.delete(zone);
        mesher.cancel(zone);
        const waiting = pending.findIndex((job) => job.zone === zone);
        if (waiting >= 0) pending.splice(waiting, 1);
        // Destruction removes every component. Hide now so a quick return never draws two copies.
        for (const eid of residents.get(zone)!) {
            transforms.translation.y.set(eid, HIDDEN_DEPTH);
            retiring.push(eid);
        }
        residents.delete(zone);
        trees.delete(zone);
    }

    /** Load the districts around `zone` and release the rest. Call it every frame: it also dresses waiting districts. */
    function follow(zone: number, radius: number) {
        for (let i = 0; i < REMOVALS_PER_FRAME && retiring.length; i++) kit.world.destroy(retiring.pop()!);
        if (active === zone && reachInUse === radius) return dress();
        reachInUse = radius;
        active = zone;
        // A fast travel can make a queued neighbor the active district.
        const waiting = pending.findIndex((job) => job.zone === zone);
        if (waiting > 0) pending.unshift(...pending.splice(waiting, 1));
        const next = new Set([zone, ...surroundingDistricts(zone, radius)]);
        if (next.size === wanted.size && [...next].every((z) => wanted.has(z))) return;
        wanted = next;
        // oxlint-disable-next-line unicorn/no-useless-spread -- release() deletes from the map, so iterate a copy
        for (const resident of [...residents.keys()]) if (!wanted.has(resident)) release(resident);
        for (const district of wanted) {
            if (residents.has(district)) continue;
            residents.set(district, []);
            if (cache.has(district)) populate(district);
            else {
                requested.set(district, performance.now());
                mesher.request(district);
            }
        }
    }

    return {
        follow,
        fell,
        sway,
        reveal,
        /** The districts that are in the scene or on their way into it. */
        zones: (): ReadonlySet<number> => wanted,
        residentCount: () => residents.size,
        dressing: () => pending.length > 0 || retiring.length > 0,
        dispose: () => mesher.dispose(),
    };
}
