import { WORLD_CHUNK_SIZE } from "../../domain/terrain/world-chunks";
import { meshDistrictParts } from "./district-parts";
import { districtSampler, type MeshJob, type MeshReply } from "./district-meshes";

const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<MeshJob>) => void): void;
    postMessage(reply: MeshReply, transfer?: Transferable[]): void;
};

// Meshing runs here so a district crossing never blocks a frame on the page.
workerScope.addEventListener("message", ({ data: { id, zone, origin, size } }) => {
    const parts = meshDistrictParts(districtSampler, origin, size, WORLD_CHUNK_SIZE);
    workerScope.postMessage({ id, zone, parts }, parts.flatMap(({ vertices, indices, color }) => color ? [vertices.buffer, indices.buffer, color.buffer] : [vertices.buffer, indices.buffer]));
});
