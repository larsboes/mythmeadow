import { meshDistrictWithVerge, type MeshJob, type MeshReply } from "./district-meshes";

const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<MeshJob>) => void): void;
    postMessage(reply: MeshReply, transfer?: Transferable[]): void;
};

// Meshing runs here so a district crossing never blocks a frame on the page.
workerScope.addEventListener("message", ({ data: { id, zone, shaded } }) => {
    const parts = meshDistrictWithVerge(zone, shaded);
    workerScope.postMessage({ id, zone, parts }, parts.flatMap(({ vertices, indices, color }) => color ? [vertices.buffer, indices.buffer, color.buffer] : [vertices.buffer, indices.buffer]));
});
