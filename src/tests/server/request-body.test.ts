import { expect, test } from "bun:test";
import { readBoundedBody } from "../../server/request-body";

test("a bounded body decodes a UTF-8 character split across chunks", async () => {
    const expected = "A seed 🌱";
    const bytes = new TextEncoder().encode(expected);
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(bytes.subarray(0, -2));
            controller.enqueue(bytes.subarray(-2));
            controller.close();
        },
    });
    expect(await readBoundedBody(body, bytes.byteLength)).toBe(expected);
    expect(body.locked).toBe(false);
});

test("a bounded body counts bytes across chunks and cancels an oversized stream", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(Uint8Array.of(65));
            controller.enqueue(Uint8Array.of(66, 67));
        },
        cancel() { cancelled = true; },
    });
    expect(await readBoundedBody(body, 2)).toBeUndefined();
    expect(cancelled).toBe(true);
    expect(body.locked).toBe(false);
});
