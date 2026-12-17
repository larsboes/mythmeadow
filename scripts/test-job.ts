/**
 * Verification slots shared by the worktrees of one repository on macOS.
 * A background job holds one slot. A timing job holds every slot, so no other heavy job shares the machine with a sample.
 * Waiting jobs queue in arrival order. The OS releases a slot when its holder exits.
 */
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { getPriority, setPriority, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { testResources } from "./test-resources";

export type JobKind = "background" | "timing";
/** Slot files per repository. Slot 0 keeps the name of the earlier single lock, so older checkouts still exclude it. */
export const maxSlots = 2;
/** Default wait for a slot. `MYTHMEADOW_SLOT_WAIT` sets minutes; 0 fails at once. */
export const defaultWaitMinutes = 30;
const busyMessage = "Another Mythmeadow build or check is running. Run bun run status and retry when it finishes.";
/** Ancestors' slot files, separated by newlines. Children of a holder share its slots. */
const heldVariable = "MYTHMEADOW_JOB_LOCK";

/** lockf locks the inherited descriptor, so the lock outlives lockf. Returns the open descriptor, or undefined when another process holds it. */
export function tryLock(file: string) {
    const fd = openSync(file, "a+", 0o600);
    const result = Bun.spawnSync(["/usr/bin/lockf", "-s", "-t", "0", "0"], { stdin: fd });
    if (result.success) return fd;
    closeSync(fd);
    if (result.exitCode === 75) return undefined;
    throw new Error(`Cannot lock ${file}: ${result.stderr.toString().trim() || result.exitCode}`);
}

/** Lock one file or fail at once. Keep the descriptor open until the caller exits, including on Ctrl-C. */
export function lockJob(file: string) {
    const fd = tryLock(file);
    if (fd === undefined) throw new Error(busyMessage);
    return fd;
}

/** Niceness is inherited. Never increase priority above the caller's. */
export function niceIncrement(profile: string) {
    if (process.platform !== "darwin" || profile === "unrestricted") return 0;
    return Math.max(0, (profile === "quiet" ? 15 : 10) - getPriority());
}

/** Slot files, holder records and the queue of one repository. */
export function slotPaths(base: string) {
    const locks = Array.from({ length: maxSlots }, (_, i) => i ? `${base}-${i}.lock` : `${base}.lock`);
    return { locks, holder: (lock: string) => `${lock}.json`, queue: `${base}.queue` };
}

/** The slot base for this checkout's repository. Worktrees share it. */
export function repositorySlots() {
    const git = Bun.spawnSync(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"]);
    const root = git.success ? git.stdout.toString().trim() : resolve(import.meta.dirname, "..");
    return join(tmpdir(), `mythmeadow-${Bun.hash(root).toString(16)}`);
}

/** Who holds or waits for a slot. `checkout` is the folder name only. */
export type SlotRecord = { pid: number; kind: JobKind; command: string; checkout: string; since: string };

export const isAlive = (pid: number) => {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
};

function readRecord(file: string): SlotRecord | undefined {
    try {
        return JSON.parse(readFileSync(file, "utf8")) as SlotRecord;
    } catch {
        return undefined;
    }
}

/** Live holders by slot and live waiters in queue order. Records of exited processes are ignored. */
export function slotState(base: string, alive = isAlive) {
    const { locks, holder, queue } = slotPaths(base);
    const holders = locks.map(lock => {
        const record = readRecord(holder(lock));
        return record && alive(record.pid) ? record : undefined;
    });
    let entries: string[] = [];
    try {
        entries = readdirSync(queue).filter(name => name.endsWith(".json")).sort();
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const waiters = entries.flatMap(name => {
        const record = readRecord(join(queue, name));
        return record && alive(record.pid) ? [{ name, record }] : [];
    });
    return { holders, waiters };
}

const describe = (record: SlotRecord) =>
    `${record.kind} · ${record.command} · ${record.checkout} · since ${record.since.slice(11, 16)} UTC`;

/** One line per slot and waiter for `bun run status`. */
export function slotReport(base: string, slots: number, alive = isAlive) {
    const { holders, waiters } = slotState(base, alive);
    return [
        `Verification slots · ${slots} of ${maxSlots} open to background jobs here; timing jobs take all`,
        ...holders.map((record, i) => `- slot ${i}: ${record ? describe(record) : "no recorded holder"}`),
        ...waiters.map(({ record }, i) => `- waiting ${i + 1}: ${describe(record)}`),
    ];
}

export type SlotOptions = {
    base: string;
    /** Slots a background job may use: 1 for `quiet` or a loaded host, else `maxSlots`. */
    slots: number;
    waitMs: number;
    record: Omit<SlotRecord, "kind" | "since">;
    sleep?: (ms: number) => void;
    now?: () => number;
    log?: (line: string) => void;
    alive?: (pid: number) => boolean;
    pollMs?: number;
};

/** A held set of slots. `release` closes the descriptors and removes the holder records. */
export type Job = { kind: JobKind; locks: string[]; release: () => void };

/**
 * Take one slot (background) or every slot (timing). Wait in arrival order until `waitMs` passes.
 * Only the oldest waiter tries to lock, so later background jobs cannot starve a timing job.
 * A timing job takes the slots in index order and keeps those it has while it waits for the rest.
 */
export function acquireSlots(kind: JobKind, options: SlotOptions): Job {
    const { base, waitMs, record, sleep = Bun.sleepSync, now = Date.now, log = console.info, alive = isAlive, pollMs = 1000 } = options;
    const { locks, holder, queue } = slotPaths(base);
    const wanted = kind === "timing" ? locks : locks.slice(0, Math.max(1, Math.min(options.slots, maxSlots)));
    const held = new Map<string, number>();
    const start = now();
    const own: SlotRecord = { ...record, kind, since: new Date(start).toISOString() };
    let ticket: string | undefined;
    let reported = -Infinity;

    const release = () => {
        for (const [lock, fd] of held) {
            if (readRecord(holder(lock))?.pid === record.pid) rmSync(holder(lock), { force: true });
            closeSync(fd);
        }
        held.clear();
    };
    const take = (lock: string) => {
        const fd = tryLock(lock);
        if (fd === undefined) return false;
        held.set(lock, fd);
        writeFileSync(holder(lock), JSON.stringify(own), { mode: 0o600 });
        return true;
    };
    // A background job needs any one slot. A timing job needs all of them.
    const attempt = () => kind === "background" ? wanted.some(take) : wanted.every(lock => held.has(lock) || take(lock));
    const busy = () => slotState(base, alive).holders.flatMap((line, i) => line ? [`slot ${i}: ${describe(line)}`] : []);
    try {
        while (true) {
            const ahead = slotState(base, alive).waiters.filter(waiter => ticket === undefined || waiter.name < ticket);
            if (!ahead.length && attempt()) break;
            const waited = now() - start;
            if (waited >= waitMs) {
                const note = waitMs ? [`Waited ${Math.round(waited / 1000)} s. MYTHMEADOW_SLOT_WAIT sets the limit in minutes.`] : [];
                throw new Error([busyMessage, ...busy().map(line => `  ${line}`), ...note].join("\n"));
            }
            if (ticket === undefined) {
                mkdirSync(queue, { recursive: true });
                ticket = `${String(start).padStart(15, "0")}-${record.pid}.json`;
                writeFileSync(join(queue, ticket), JSON.stringify(own), { mode: 0o600 });
            }
            if (waited - reported >= 5 * 60_000) {
                reported = waited;
                const lines = busy();
                log(`Waiting for a verification slot (${kind}, ${ahead.length} ahead, up to ${Math.round(waitMs / 60_000)} min). ` +
                    (lines.length ? `Held: ${lines.join("; ")}` : ahead.length ? "" : "Held by a checkout without slot records."));
            }
            sleep(pollMs);
        }
    } catch (error) {
        release();
        throw error;
    } finally {
        if (ticket) rmSync(join(queue, ticket), { force: true });
    }
    return { kind, locks: [...held.keys()], release };
}

/** Slots an ancestor process already holds for this repository. */
export function inheritedSlots(base: string, env: Record<string, string | undefined> = process.env) {
    const { locks } = slotPaths(base);
    return (env[heldVariable] ?? "").split("\n").filter(lock => locks.includes(lock));
}

/** Minutes from `MYTHMEADOW_SLOT_WAIT`, else `defaultWaitMinutes`. */
export function waitMinutes(raw = process.env.MYTHMEADOW_SLOT_WAIT) {
    if (raw === undefined || raw === "") return defaultWaitMinutes;
    const minutes = Number(raw);
    if (!Number.isFinite(minutes) || minutes < 0) throw new Error("MYTHMEADOW_SLOT_WAIT must be a number of minutes, 0 or more.");
    return minutes;
}

/** Background jobs share the host in pairs only when the profile allows four units (`auto` on an unloaded host). */
export const backgroundSlots = (units = testResources().units) => units >= 4 ? maxSlots : 1;

/**
 * Hold a verification slot until exit or `release`. Children of a holder share its slots.
 * Background jobs run at lower priority unless `nice` is false. A timing job keeps the caller's priority.
 */
export function startJob(kind: JobKind, { nice = kind === "background" } = {}): Job | undefined {
    if (process.platform !== "darwin") return undefined;
    const base = repositorySlots();
    const inherited = inheritedSlots(base);
    if (inherited.length && (kind === "background" || inherited.length === maxSlots)) return undefined;
    if (inherited.length) throw new Error("A timing job cannot start inside a background job. Run it on its own.");
    const resources = testResources();
    const job = acquireSlots(kind, {
        base, slots: backgroundSlots(resources.units), waitMs: waitMinutes() * 60_000,
        record: { pid: process.pid, command: commandLine(), checkout: basename(process.cwd()) },
    });
    process.env[heldVariable] = job.locks.join("\n");
    const increment = nice ? niceIncrement(resources.profile) : 0;
    if (increment) {
        setPriority(getPriority() + increment);
        console.info(`Background job · nice ${getPriority()}`);
    }
    return {
        ...job,
        release() {
            job.release();
            delete process.env[heldVariable];
        },
    };
}

/** The script and its arguments, without the runtime path. */
function commandLine() {
    const [, script = "", ...args] = process.argv;
    return [basename(script), ...args].join(" ").slice(0, 120);
}
