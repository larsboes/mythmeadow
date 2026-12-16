import { type MeshHandle, Transform } from "@dylanebert/shallot";
import { type FelledTree, felledIn } from "../../domain/grove";
import { districts, surroundingDistricts } from "../../domain/valley-map";
import { districtDetail } from "./detail";
import { detailShapes, shapeVariant } from "./detail-shapes";
import { createDistrictMesher, districtSampler } from "./district-meshes";
import { propTiles } from "./live";
import { surfaceLook } from "./palette";
import type { SceneKit } from "./scene-kit";
import type { DistrictPart } from "./district-parts";

/** Districts this many steps from the active one keep their entities; farther ones are released. */
export const meshReach = 2;

/** Where a felled tree waits until it regrows: far below the lowest skirt. */
const FELLED_DEPTH = -500;

type CachedPart = { readonly mesh: MeshHandle; readonly surface: DistrictPart["surface"] };

/**
 * Keep the districts around the player in the scene. Terrain arrives from the mesh worker; detail is
 * placed when it lands. A district that leaves the reach destroys its entities. Its terrain meshes stay
 * cached: the whole valley's terrain is small (`bun scripts/world3d-report.ts` prints it), and Shallot's
 * `Meshes.remove` does not free buffer slices, so re-adding on every return would only grow them.
 */
export function createDistrictResidency(kit: SceneKit) {
    const residents = new Map<number, number[]>();
    /** Per district and tree index: the trunk and crown entities with their standing heights. */
    const trees = new Map<number, Map<number, [eid: number, y: number][]>>();
    const transforms = kit.world.storage(Transform);
    let felledKey = "";
    const cache = new Map<number, CachedPart[]>();
    const mesher = createDistrictMesher(addParts);
    let wanted = new Set<number>();

    function addParts(zone: number, parts: readonly DistrictPart[]) {
        const name = districts[zone]!.name;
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
        const entities = residents.get(zone)!;
        for (const { mesh, surface } of cache.get(zone)!) {
            entities.push(kit.spawn(mesh, kit.material(`surface-${surface}`, surfaceLook[surface]), [0, 0, 0]));
        }
        const region = districts[zone]!, [ox, oz] = region.origin, props = propTiles(zone);
        for (const piece of districtDetail(region, districtSampler, (x, z) => props.has(`${ox + x},${oz + z}`))) {
            const shape = detailShapes[piece.kind];
            const variant = piece.variant % shape.looks.length;
            const material = kit.material(`detail-${piece.kind}-${variant}`, shape.looks[variant]!);
            const form = shapeVariant(piece, shape.variants ?? 1);
            const mesh = kit.shape(`${shape.mesh}-${form}`, () => shape.build(form));
            const eid = kit.spawn(mesh, material, [piece.x, piece.y, piece.z], [...piece.scale], piece.yaw);
            entities.push(eid);
            if (piece.tree === undefined) continue;
            const standing = trees.get(zone) ?? new Map<number, [number, number][]>();
            trees.set(zone, standing);
            standing.set(piece.tree, [...(standing.get(piece.tree) ?? []), [eid, piece.y]]);
        }
        felledKey = "";
    }

    /**
     * Take felled trees out of sight and stand regrown ones up again. Cheap when the list is unchanged.
     * A felled tree sinks below the world: Shallot has no per-entity visibility.
     */
    function fell(felled: readonly FelledTree[]) {
        const key = felled.map((tree) => `${tree.zone}:${tree.index}`).join();
        if (key === felledKey) return;
        felledKey = key;
        for (const [zone, standing] of trees) {
            const down = felledIn(felled, zone);
            for (const [index, parts] of standing) {
                for (const [eid, y] of parts) transforms.translation.y.set(eid, down.has(index) ? FELLED_DEPTH : y);
            }
        }
    }

    function release(zone: number) {
        mesher.cancel(zone);
        for (const eid of residents.get(zone) ?? []) kit.world.destroy(eid);
        residents.delete(zone);
        trees.delete(zone);
    }

    /** Load the districts around `zone` and release the rest. Cheap when nothing changed. */
    function follow(zone: number) {
        const next = new Set([zone, ...surroundingDistricts(zone, meshReach)]);
        if (next.size === wanted.size && [...next].every((z) => wanted.has(z))) return;
        wanted = next;
        for (const resident of [...residents.keys()]) if (!wanted.has(resident)) release(resident);
        for (const district of wanted) {
            if (residents.has(district)) continue;
            residents.set(district, []);
            if (cache.has(district)) populate(district);
            else mesher.request(district);
        }
    }

    return {
        follow,
        fell,
        /** The districts that are in the scene or on their way into it. */
        zones: (): ReadonlySet<number> => wanted,
        residentCount: () => residents.size,
        dispose: () => mesher.dispose(),
    };
}
