import { willowVisitBits } from "./willowbank-visits";

export const personalBaseLength = 21;

/** A trailing memory mask is optional; old profiles keep the same first 21 fields. */
export function isPersonalProgress(value: unknown): value is number[] {
    if (!Array.isArray(value) || (value.length !== personalBaseLength && value.length !== personalBaseLength + 1)) return false;
    for (const field of value) {
        if (typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 0xffffffff) return false;
    }
    return value.length === personalBaseLength || value[personalBaseLength] <= willowVisitBits;
}
