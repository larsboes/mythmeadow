import { scanTerrainCoverage, type CoverageJob, type CoverageReply } from "./terrain-coverage";

const workerScope = globalThis as unknown as {
    addEventListener(type: "message", listener: (event: MessageEvent<CoverageJob>) => void): void;
    postMessage(reply: CoverageReply, transfer?: Transferable[]): void;
};

// The GPU readback blocks this thread instead of a frame on the page.
workerScope.addEventListener("message", ({ data: { id, bitmap } }) => {
    try {
        const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = surface.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Coverage worker needs a 2D context");
        context.drawImage(bitmap, 0, 0);
        const scan = scanTerrainCoverage(context);
        while (!scan.advance()) { /* No time slicing in the worker. */ }
        workerScope.postMessage({ id, spans: scan.spans }, [scan.spans.buffer]);
    } catch {
        workerScope.postMessage({ id });
    } finally {
        bitmap.close();
    }
});
