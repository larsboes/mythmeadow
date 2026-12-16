import { WORLD_CHUNK_SIZE } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import { type DistrictPart, meshDistrictParts } from "./district-parts";
import { groundShade } from "./ground-shade";
import type { TileSampler } from "./terrain-mesh";
import { ownerOf, VERGE, worldSampler } from "./verge";

/** Ground lookups across every district and its forest verge. */
export const districtSampler: TileSampler = worldSampler;

/** Mesh one district with its verge, split along world chunks. With `shaded`, the ground darkens around houses and trunks. */
export function meshDistrictWithVerge(zone: number, shaded = false) {
    const { origin: [ox, oz], size } = districts[zone]!;
    return meshDistrictParts(worldSampler, [ox - VERGE, oz - VERGE], size + 2 * VERGE, WORLD_CHUNK_SIZE, (wx, wz) => ownerOf(wx, wz) === zone,
        shaded ? groundShade(zone, worldSampler) : undefined);
}

export type MeshJob = { readonly id: number; readonly zone: number; readonly shaded: boolean };
export type MeshReply = { readonly id: number; readonly zone: number; readonly parts: readonly DistrictPart[] };

/**
 * Mesh districts in a worker and hand back their chunked parts. Without `Worker`, meshing runs on the
 * page instead. One request per district is in flight at a time. `shaded` bakes the ground shade.
 */
export function createDistrictMesher(onParts: (zone: number, parts: readonly DistrictPart[]) => void, shaded = false) {
    let worker: Worker | undefined;
    let nextId = 0;
    const pending = new Map<number, number>();

    function meshOnPage(zone: number) {
        onParts(zone, meshDistrictWithVerge(zone, shaded));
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
        worker.postMessage({ id, zone, shaded } satisfies MeshJob);
    }

    /** Drop a pending request, so a district that left the camera is not added late. */
    function cancel(zone: number) {
        for (const [id, wanted] of pending) if (wanted === zone) pending.delete(id);
    }

    return { request, cancel, dispose: () => worker?.terminate() };
}
