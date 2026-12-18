import { expect, test } from "bun:test";
import { cpuRates, profileLines, sceneLine, sessionRates } from "../../scripts/scene-shot-profile";

test("session counters exclude setup and separate the local room from the client", () => {
    const start = { updates: 10, updateMs: 1, pumps: 9, pumpMs: 2 };
    const end = { updates: 130, updateMs: 7, pumps: 129, pumpMs: 5 };
    expect(sessionRates(start, end, 2)).toEqual({ updates: 120, updateRate: 3, pumps: 120, pumpRate: 1.5 });
    expect(sessionRates(start, { ...start, updates: 70 }, 1).pumps).toBe(0);
    expect(() => sessionRates(end, start, 1)).toThrow();
    expect(() => sessionRates(start, start, 1)).toThrow();
    expect(() => sessionRates(start, end, 0)).toThrow();
});

test("process CPU uses elapsed seconds and sums only matching process types", () => {
    const start = [{ id: 1, type: "renderer", cpuTime: 20 }, { id: 2, type: "renderer", cpuTime: 4 },
        { id: 3, type: "GPU", cpuTime: 18 }];
    const end = start.map(row => ({ ...row, cpuTime: row.cpuTime + 1 })).reverse();
    expect(cpuRates(start, end, 4)).toEqual({ renderer: 0.5, GPU: 0.25 });
    expect(() => cpuRates(start, end, 0)).toThrow();
    expect(() => cpuRates(start, end.slice(1), 4)).toThrow();
    expect(() => cpuRates(end, start, 4)).toThrow();
    expect(() => cpuRates(start, end.map(row => ({ ...row, id: row.id + 5 })), 4)).toThrow();
});

test("profile lines report cadence and engine CPU per second and name missing counters", () => {
    const row = (name: string, count: number, sum: number, last = 0) => ({ name, count, sum, last });
    const lines = profileLines([
        row("render/timestamp_query", 0, 0, 0),
        row("render/Main%20pass/elapsed_cpu", 60, 30),
        row("render/Shadow/elapsed_cpu", 60, 90),
        row("render/Main%20pass/indirect", 60, 600),
    ], Array.from({ length: 60 }, (_, i) => i === 59 ? 50 : 33), 2);
    expect(lines[0]).toBe("Cadence · 60 Shallot steps · 30.0 steps/s · interval mean 33.28 ms · p50 33.00 · p95 33.00 · max 50.00 ms");
    expect(lines).toContain("Engine CPU · 60.00 ms/s in 2 timed systems");
    expect(lines).toContain("CPU systems (mean) · Shadow=1.500 Main pass=0.500");
    expect(lines).toContain("Indirect commands (mean) · Main pass=10");
    expect(lines.at(-1)).toBe("Unavailable · GPU frame time, GPU pass timings, buffer bytes, texture bytes, timestamp queries");
    expect(() => profileLines([], [], 1)).toThrow();
});

test("scene sync line reports the skips of one phase and needs a running sync", () => {
    const start = { steps: 10, skippedWrites: 40, skippedCrownGroups: 4 };
    expect(sceneLine(start, { steps: 130, skippedWrites: 400, skippedCrownGroups: 244 }))
        .toBe("Scene sync · 120 steps · 360 unchanged writes skipped · 240 distant crown groups skipped");
    expect(() => sceneLine(start, start)).toThrow();
});
