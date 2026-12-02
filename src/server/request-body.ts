/** Decode a bounded UTF-8 body, cancelling it when it exceeds the byte budget. */
export async function readBoundedBody(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<string | undefined> {
    const reader = body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let remaining = maxBytes;
    let text = "";
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) return text + decoder.decode();
            remaining -= value.byteLength;
            if (remaining < 0) {
                void reader.cancel().catch(() => {});
                return undefined;
            }
            text += decoder.decode(value, { stream: true });
        }
    } catch (error) {
        void reader.cancel().catch(() => {});
        throw error;
    } finally {
        reader.releaseLock();
    }
}
