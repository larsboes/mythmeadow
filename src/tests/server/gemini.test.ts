import { expect, test } from "bun:test";
import { geminiIonaWriter } from "../../server/gemini";
import { cleanIonaLine } from "../../domain/iona";

test("Iona's Gemini adapter sends only the supplied story memory and accepts a bounded line", async () => {
    const request = async (url: string, options: RequestInit) => {
        expect(String(url)).toEndWith("/models/test-model:generateContent");
        expect(new Headers(options?.headers).get("x-goog-api-key")).toBe("test-key");
        const body = JSON.parse(String(options?.body));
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
    expect(await write({
        scene: "Water reached the reeds.",
        facts: ["The clearing received water."],
    }, new AbortController().signal)).toBe("The reeds heard us.");
});

test("Iona discards failed, malformed, and oversized responses", async () => {
    expect(cleanIonaLine("  That's  our rillkin. ")).toBe("That's our rillkin.");
    expect(cleanIonaLine("<em>Untrusted format</em>")).toBeUndefined();
    expect(cleanIonaLine("é".repeat(161))).toBeUndefined();
    const busy = async () => new Response(null, { status: 429 });
    const malformed = async () => Response.json({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text: "not json" }] } }],
    });
    for (const request of [busy, malformed]) {
        const write = geminiIonaWriter("test-key", "test-model", request);
        expect(await write({ scene: "Morning.", facts: [] }, new AbortController().signal))
            .toBeUndefined();
    }
});
