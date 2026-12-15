import { decodeWardrobe, encodeWardrobe, isCharacter, wardrobe, wardrobeFields } from "./characters";
import { isPersonalProgress } from "./personal-save";

export const accountKeyStorage = "fablefurrow:owner-key";

export function validAccountKey(value: unknown): value is string {
    return typeof value === "string" && /^home:[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/.test(value);
}

/** Co-host grants an owner can hold at once. Revoke one to issue another. */
export const cohostGrantLimit = 6;
/** Longest co-host name, in UTF-16 code units after trimming. */
export const cohostNameLimit = 24;

/** Room refusal for a co-host token that the owner revoked or that never existed. */
export const revokedCohostReason = "This co-host invite was revoked.";

/** A co-host invite token. It reopens the owner's homestead until the owner revokes it. */
export function validCohostGrant(value: unknown): value is string {
    return typeof value === "string" && /^cohost:[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/.test(value);
}

export type CloudSave = {
    appearance: number;
    style: ReturnType<typeof encodeWardrobe>;
    looks: { name: string; style: ReturnType<typeof encodeWardrobe> }[];
    personal?: number[];
    boutique: { crowns: number; owned: Record<string, number[]> };
};

function object(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function count(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
}

export function readCloudSave(value: unknown): CloudSave | undefined {
    const record = object(value);
    const appearance = record.appearance;
    const style = decodeWardrobe(record.style);
    const boutique = object(record.boutique);
    if (typeof appearance !== "number" || !isCharacter(appearance) || !style || !count(boutique.crowns) ||
        !Array.isArray(record.looks) || record.looks.length > 12) return;
    const looks: CloudSave["looks"] = [];
    for (const item of record.looks) {
        const entry = object(item);
        const named = decodeWardrobe(entry.style);
        if (typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 32 ||
            looks.some(({ name }) => name === entry.name) || !named) return;
        looks.push({ name: entry.name, style: encodeWardrobe(named) });
    }
    const owned = object(boutique.owned);
    const filtered: Record<string, number[]> = {};
    for (const field of wardrobeFields) {
        if (owned[field] === undefined) continue;
        const values = owned[field];
        if (!Array.isArray(values) || values.length > wardrobe[field].length ||
            !values.every((entry) => count(entry) && entry < wardrobe[field].length)) return;
        filtered[field] = [...new Set(values)];
    }
    const personal = record.personal;
    if (personal !== undefined && !isPersonalProgress(personal)) return;
    return { appearance, style: encodeWardrobe(style), looks, personal, boutique: { crowns: boutique.crowns, owned: filtered } };
}
