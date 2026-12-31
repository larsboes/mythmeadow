import { afterEach, beforeEach, expect, test } from "bun:test";
import { closeSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { phaseKind } from "../../scripts/e2e";
import {
    acquireSlots, backgroundSlots, defaultWaitMinutes, inheritedSlots, lockJob, maxSlots, slotPaths, slotReport, slotState, tryLock, waitMinutes,
    type JobKind, type SlotOptions,
} from "../../scripts/test-job";

const mac = process.platform === "darwin";
let dir = "";
let base = "";
beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "mythmeadow-slots-"));
    base = join(dir, "repo");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

/** A fake clock: each sleep advances time and runs an optional hook, so no test waits for real. */
function options(pid: number, extra: Partial<SlotOptions> = {}): SlotOptions {
    let clock = 1_000_000;
    return {
        base, slots: maxSlots, waitMs: 0, record: { pid, command: `job-${pid}`, checkout: "wt" },
        now: () => clock, sleep: ms => { clock += ms; }, log: () => {}, alive: () => true, ...extra,
    };
}
const live = () => true;
const take = (kind: JobKind, pid: number, extra?: Partial<SlotOptions>) => acquireSlots(kind, options(pid, extra));

test.if(mac)("two background jobs share the host and a third fails at once without waiting", () => {
    const first = take("background", 1);
    const second = take("background", 2);
    try {
        expect([first.locks, second.locks]).toEqual(slotPaths(base).locks.map(lock => [lock]));
        expect(() => take("background", 3)).toThrow("Another Mythmeadow build or check");
        expect(slotState(base, live).holders.map(holder => holder?.pid)).toEqual([1, 2]);
    } finally {
        first.release();
        second.release();
    }
    expect(slotState(base, live).holders).toEqual([undefined, undefined]);
});

test.if(mac)("a quiet or loaded host gives background jobs one slot", () => {
    expect([backgroundSlots(4), backgroundSlots(3), backgroundSlots(2)]).toEqual([2, 1, 1]);
    const first = take("background", 1, { slots: 1 });
    try {
        expect(() => take("background", 2, { slots: 1 })).toThrow("Another Mythmeadow build");
    } finally {
        first.release();
    }
});

test.if(mac)("a timing job takes every slot, and a timed-out one releases the slots it had", () => {
    const other = take("background", 1);
    const [, second] = slotPaths(base).locks;
    expect(other.locks).toEqual([slotPaths(base).locks[0]!]);
    // Timing waits for slot 0 while holding nothing yet; it gives up after the wait.
    expect(() => take("timing", 2, { waitMs: 3000 })).toThrow("Waited 3 s");
    other.release();
    const blocker = lockJob(second!);
    expect(() => take("timing", 3, { waitMs: 2000 })).toThrow("Waited 2 s");
    // The timing job held slot 0 while it waited for slot 1, then released it.
    take("background", 4, { slots: 1 }).release();
    closeSync(blocker);
    const timing = take("timing", 5);
    try {
        expect(timing.locks).toEqual(slotPaths(base).locks);
        expect(() => take("background", 6)).toThrow("Another Mythmeadow build");
    } finally {
        timing.release();
    }
});

test.if(mac)("a waiting job queues, reports the holder, and starts when the slot frees", () => {
    const holder = take("background", 1, { slots: 1 });
    const lines: string[] = [];
    let sleeps = 0;
    const job = take("background", 2, {
        slots: 1, waitMs: 60_000, log: line => lines.push(line),
        sleep: () => {
            sleeps++;
            expect(slotState(base, live).waiters.map(waiter => waiter.record.pid)).toEqual([2]);
            if (sleeps === 3) holder.release();
        },
    });
    try {
        expect(sleeps).toBe(3);
        expect(lines).toEqual([expect.stringContaining("slot 0: background · job-1 · wt")]);
        expect(slotState(base, live).waiters).toEqual([]);
        expect(slotState(base, live).holders[0]?.pid).toBe(2);
    } finally {
        job.release();
    }
});

test("only the oldest live waiter may lock, so later jobs cannot starve a timing job", () => {
    const { queue } = slotPaths(base);
    mkdirSync(queue);
    const record = (pid: number, kind: JobKind) => JSON.stringify({ pid, kind, command: `job-${pid}`, checkout: "wt", since: "2026-12-17T10:00:00.000Z" });
    writeFileSync(join(queue, "000000000000005-77.json"), record(77, "timing"));
    writeFileSync(join(queue, "000000000000006-78.json"), record(78, "background"));
    const alive = (pid: number) => pid !== 78;
    // Free slots, but a live timing job waits ahead: this job never tries a lock and times out.
    expect(() => take("background", 2, { waitMs: 5000, alive })).toThrow("Waited 5 s");
    expect(slotState(base, alive).waiters.map(waiter => waiter.record.pid)).toEqual([77]);
    expect(slotReport(base, 2, alive)).toEqual([
        `Verification slots · 2 of ${maxSlots} open to background jobs here; timing jobs take all`,
        "- slot 0: no recorded holder", "- slot 1: no recorded holder",
        "- waiting 1: timing · job-77 · wt · since 10:00 UTC",
    ]);
});

test.if(mac)("an exited waiter or holder does not block or show", () => {
    const { queue, locks, holder } = slotPaths(base);
    mkdirSync(queue);
    writeFileSync(join(queue, "000000000000001-99.json"), JSON.stringify({ pid: 99, kind: "timing" }));
    writeFileSync(holder(locks[0]!), JSON.stringify({ pid: 99, kind: "background" }));
    const alive = (pid: number) => pid !== 99;
    const job = take("background", 2, { alive });
    try {
        expect(slotState(base, alive).holders[0]?.pid).toBe(2);
    } finally {
        job.release();
    }
    expect(tryLock(locks[0]!)).toBeNumber();
});

test("children share only their own repository's inherited slots, and the wait limit is read in minutes", () => {
    const { locks } = slotPaths(base);
    expect(inheritedSlots(base, { MYTHMEADOW_JOB_LOCK: [locks[1], "/other/repo.lock"].join("\n") })).toEqual([locks[1]!]);
    expect(inheritedSlots(base, {})).toEqual([]);
    expect([waitMinutes(""), waitMinutes("0"), waitMinutes("2.5")]).toEqual([defaultWaitMinutes, 0, 2.5]);
    expect(() => waitMinutes("soon")).toThrow("MYTHMEADOW_SLOT_WAIT");
});

test("browser phases take one slot for functional tests and every slot when crowd tests or first-play budgets may run", () => {
    expect(phaseKind(["--project", "functional", "--workers", "2"])).toBe("background");
    expect(phaseKind(["--project=functional"])).toBe("background");
    expect(phaseKind(["--project", "crowd"])).toBe("timing");
    expect(phaseKind(["--project", "first-play"])).toBe("timing");
    expect(phaseKind(["--project", "functional", "--project", "first-play"])).toBe("timing");
    expect(phaseKind(["--workers", "1"])).toBe("timing");
});
