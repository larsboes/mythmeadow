import { homesteadIntent, isHomesteadProgress } from "../domain/homestead-save";
import type { ValleyPosition } from "../domain/valley-map";

/** Normalized checkpoint metadata; older saves have no write time or resume tile. */
export type Checkpoint = { homestead: number[]; writtenAt?: number; resume?: ValleyPosition };

/** Public admission refusal for a present but unreadable homestead. */
export const invalidCheckpointReason = "This homestead save is damaged. The original save was kept.";

/** A persistence host can coordinate checkpoint restoration with the initial room intents. */
export const CheckpointLoader = {
    create: () => ({
        allowsLegacy: undefined as undefined | ((seat: number) => boolean),
        load: undefined as undefined | ((seat: number, checkpoint: Checkpoint) => void),
        profileLoaded: undefined as undefined | ((seat: number) => void),
    }),
};

const transferTag = -1; // Ordinary LoadHomestead values are all nonnegative.
const nonnegativeInteger = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function position(zone: unknown, x: unknown, z: unknown): ValleyPosition | undefined {
    if (nonnegativeInteger(zone) && nonnegativeInteger(x) && nonnegativeInteger(z)) return { zone, x, z };
}

/** Read both the legacy array and the versioned checkpoint stored by either host. */
export function readCheckpoint(saved: unknown): Checkpoint | undefined {
    const homestead = homesteadIntent(saved);
    if (!homestead || !isHomesteadProgress(homestead)) return;
    const { writtenAt, resume } = saved as { writtenAt?: unknown; resume?: Partial<ValleyPosition> };
    return { homestead, writtenAt: nonnegativeInteger(writtenAt) ? writtenAt : undefined,
        resume: position(resume?.zone, resume?.x, resume?.z) };
}

/** Decode the checkpoint bytes used by both hosts. Null means the owner has no stored record. */
export function readStoredCheckpoint(data: string | null): Checkpoint | undefined {
    if (data === null) return;
    try {
        return readCheckpoint(JSON.parse(data));
    } catch {
        return undefined;
    }
}

/** A missing time is oldest, a missing checkpoint never wins, and equal times keep the server copy. */
export function prefersSoloCheckpoint(solo: Checkpoint | undefined, server: Checkpoint | undefined): boolean {
    return Boolean(solo && (!server || (solo.writtenAt ?? -Infinity) > (server.writtenAt ?? -Infinity)));
}

/** Add checkpoint metadata to a LoadHomestead payload without changing its positional save array. */
export function checkpointPayload(checkpoint: Checkpoint): number[] | undefined {
    const { writtenAt, resume, homestead } = checkpoint;
    if (!isHomesteadProgress(homestead)) return;
    return [transferTag, writtenAt ?? -1, resume?.zone ?? -1, resume?.x ?? -1, resume?.z ?? -1, ...homestead];
}

/** Distinguish a checkpoint envelope from a plain LoadHomestead payload. */
export function isCheckpointPayload(values: readonly number[]): boolean {
    return values[0] === transferTag;
}

/** Decode the transfer envelope and check the usual LoadHomestead ranges. */
export function readCheckpointPayload(values: readonly number[]): Checkpoint | undefined {
    const [, writtenAt, zone, x, z, ...homestead] = values;
    if (!isCheckpointPayload(values) || (writtenAt !== -1 && !nonnegativeInteger(writtenAt)) || !isHomesteadProgress(homestead)) return;
    const resume = position(zone, x, z);
    if (!resume && !(zone === -1 && x === -1 && z === -1)) return;
    return { writtenAt: writtenAt === -1 ? undefined : writtenAt, resume, homestead };
}
