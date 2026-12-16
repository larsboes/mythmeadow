import { expect, test } from "bun:test";
import { geminiIonaWriter } from "../../server/gemini";
import { cleanIonaLine } from "../../domain/iona";

test("Iona's Gemini adapter sends only the supplied story memory and accepts a bounded line", async () => {
    const request = async (url: string, options: RequestInit) => {
        expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent");
        expect(options.redirect).toBe("error");
        expect(new Headers(options?.headers).get("x-goog-api-key")).toBe("test-key");
        const body = JSON.parse(options?.body as string);
        expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({
            scene: "Water reached the reeds.",
            facts: ["The clearing received water."],
        });
        expect(body.generationConfig.responseSchema.required).toEqual(["line"]);
        return Response.json({ candidates: [{
            finishReason: "STOP",
            content: { parts: [{ thought: true, text: "not dialogue" }, { text: '{"line":"The reeds heard us."}' }] },
        }] });
    };
    const write = geminiIonaWriter("test-key", "test-model", request);
    const memory = {
        scene: "Water reached the reeds.",
        facts: ["The clearing received water."],
        localNote: "This stays in the room.",
    };
    expect(await write(memory, new AbortController().signal)).toBe("The reeds heard us.");
});

test("Iona discards failed, malformed, and oversized responses", async () => {
    expect(cleanIonaLine("  That's  our rillkin. ")).toBe("That's our rillkin.");
    expect(cleanIonaLine("<em>Untrusted format</em>")).toBeUndefined();
    expect(cleanIonaLine("é".repeat(161))).toBeUndefined();
    const busy = async () => new Response(null, { status: 429 });
    const malformed = async () => Response.json({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text: "not json" }] } }],
    });
    const oversized = async () => Response.json({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"line":"A calm morning."}' }] } }],
        diagnostics: "provider metadata".repeat(5_000),
    });
    for (const request of [busy, malformed, oversized]) {
        const write = geminiIonaWriter("test-key", "test-model", request);
        expect(await write({ scene: "Morning.", facts: [] }, new AbortController().signal))
            .toBeUndefined();
    }
});

test("Iona keeps oversized story memory off the provider connection", async () => {
    let requests = 0;
    const write = geminiIonaWriter("test-key", "test-model", async () => {
        requests++;
        return new Response(null);
    });
    expect(await write({ scene: "Morning.", facts: ["é".repeat(3_000)] }, new AbortController().signal))
        .toBeUndefined();
    expect(requests).toBe(0);
});
