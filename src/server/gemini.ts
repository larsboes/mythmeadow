import { cleanIonaLine, type IonaWriter } from "../domain/iona";
import { readBoundedBody } from "./request-body";

const storyMemoryBytes = 4_096;
const providerResponseBytes = 65_536;
const utf8 = new TextEncoder();

export function geminiIonaWriter(
    key: string,
    model: string,
    request: (url: string, options: RequestInit) => Promise<Response> = fetch,
): IonaWriter {
    if (!/^[a-z0-9][a-z0-9.-]*$/i.test(model))
        throw new Error("FABLEFURROW_GEMINI_MODEL must be a Gemini model ID.");

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    let active = 0;
    return async ({ scene, facts }, signal) => {
        if (active >= 2 || signal.aborted) return undefined;
        active++;
        try {
            const memory = JSON.stringify({ scene, facts });
            if (utf8.encode(memory).byteLength > storyMemoryBytes) return undefined;
            const response = await request(endpoint, {
                method: "POST",
                signal,
                redirect: "error",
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
                    contents: [{ role: "user", parts: [{ text: memory }] }],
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
            if (!response.ok || signal.aborted) {
                void response.body?.cancel().catch(() => {});
                return undefined;
            }
            if (!response.body) return undefined;
            const text = await readBoundedBody(response.body, providerResponseBytes);
            if (text === undefined || signal.aborted) return undefined;
            const payload = JSON.parse(text) as {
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
