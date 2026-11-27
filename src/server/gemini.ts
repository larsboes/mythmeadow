import { cleanIonaLine, type IonaWriter } from "../domain/iona";

export function geminiIonaWriter(
    key: string,
    model: string,
    request: (url: string, options: RequestInit) => Promise<Response> = fetch,
): IonaWriter {
    if (!/^[a-z0-9][a-z0-9.-]*$/i.test(model))
        throw new Error("FABLEFURROW_GEMINI_MODEL must be a Gemini model ID.");

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    let active = 0;
    return async (memory, signal) => {
        if (active >= 2 || signal.aborted) return undefined;
        active++;
        try {
            const response = await request(endpoint, {
                method: "POST",
                signal,
                headers: { "Content-Type": "application/json", "x-goog-api-key": key },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: [
                            "Speak as Iona, a practical, observant caretaker in Fablefurrow.",
                            "Write one short spoken sentence responding to the supplied scene and established facts.",
                            "Use only those facts. Avoid inventing history, motives, rewards, instructions, or new events.",
                            "Use plain English. Do not prefix the line with a name or quotation marks.",
                        ].join(" ") }],
                    },
                    contents: [{ role: "user", parts: [{ text: JSON.stringify(memory) }] }],
                    generationConfig: {
                        maxOutputTokens: 256,
                        responseMimeType: "application/json",
                        responseSchema: {
                            type: "OBJECT",
                            properties: { line: { type: "STRING" } },
                            required: ["line"],
                        },
                    },
                }),
            });
            if (!response.ok) return undefined;
            const payload = await response.json() as {
                candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
            };
            const candidate = payload.candidates?.[0];
            if (candidate?.finishReason !== "STOP") return undefined;
            const json = candidate.content?.parts?.filter((part) => !part.thought)
                .map((part) => part.text ?? "").join("");
            if (!json) return undefined;
            return cleanIonaLine(JSON.parse(json)?.line);
        } catch {
            return undefined;
        } finally {
            active--;
        }
    };
}
