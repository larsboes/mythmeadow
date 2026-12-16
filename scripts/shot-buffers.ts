import type { Page } from "@playwright/test";

/** Chromium describes the packed node and edge tables in the snapshot itself. */
type Snapshot = {
    snapshot: { meta: { node_fields: string[]; edge_fields: string[]; edge_types: (string | string[])[] } };
    nodes: number[];
    edges: number[];
    strings: string[];
};

/** Attribute each backing store once. These are CPU bytes, including TypeGPU's host buffers, not GPU allocations. */
export function bufferOwners({ snapshot: { meta }, nodes, edges, strings }: Snapshot) {
    function field(fields: string[], key: string) {
        const index = fields.indexOf(key);
        if (index < 0) throw new Error(`Missing Chromium heap field: ${key}`);
        return index;
    }
    const name = field(meta.node_fields, "name"), size = field(meta.node_fields, "self_size");
    const count = field(meta.node_fields, "edge_count"), type = field(meta.edge_fields, "type");
    const label = field(meta.edge_fields, "name_or_index"), target = field(meta.edge_fields, "to_node");
    const types = meta.edge_types[type];
    if (!Array.isArray(types)) throw new Error("Missing Chromium heap edge types");
    const property = types.indexOf("property"), internal = types.indexOf("internal");
    const nodeName = (node: number) => strings[nodes[node + name]!]!;
    // Scan the flat tables rather than allocating a reverse graph for every object on the page.
    function visit(kind: number, read: (from: number, key: string, to: number) => void) {
        for (let node = 0, edge = 0; node < nodes.length; node += meta.node_fields.length) {
            const end = edge + nodes[node + count]! * meta.edge_fields.length;
            for (; edge < end; edge += meta.edge_fields.length) {
                if (edges[edge + type] === kind) read(node, strings[edges[edge + label]!]!, edges[edge + target]!);
            }
        }
    }

    const stores = new Map<number, number>();
    const views = new Map<number, number>();
    visit(internal, (from, key, to) => {
        if (key === "backing_store" && nodeName(from) === "ArrayBuffer") stores.set(from, to);
        if (key === "buffer" && nodeName(to) === "ArrayBuffer") views.set(from, to);
    });
    if (!stores.size) throw new Error("No ArrayBuffer backing stores in Chromium snapshot");
    const typeGpu = new Set<number>(), meshes = new Set<number>();
    visit(property, (from, key, to) => {
        if (key === "resourceType" && nodeName(to) === "buffer") typeGpu.add(from);
        if (key === "vertices" && views.has(to)) meshes.add(from);
    });
    const bytes = { typeGpu: 0, imageData: 0, geometry: 0, other: 0 };
    const owners = new Map<number, keyof typeof bytes>();
    visit(property, (from, key, to) => {
        const store = stores.get(views.get(to) ?? to);
        if (store === undefined) return;
        if (typeGpu.has(from)) owners.set(store, "typeGpu");
        else if (key === "data" && nodeName(from) === "ImageData") owners.set(store, "imageData");
        else if (meshes.has(from) && !owners.has(store)) owners.set(store, "geometry");
    });
    for (const store of new Set(stores.values())) bytes[owners.get(store) ?? "other"] += nodes[store + size]!;
    return bytes;
}

/** Capture only on request. The snapshot can contain private page state, so never save it or log its strings. */
export async function printBufferOwners(page: Page, label: string) {
    const session = await page.context().newCDPSession(page);
    try {
        await session.send("HeapProfiler.collectGarbage");
        const { usedSize, backingStorageSize } = await session.send("Runtime.getHeapUsage");
        const chunks: string[] = [];
        session.on("HeapProfiler.addHeapSnapshotChunk", ({ chunk }) => chunks.push(chunk));
        await session.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
        const owners = bufferOwners(JSON.parse(chunks.join("")));
        const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(1);
        console.log(`${label} · JS ${mib(usedSize)} MiB · backing incl. external strings ${mib(backingStorageSize)} MiB`);
        console.log("  ArrayBuffers (MiB): " + Object.entries(owners).map(([key, value]) => `${key} ${mib(value)}`).join(" · "));
    } finally {
        await session.detach();
    }
}
