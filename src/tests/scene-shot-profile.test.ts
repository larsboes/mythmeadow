import { expect, test } from "bun:test";
import { cpuRates, sessionRates } from "../../scripts/scene-shot-profile";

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
