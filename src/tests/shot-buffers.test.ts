import { expect, test } from "bun:test";
import { bufferOwners } from "../../scripts/shot-buffers";

test("the Chromium ledger counts each backing store once, including shared views and unclassified stores", () => {
    // Deliberately reorder the fields. Edge targets are node table offsets, not node indices.
    const strings = ["Object", "ArrayBuffer", "Float32Array", "ImageData", "buffer", "backing_store", "vertices",
        "normals", "resourceType", "private", "data", "native"];
    const snapshot = { meta: { node_fields: ["name", "edge_count", "self_size"],
        edge_fields: ["type", "to_node", "name_or_index"], edge_types: [["property", "internal", "weak"], "node", "string"] } };
    const nodes = [
        0, 2, 0,  2, 1, 0,  2, 1, 0,  1, 1, 0, 11, 0, 100, // mesh, two views, one buffer and store
        0, 2, 0,  4, 0, 0,  1, 1, 0, 11, 0, 200, // TypeGPU buffer, type string, buffer and store
        3, 2, 0,  2, 1, 0,  1, 1, 0, 11, 0, 300, // image, view, buffer and store
        1, 1, 0, 11, 0, 400, // weak reference only
    ];
    const edges = [
        0, 3, 6,  0, 6, 7,  1, 9, 4,  1, 9, 4,  1, 12, 5,
        0, 18, 8, 0, 21, 9, 1, 24, 5,
        0, 30, 10, 2, 39, 10, 1, 33, 4, 1, 36, 5,
        1, 42, 5,
    ];
    expect(bufferOwners({ snapshot, nodes, edges, strings })).toEqual({ geometry: 100, typeGpu: 200, imageData: 300, other: 400 });
    expect(() => bufferOwners({ snapshot, nodes: [], edges: [], strings })).toThrow("No ArrayBuffer");
});
