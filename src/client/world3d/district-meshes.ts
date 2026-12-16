import { sampleWorldTile, WORLD_CHUNK_SIZE } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import { type DistrictPart, meshDistrictParts } from "./district-parts";
import type { TileSampler } from "./terrain-mesh";

/** Ground lookups across every district, so walls at a border see the neighbor's height. */
export const districtSampler: TileSampler = (wx, wz) => sampleWorldTile(districts, wx, wz);

export type MeshJob = { readonly id: number; readonly zone: number; readonly origin: readonly [number, number]; readonly size: number };
export type MeshReply = { readonly id: number; readonly zone: number; readonly parts: readonly DistrictPart[] };

/**
 * Mesh districts in a worker and hand back their chunked parts. Without `Worker`, meshing runs on the
 * page instead. One request per district is in flight at a time.
 */
export function createDistrictMesher(onParts: (zone: number, parts: readonly DistrictPart[]) => void) {
    let worker: Worker | undefined;
    let nextId = 0;
    const pending = new Map<number, number>();

    function meshOnPage(zone: number) {
        const { origin, size } = districts[zone]!;
        onParts(zone, meshDistrictParts(districtSampler, origin, size, WORLD_CHUNK_SIZE));
    }

    function request(zone: number) {
        if ([...pending.values()].includes(zone)) return;
        if (typeof Worker === "undefined") return meshOnPage(zone);
        if (!worker) {
            worker = new Worker(new URL("./district-mesh.worker.ts", import.meta.url), { type: "module" });
            worker.addEventListener("message", ({ data }: MessageEvent<MeshReply>) => {
                if (!pending.delete(data.id)) return;
                onParts(data.zone, data.parts);
            });
        }
        const id = nextId++;
        pending.set(id, zone);
        const { origin, size } = districts[zone]!;
        worker.postMessage({ id, zone, origin, size } satisfies MeshJob);
    }

    /** Drop a pending request, so a district that left the camera is not added late. */
    function cancel(zone: number) {
        for (const [id, wanted] of pending) if (wanted === zone) pending.delete(id);
    }

    return { request, cancel, dispose: () => worker?.terminate() };
}
