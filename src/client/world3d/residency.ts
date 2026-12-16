import type { MeshHandle } from "@dylanebert/shallot";
import { districts, surroundingDistricts } from "../../domain/valley-map";
import { districtDetail } from "./detail";
import { detailShapes, shapeVariant } from "./detail-shapes";
import { createDistrictMesher, districtSampler } from "./district-meshes";
import { surfaceLook } from "./palette";
import type { SceneKit } from "./scene-kit";
import type { DistrictPart } from "./district-parts";

/** Districts this many steps from the active one keep their entities; farther ones are released. */
export const meshReach = 2;

type CachedPart = { readonly mesh: MeshHandle; readonly surface: DistrictPart["surface"] };

/**
 * Keep the districts around the player in the scene. Terrain arrives from the mesh worker; detail is
 * placed when it lands. A district that leaves the reach destroys its entities. Its terrain meshes stay
 * cached: the whole valley's terrain is small (`bun scripts/world3d-report.ts` prints it), and Shallot's
 * `Meshes.remove` does not free buffer slices, so re-adding on every return would only grow them.
 */
export function createDistrictResidency(kit: SceneKit) {
    const residents = new Map<number, number[]>();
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
        for (const piece of districtDetail(districts[zone]!, districtSampler)) {
            const shape = detailShapes[piece.kind];
            const variant = piece.variant % shape.looks.length;
            const material = kit.material(`detail-${piece.kind}-${variant}`, shape.looks[variant]!);
            const form = shapeVariant(piece, shape.variants ?? 1);
            const mesh = kit.shape(`${shape.mesh}-${form}`, () => shape.build(form));
            entities.push(kit.spawn(mesh, material, [piece.x, piece.y, piece.z], [...piece.scale], piece.yaw));
        }
    }

    function release(zone: number) {
        mesher.cancel(zone);
        for (const eid of residents.get(zone) ?? []) kit.world.destroy(eid);
        residents.delete(zone);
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
        /** The districts that are in the scene or on their way into it. */
        zones: (): ReadonlySet<number> => wanted,
        residentCount: () => residents.size,
        dispose: () => mesher.dispose(),
    };
}
